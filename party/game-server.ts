import { Server, type Connection } from "partyserver";

// Shared base for every game party. It adds three things on top of
// partyserver's Server, so a flaky phone connection doesn't end someone's game:
//
// 1. State survives the room being evicted. Durable Objects keep game state
//    in memory only while something is connected. At a party, every phone
//    can be locked at once (Imposter / Secret Hitler discussion happens out
//    loud), and then Cloudflare may evict the room. Without this, everyone
//    who came back landed in an empty lobby. The fields named in
//    `persistKeys` are saved to storage shortly after every connect, close,
//    message and alarm, and restored in onStart.
//
// 2. A brief drop in the lobby doesn't remove the player. They're shown as
//    disconnected and only removed if they haven't come back after
//    LOBBY_GRACE_MS, so a phone that blinks offline keeps its seat, its ready
//    state and its host badge.
//
// 3. It answers the client's "ping" heartbeat (see /shared/connection.js),
//    which is how a phone that just woke up notices its socket silently died.

const LOBBY_GRACE_MS = 20_000;
const SAVE_DELAY_MS = 100;
// Stored values have a size cap, and Telestrations drawings can get large,
// so the serialized state is split across numbered keys.
const CHUNK_SIZE = 100_000;
const CHUNK_PREFIX = "game-state:";
const CHUNK_COUNT_KEY = "game-state-chunks";

type SeatLike = { connected: boolean; connectionId: string | null };

// JSON can't hold Maps or Sets, and nearly every game keeps players in a Map.
function replacer(_key: string, value: unknown) {
  if (value instanceof Map) return { __map: [...value.entries()] };
  if (value instanceof Set) return { __set: [...value.values()] };
  return value;
}

function reviver(_key: string, value: unknown) {
  if (value && typeof value === "object") {
    const v = value as { __map?: [unknown, unknown][]; __set?: unknown[] };
    if (Array.isArray(v.__map)) return new Map(v.__map);
    if (Array.isArray(v.__set)) return new Set(v.__set);
  }
  return value;
}

export abstract class GameServer<P extends SeatLike = SeatLike> extends Server {
  abstract players: Map<string, P>;
  abstract phase: string;
  abstract broadcastPlayers(): void;
  /** Field names on this server that hold game state worth keeping. */
  abstract persistKeys: string[];

  #saveTimer: ReturnType<typeof setTimeout> | null = null;
  #lobbyTimers = new Map<string, ReturnType<typeof setTimeout>>();

  constructor(ctx: DurableObjectState, env: any) {
    super(ctx, env);
    // The game classes override these handlers, so wrap whatever they
    // defined rather than asking every game to remember to save. (Own
    // properties set here take precedence over the subclass's prototype
    // methods, which is what partyserver calls through `this`.)
    const self = this as any;
    for (const name of ["onConnect", "onClose", "onAlarm"] as const) {
      const original = self[name].bind(this);
      self[name] = (...args: unknown[]) => this.#thenSave(original(...args));
    }
    const originalOnMessage = self.onMessage.bind(this);
    self.onMessage = (connection: Connection, message: unknown) => {
      if (message === "ping") {
        connection.send("pong");
        return;
      }
      return this.#thenSave(originalOnMessage(connection, message));
    };
  }

  #thenSave(result: unknown) {
    if (result instanceof Promise) {
      return result.finally(() => this.scheduleSave());
    }
    this.scheduleSave();
    return result;
  }

  async onStart() {
    const count = await this.ctx.storage.get<number>(CHUNK_COUNT_KEY);
    if (!count) return;
    const keys = Array.from({ length: count }, (_, i) => CHUNK_PREFIX + i);
    const chunks = await this.ctx.storage.get<string>(keys);
    const json = keys.map((k) => chunks.get(k) ?? "").join("");
    let saved: Record<string, unknown>;
    try {
      saved = JSON.parse(json, reviver);
    } catch (err) {
      console.error("Couldn't restore saved game state; starting fresh.", err);
      return;
    }
    const self = this as any;
    for (const key of this.persistKeys) {
      if (key in saved) self[key] = saved[key];
    }
    // Every socket died with the old instance. Seats stay, marked
    // disconnected, so returning players re-attach by their pid.
    for (const [pid, player] of this.players) {
      player.connected = false;
      player.connectionId = null;
      if (this.phase === "lobby") this.removeFromLobbyLater(pid);
    }
  }

  scheduleSave() {
    if (this.#saveTimer) return;
    this.#saveTimer = setTimeout(() => {
      this.#saveTimer = null;
      this.save().catch((err) => console.error("Saving game state failed:", err));
    }, SAVE_DELAY_MS);
  }

  async save() {
    const self = this as any;
    const state: Record<string, unknown> = {};
    for (const key of this.persistKeys) state[key] = self[key];
    const json = JSON.stringify(state, replacer);

    const entries: Record<string, unknown> = {};
    let count = 0;
    for (let i = 0; i < json.length; i += CHUNK_SIZE) {
      entries[CHUNK_PREFIX + count] = json.slice(i, i + CHUNK_SIZE);
      count++;
    }
    const previous = (await this.ctx.storage.get<number>(CHUNK_COUNT_KEY)) ?? 0;
    entries[CHUNK_COUNT_KEY] = count;

    // put() takes at most 128 keys per call.
    const all = Object.entries(entries);
    for (let i = 0; i < all.length; i += 128) {
      await this.ctx.storage.put(Object.fromEntries(all.slice(i, i + 128)));
    }
    if (previous > count) {
      const stale = [];
      for (let i = count; i < previous; i++) stale.push(CHUNK_PREFIX + i);
      await this.ctx.storage.delete(stale);
    }
  }

  /**
   * Call from onClose instead of deleting a lobby player outright. The seat
   * shows as disconnected and is only removed if they're still gone after
   * the grace period and the game hasn't started.
   */
  removeFromLobbyLater(pid: string) {
    clearTimeout(this.#lobbyTimers.get(pid));
    this.#lobbyTimers.set(
      pid,
      setTimeout(() => {
        this.#lobbyTimers.delete(pid);
        const player = this.players.get(pid);
        if (this.phase !== "lobby" || !player || player.connected) return;
        this.players.delete(pid);
        this.broadcastPlayers();
        this.scheduleSave();
      }, LOBBY_GRACE_MS)
    );
  }
}
