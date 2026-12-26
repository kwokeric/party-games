import { getServerByName, Server, type Connection, type ConnectionContext } from "partyserver";
import { GAMES } from "../src/shared/games";
import type Lobby from "./lobby";
import { AwayTracker, passHost, SEAT_GRACE_MS } from "./seats";

// Shared base for every game party. It adds these on top of partyserver's
// Server, so a flaky phone connection doesn't end someone's game:
//
// 1. State survives the room being evicted. Durable Objects keep game state
//    in memory only while something is connected. At a party, every phone
//    can be locked at once (Imposter / Secret Hitler discussion happens out
//    loud), and then Cloudflare may evict the room. Without this, everyone
//    who came back landed in an empty lobby. The fields named in
//    `persistKeys` are saved to storage shortly after every connect, close,
//    message and alarm, and restored in onStart.
//
// 2. A dropped connection doesn't cost the player their seat. They're shown
//    as away, and the seat is only given up once they've been gone for
//    SEAT_GRACE_MS (see seats.ts): in the lobby by the sweep below, and
//    otherwise when a game calls dropAwayPlayers() as a new game or round
//    starts. So a locked phone keeps its seat, ready state and host badge,
//    and gets dealt into the next round.
//
// 3. It answers the client's "ping" heartbeat (see src/shared/connection.ts),
//    which is how a phone that just woke up notices its socket silently died.
//    The heartbeat also works the other way: a connection that has sent
//    nothing for STALE_CONNECTION_MS (a phone that died or slept without
//    closing its socket) is treated as closed, so "wait for everyone" checks
//    stop waiting on someone who isn't there. Before that, a quiet
//    connection is sent a "ping" of its own, which the page answers from
//    its message handler: background tabs throttle the client's heartbeat
//    timer, but still answer, so they aren't cut off for being slow.
//
// 4. Timers don't depend on the alarm alone. Every connect starts with the
//    server's clock, so countdowns on phones whose clocks are off still hit
//    zero when the server's deadline does. When a countdown hits zero, the
//    client sends "time-up"; if the server's `roundEndsAt` deadline really
//    has passed, the game's onAlarm runs right away instead of waiting on a
//    late alarm. Each deadline is handled once, whichever arrives first.
//
// 5. The host role never gets stuck with someone who's gone. A page that's
//    closing (tab closed, back to the home page) says it's leaving, over
//    the socket and as a beacon to /parties/<game>/<room>/leave (a socket
//    message sent while a page unloads often never gets out). If that
//    player hasn't reconnected within LEAVE_GRACE_MS (a reload comes back
//    well within it), they've left: their seat goes (in the lobby right
//    away, otherwise at the next round), and if they were the host, the
//    next player to have joined who's still here becomes host. A host who
//    is away for SEAT_GRACE_MS without saying so (the message can't always
//    get out) hands the role on the same way.

//
// 6. Changing games. A party keeps one room code all night, but each game
//    has a room of its own under that code. When the host picks another
//    game, that game's room is reset to a fresh lobby (keeping the settings
//    it last had), the code is pointed at it, and everyone here is sent a
//    "move" (see src/shared/useGameConnection.ts). From then on this room
//    only does that: a phone that was locked gets its "move" when it
//    reconnects. It wakes up again if the party comes back to this game.

// Clients ping every 15s while their page is running.
const STALE_CONNECTION_MS = 45_000;
// A connection quiet this long is pinged by the server on each sweep.
const PROBE_AFTER_MS = 20_000;
const STALE_SWEEP_MS = 10_000;
// A "time-up" may arrive slightly before the deadline when the client's
// clock estimate is a little off.
const TIME_UP_TOLERANCE_MS = 500;
// How long a player who said they're leaving has to come back (a reload).
const LEAVE_GRACE_MS = 10_000;
// A leave beacon doesn't say which connection it's from; one this new is
// most likely the reloaded page, so it's left open.
const FRESH_CONNECTION_MS = 2_000;
// After a party moves here, how long the host's phone has to load the page
// before someone else is made host.
const HOST_ARRIVES_MS = 30_000;
// The phases the host can change games from: the lobby, and each game's
// final screen. (Secret Hitler ends out loud at the "table".)
const CHANGE_GAME_PHASES = new Set(["lobby", "final", "results", "over", "table"]);
// What survives a reset, by field name: each game's settings, and the words
// Imposter shouldn't repeat.
const KEEP_ON_RESET = new Set(["settings", "maxRounds", "roundDurationMs", "guessDurationMs", "difficulty", "usedWords"]);
const MOVED_KEY = "moved-to";
const SAVE_DELAY_MS = 100;
// Stored values have a size cap, and Telestrations drawings can get large,
// so the serialized state is split across numbered keys.
const CHUNK_SIZE = 100_000;
const CHUNK_PREFIX = "game-state:";
const CHUNK_COUNT_KEY = "game-state-chunks";

type SeatLike = { name: string; connected: boolean; connectionId: string | null; isHost: boolean };

/** "guess-the-size" → "GuessTheSize", its binding in wrangler.jsonc. */
const bindingName = (gameId: string) => gameId.replace(/(^|-)([a-z])/g, (_, _dash, letter: string) => letter.toUpperCase());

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

/** The game asked for, if this is the host's "change-game" message. */
function changeGameRequest(message: unknown): string | null {
  if (typeof message !== "string" || !message.includes('"change-game"')) return null;
  try {
    const data = JSON.parse(message);
    return data?.type === "change-game" && typeof data.gameId === "string" ? data.gameId : null;
  } catch {
    return null;
  }
}

export abstract class GameServer<P extends SeatLike = SeatLike> extends Server {
  abstract players: Map<string, P>;
  /** Connection id → player id. */
  abstract connIndex: Map<string, string>;
  abstract phase: string;
  abstract broadcastPlayers(): void;
  /** Field names on this server that hold game state worth keeping. */
  abstract persistKeys: string[];

  #saveTimer: ReturnType<typeof setTimeout> | null = null;
  #away = new AwayTracker();
  // Each live connection and the last time it sent anything, by connection
  // id. The connection is kept here too: partyserver forgets one that
  // errors, and the sweep still needs it to close the player's seat.
  #live = new Map<string, { connection: Connection; seen: number; opened: number }>();
  #sweepTimer: ReturnType<typeof setInterval> | null = null;
  // The roundEndsAt deadline whose timeout has already run.
  #handledDeadline = 0;
  // Players who said they're leaving, and when.
  #leaving = new Map<string, number>();
  // The game the party moved to, if it's no longer playing this one.
  #movedTo: string | null = null;
  #moving = false;
  // The state of a brand new room, as JSON, for resetForParty.
  #fresh = "{}";
  #hostDueBy = 0;

  constructor(ctx: DurableObjectState, env: any) {
    super(ctx, env);
    // The game classes override these handlers, so wrap whatever they
    // defined rather than asking every game to remember to save. (Own
    // properties set here take precedence over the subclass's prototype
    // methods, which is what partyserver calls through `this`.)
    const self = this as any;

    // The games flip `connected` before their first await, so the away
    // times can be updated as soon as their handler returns.
    const originalOnConnect = self.onConnect.bind(this);
    self.onConnect = (connection: Connection, ...rest: unknown[]) => {
      connection.send(JSON.stringify({ type: "clock", now: Date.now() }));
      if (this.#movedTo) {
        this.#sendMove(connection, new URL((rest[0] as ConnectionContext).request.url).searchParams.get("pid"));
        return;
      }
      this.#live.set(connection.id, { connection, seen: Date.now(), opened: Date.now() });
      this.#startSweep();
      const result = originalOnConnect(connection, ...rest);
      this.#away.update(this.players, Date.now());
      // Back after saying they were leaving (a reload): they never left.
      for (const id of this.#leaving.keys()) {
        if (this.players.get(id)?.connected) this.#leaving.delete(id);
      }
      return this.#thenSave(result);
    };

    const originalOnClose = self.onClose.bind(this);
    self.onClose = (connection: Connection, ...rest: unknown[]) => {
      this.#live.delete(connection.id);
      if (this.#live.size === 0) this.#stopSweep();
      // Everyone leaves at once as the party moves on, which mustn't look
      // like "everyone still here is ready" to the game.
      if (this.#movedTo) return;
      const result = originalOnClose(connection, ...rest);
      this.#away.update(this.players, Date.now());
      return this.#thenSave(result);
    };

    const originalOnAlarm = self.onAlarm.bind(this);
    self.onAlarm = () => (this.#movedTo ? undefined : this.#thenSave(this.#runTimeout(originalOnAlarm, false)));

    const originalOnMessage = self.onMessage.bind(this);
    self.onMessage = (connection: Connection, message: unknown) => {
      const live = this.#live.get(connection.id);
      if (live) live.seen = Date.now();
      if (message === "ping") {
        connection.send("pong");
        return;
      }
      // The answer to the sweep's ping.
      if (message === "pong") return;
      if (this.#movedTo || this.#moving) return;
      if (message === "leave") {
        const pid = this.connIndex.get(connection.id);
        if (pid) this.#markLeaving(pid, connection);
        return;
      }
      if (message === "time-up") {
        return this.#thenSave(this.#runTimeout(originalOnAlarm, true));
      }
      const gameId = changeGameRequest(message);
      if (gameId) return this.#changeGame(connection, gameId);
      return this.#thenSave(originalOnMessage(connection, message));
    };
  }

  // The host picked another game (see 6 above).
  async #changeGame(connection: Connection, gameId: string) {
    const player = this.players.get(this.connIndex.get(connection.id) ?? "");
    const namespace = (this.env as any)[bindingName(gameId)];
    if (!player?.isHost || !CHANGE_GAME_PHASES.has(this.phase)) return;
    if (!namespace || !GAMES.some((g) => g.id === gameId) || namespace.idFromName(this.name).equals(this.ctx.id)) return;

    this.#moving = true;
    try {
      // The new room is ready, and the code leads to it, before anyone goes.
      const target = (await getServerByName(namespace, this.name)) as unknown as GameServer;
      await target.resetForParty();
      const lobby = (await getServerByName((this.env as any).Lobby, "global")) as unknown as Lobby;
      await lobby.moveRoom(this.name, gameId);
      await this.ctx.storage.put(MOVED_KEY, gameId);
      await this.ctx.storage.deleteAlarm();
      this.#movedTo = gameId;
    } catch (err) {
      // The host's sheet offers another try when nothing happens.
      console.error("Couldn't change games.", err);
      return;
    } finally {
      this.#moving = false;
    }
    for (const live of this.#live.values()) this.#sendMove(live.connection, this.connIndex.get(live.connection.id) ?? null);
  }

  // Everyone keeps their name, and only the host at the time arrives as one.
  #sendMove(connection: Connection, pid: string | null) {
    const player = pid ? this.players.get(pid) : undefined;
    try {
      connection.send(JSON.stringify({ type: "move", gameId: this.#movedTo, name: player?.name ?? null, host: player?.isHost ?? false }));
    } catch {}
  }

  /**
   * A party is moving to this game, maybe back to it: an empty lobby, with
   * the settings from last time. Called by the room they're coming from.
   */
  async resetForParty() {
    const self = this as any;
    // Anyone still connected here is a leftover from an earlier visit.
    for (const { connection } of this.#live.values()) {
      try {
        connection.close(4002, "reset");
      } catch {}
    }
    this.#live.clear();
    this.#stopSweep();
    this.connIndex.clear();
    this.#leaving.clear();
    const fresh = JSON.parse(this.#fresh, reviver) as Record<string, unknown>;
    for (const key of this.persistKeys) {
      if (!KEEP_ON_RESET.has(key)) self[key] = fresh[key];
    }
    this.#away = new AwayTracker();
    this.#handledDeadline = 0;
    this.#hostDueBy = Date.now() + HOST_ARRIVES_MS;
    this.#movedTo = null;
    await this.ctx.storage.delete(MOVED_KEY);
    await this.ctx.storage.deleteAlarm();
    await this.save();
  }

  // Runs the game's timeout handler (its onAlarm) at most once per
  // deadline, whether the alarm or a client's "time-up" gets there first.
  // A game with no deadline set (roundEndsAt 0, or no timer at all) uses
  // alarms for other things, so a real alarm passes straight through.
  async #runTimeout(onAlarm: () => unknown, fromClient: boolean) {
    const deadline: number = (this as any).roundEndsAt ?? 0;
    if (!deadline) {
      if (!fromClient) await onAlarm();
      return;
    }
    if (Date.now() < deadline - TIME_UP_TOLERANCE_MS) return;
    if (this.#handledDeadline === deadline) return;
    this.#handledDeadline = deadline;
    if (fromClient) {
      // The alarm for this deadline is now redundant.
      await this.ctx.storage.deleteAlarm();
    }
    await onAlarm();
  }

  // A phone that dies or sleeps often never closes its socket, so its
  // close event can take minutes to arrive. Treat a connection that has
  // gone quiet past STALE_CONNECTION_MS as closed: run onClose for it now
  // (a late real close is then ignored, since the games look connections
  // up by id and it'll be gone) and drop the socket. A connection that's
  // only been quiet a while gets a ping, so a page that's alive answers.
  // In the lobby, the sweep also gives up seats that have been away too
  // long.
  #startSweep() {
    if (this.#sweepTimer) return;
    this.#sweepTimer = setInterval(() => {
      const now = Date.now();
      for (const { connection, seen } of [...this.#live.values()]) {
        const quiet = now - seen;
        if (quiet >= STALE_CONNECTION_MS) {
          try {
            connection.close(4000, "stale");
          } catch {}
          (this as any).onClose(connection, 4000, "stale", false);
        } else if (quiet >= PROBE_AFTER_MS) {
          try {
            connection.send("ping");
          } catch {}
        }
      }
      this.#settleSeats();
      if (this.#live.size === 0) this.#stopSweep();
    }, STALE_SWEEP_MS);
  }

  // The beacon a closing page sends (see src/shared/connection.ts). It only
  // starts the clock: a player who is connected again by the time it runs
  // out keeps everything.
  async onRequest(request: Request): Promise<Response> {
    const url = new URL(request.url);
    if (request.method === "POST" && url.pathname.endsWith("/leave")) {
      const pid = url.searchParams.get("pid");
      if (pid && !this.#movedTo && this.players.has(pid)) this.#markLeaving(pid);
      return new Response(null, { status: 204 });
    }
    return new Response("Not found", { status: 404 });
  }

  // The leaving page's socket often stays open a while (browsers don't
  // always close it as they leave), which would keep the player looking
  // connected, so it's closed here. A message names its connection; for a
  // beacon, it's that player's connections but a brand new one.
  #markLeaving(pid: string, from?: Connection) {
    const now = Date.now();
    this.#leaving.set(pid, now);
    for (const [id, live] of [...this.#live]) {
      if (this.connIndex.get(id) !== pid) continue;
      if (from ? id !== from.id : now - live.opened < FRESH_CONNECTION_MS) continue;
      try {
        live.connection.close(4001, "left");
      } catch {}
      (this as any).onClose(live.connection, 4001, "left", true);
    }
    setTimeout(() => this.#settleSeats(), LEAVE_GRACE_MS + 50);
  }

  // Lets go of players who left (said so and didn't come back) and, in the
  // lobby, of seats away too long, and makes sure the host is someone who's
  // still here. Run by the sweep and after each "leave".
  #settleSeats() {
    if (this.#movedTo || this.#moving) return;
    const now = Date.now();
    let changed = false;
    for (const [id, at] of this.#leaving) {
      if (now - at < LEAVE_GRACE_MS) continue;
      this.#leaving.delete(id);
      if (this.players.get(id)?.connected === false) this.#away.markGone(id);
    }
    if (this.phase === "lobby" && this.dropAwayPlayers()) changed = true;
    // Mid-game, seats stay until the next round, but a host who's gone
    // shouldn't hold everyone up until then.
    const gone = new Set(this.#away.expired(this.players, now, SEAT_GRACE_MS));
    const hostOnTheWay = now < this.#hostDueBy && ![...this.players.values()].some((p) => p.isHost);
    if (!hostOnTheWay && passHost(this.players, gone)) changed = true;
    if (changed) {
      this.broadcastPlayers();
      this.scheduleSave();
    }
  }

  #stopSweep() {
    clearInterval(this.#sweepTimer ?? undefined);
    this.#sweepTimer = null;
  }

  #thenSave(result: unknown) {
    if (result instanceof Promise) {
      return result.finally(() => this.scheduleSave());
    }
    this.scheduleSave();
    return result;
  }

  async onStart() {
    // Runs once, before anything has changed the fields from their defaults.
    this.#fresh = this.#stateJson();
    this.#movedTo = (await this.ctx.storage.get<string>(MOVED_KEY)) ?? null;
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
    for (const player of this.players.values()) {
      player.connected = false;
      player.connectionId = null;
    }
    this.#away.update(this.players, Date.now());
  }

  scheduleSave() {
    if (this.#saveTimer) return;
    this.#saveTimer = setTimeout(() => {
      this.#saveTimer = null;
      this.save().catch((err) => console.error("Saving game state failed:", err));
    }, SAVE_DELAY_MS);
  }

  #stateJson() {
    const self = this as any;
    const state: Record<string, unknown> = {};
    for (const key of this.persistKeys) state[key] = self[key];
    return JSON.stringify(state, replacer);
  }

  async save() {
    const json = this.#stateJson();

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
   * Removes the players who have been away for SEAT_GRACE_MS or more, and
   * returns whether anyone was removed. Call it as a game or round starts
   * or the table goes back to the lobby, instead of removing everyone
   * who's disconnected at that moment: a player whose phone is only locked
   * keeps their seat and is dealt in. The caller broadcasts the change.
   */
  dropAwayPlayers(): boolean {
    const gone = this.#away.expired(this.players, Date.now());
    for (const pid of gone) this.players.delete(pid);
    if (gone.length > 0) passHost(this.players);
    return gone.length > 0;
  }
}
