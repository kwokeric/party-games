import {
  type Connection,
  type ConnectionContext,
  type WSMessage,
} from "partyserver";
import { GameServer } from "../game-server";
import prompts from "../../public/games/telestrations/prompts.json";

// The full chain-rotation engine (rotation math, private per-turn delivery,
// alarm-forced placeholders, a freely-browsable reveal at the end), with
// real freehand drawings: draw rounds submit vector strokes (see
// public/games/telestrations/drawing.js for the client-side canvas and the
// matching NORM_WIDTH/NORM_HEIGHT normalized space), guess rounds submit
// text, alternating by entry index. This DO never renders a stroke itself —
// it only stores and relays the point data — so there's no dependency on
// drawing.js's DOM-only pieces (canvas, pointer events) here.

type Phase = "lobby" | "playing" | "results";

const MIN_PLAYERS = 4;
const MAX_PLAYERS = 8;

const MIN_ROUND_DURATION_MS = 20_000;
const MAX_ROUND_DURATION_MS = 120_000;
const DURATION_STEP_MS = 10_000;
const DEFAULT_ROUND_DURATION_MS = 60_000;

type Difficulty = "easy" | "hard";
const DEFAULT_DIFFICULTY: Difficulty = "easy";

// Must match drawing.js's NORM_WIDTH/NORM_HEIGHT — this is the fixed space
// every client normalizes stroke points into, so a drawing replays
// correctly on any viewer's screen regardless of their canvas's own size.
const NORM_WIDTH = 1000;
const NORM_HEIGHT = 750;
// Generous but bounded, so a malformed or hostile client can't balloon a
// drawing's payload before it gets relayed on to every other player.
const MAX_STROKES = 500;
const MAX_POINTS_PER_STROKE = 800;
const MAX_TOTAL_POINTS = 6000;

type Point = { x: number; y: number };
type Entry = { type: "text"; text: string } | { type: "drawing"; strokes: Point[][] };
type Chain = { entries: Entry[] };

type Player = {
  id: string;
  // The connection currently live for this player, or null while they're
  // disconnected. Never used as the player's identity — connections come
  // and go on reconnect, this.players is keyed by the stable id instead.
  connectionId: string | null;
  name: string;
  isHost: boolean;
  connected: boolean;
  ready: boolean;
  submitted: boolean;
};

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

// Easy: one plain word. Hard: the original "weird two-noun mashup" prompt.
function pickPrompt(difficulty: Difficulty): string {
  const i = Math.floor(Math.random() * prompts.length);
  if (difficulty === "easy") return prompts[i];
  let j = Math.floor(Math.random() * prompts.length);
  while (j === i) j = Math.floor(Math.random() * prompts.length);
  return `${prompts[i]} ${prompts[j]}`;
}

// Never trusts the shape of client input: drops anything that isn't a
// finite {x, y} pair, clamps coordinates into the normalized space (so an
// out-of-range point can't break another viewer's render), and caps both
// stroke count and points per stroke.
function sanitizeStrokes(input: unknown): Point[][] {
  if (!Array.isArray(input)) return [];
  const strokes: Point[][] = [];
  let totalPoints = 0;

  for (const rawStroke of input.slice(0, MAX_STROKES)) {
    if (!Array.isArray(rawStroke)) continue;
    const cleaned: Point[] = [];
    for (const rawPoint of rawStroke.slice(0, MAX_POINTS_PER_STROKE)) {
      if (totalPoints >= MAX_TOTAL_POINTS) break;
      const point = rawPoint as { x?: unknown; y?: unknown } | null;
      if (!point || typeof point.x !== "number" || typeof point.y !== "number") continue;
      if (!Number.isFinite(point.x) || !Number.isFinite(point.y)) continue;
      cleaned.push({ x: clamp(point.x, 0, NORM_WIDTH), y: clamp(point.y, 0, NORM_HEIGHT) });
      totalPoints++;
    }
    if (cleaned.length > 0) strokes.push(cleaned);
    if (totalPoints >= MAX_TOTAL_POINTS) break;
  }
  return strokes;
}

export default class Telestrations extends GameServer<Player> {
  persistKeys = ["players", "phase", "roundDurationMs", "difficulty", "playerOrder", "chains", "round", "roundEndsAt", "submittedIds", "drafts"];

  players = new Map<string, Player>();
  // Maps a live connection id to the stable player id that owns it, so a
  // reconnect (which always arrives as a brand new connection) can be
  // reattached to the same seat in playerOrder instead of being orphaned.
  connIndex = new Map<string, string>();
  phase: Phase = "lobby";

  roundDurationMs = DEFAULT_ROUND_DURATION_MS;
  difficulty: Difficulty = DEFAULT_DIFFICULTY;

  // Frozen at game start — the whole rotation formula below is keyed off
  // these ids, so this array must never change once a game is running.
  playerOrder: string[] = [];
  chains: Chain[] = [];
  round = 0; // 1..N-1 while playing
  // The round resolveRound has already started wrapping up, if any.
  resolvedRound = 0;
  roundEndsAt = 0;
  submittedIds = new Set<string>();
  // Latest in-progress strokes per player for the current draw round, kept
  // up to date as they draw (not just at submit time). The client's own
  // timeout auto-submit can lose the race against the server's alarm —
  // especially a backgrounded tab, where browsers throttle JS timers but
  // this alarm fires regardless — so the alarm-driven placeholder below
  // falls back to the latest draft instead of a blank canvas.
  drafts = new Map<string, Point[][]>();

  onConnect(connection: Connection, ctx: ConnectionContext) {
    const url = new URL(ctx.request.url);
    // The client mints and persists this in sessionStorage per room, so a
    // page refresh reconnects as the SAME player instead of a new one —
    // critically, as the SAME seat in the frozen playerOrder array, so
    // their chain assignment and submission state carry over. A connection
    // with no pid (an old cached tab, a non-browser client) falls back to
    // the connection id, same as the old unconditional behavior.
    const pid = url.searchParams.get("pid") || connection.id;
    const requestedName = url.searchParams.get("name")?.trim().slice(0, 20);

    const existing = this.players.get(pid);
    if (existing) {
      existing.connectionId = connection.id;
      existing.connected = true;
    } else {
      const isHost = url.searchParams.get("host") === "1" && !this.hasHost();
      this.players.set(pid, {
        id: pid,
        connectionId: connection.id,
        name: requestedName || `Player ${this.players.size + 1}`,
        isHost,
        connected: true,
        ready: false,
        submitted: false,
      });
    }
    this.connIndex.set(connection.id, pid);

    connection.send(JSON.stringify({ type: "you", id: pid }));
    // Players first, so the replayed state below can rely on the roster
    // (names, colors) already being there.
    this.broadcastPlayers();
    this.sendStateTo(connection);
  }

  // Finds the player behind whichever connection sent a message — never
  // keyed directly off connection.id, since that changes on every reconnect.
  playerFor(connection: Connection): Player | undefined {
    const pid = this.connIndex.get(connection.id);
    return pid ? this.players.get(pid) : undefined;
  }

  onClose(connection: Connection) {
    const pid = this.connIndex.get(connection.id);
    this.connIndex.delete(connection.id);
    if (!pid) return;
    const player = this.players.get(pid);
    // A reconnect can attach a new connection to this player before the
    // old socket's own close event arrives — ignore a close that's no
    // longer the current connection for this seat.
    if (!player || player.connectionId !== connection.id) return;

    // Once playerOrder is frozen, the rotation math is keyed off these ids
    // forever — deleting the record on close (like the other games do)
    // would permanently orphan that seat. Mark it disconnected instead.
    // isHost is deliberately left untouched: a matching reconnect (same
    // pid) should come back as host if they left as host — hasHost()
    // below is what lets a DIFFERENT player claim the role if the
    // original host never returns.
    // In the lobby the seat is only removed if they don't come back soon
    // (see GameServer), so a phone blinking offline keeps its place.
    player.connectionId = null;
    player.connected = false;
    if (this.phase === "lobby") this.removeFromLobbyLater(pid);
    this.broadcastPlayers();
    this.checkAllSubmitted();
  }

  onMessage(connection: Connection, message: WSMessage) {
    if (typeof message !== "string") return;
    let data: {
      type?: string;
      text?: string;
      strokes?: unknown;
      roundDurationMs?: number;
      difficulty?: string;
    };
    try {
      data = JSON.parse(message);
    } catch {
      return;
    }

    if (data.type === "start") {
      this.startGame(connection);
    } else if (data.type === "settings") {
      this.updateSettings(connection, data.roundDurationMs, data.difficulty);
    } else if (data.type === "ready") {
      this.handleReady(connection);
    } else if (data.type === "submit") {
      this.submitEntry(connection, data);
    } else if (data.type === "draft") {
      this.saveDraft(connection, data.strokes);
    } else if (data.type === "reset") {
      this.resetToLobby(connection);
    }
  }

  hasHost(): boolean {
    return [...this.players.values()].some((p) => p.isHost && p.connected);
  }

  // Only the host, and only from the lobby — mirrors Match the Color's
  // settings gate, so mid-game changes can't desync a round already in
  // flight.
  updateSettings(connection: Connection, roundDurationMs?: number, difficulty?: string) {
    const player = this.playerFor(connection);
    if (!player?.isHost) return;
    if (this.phase !== "lobby") return;

    if (typeof roundDurationMs === "number") {
      this.roundDurationMs = clamp(roundDurationMs, MIN_ROUND_DURATION_MS, MAX_ROUND_DURATION_MS);
    }
    if (difficulty === "easy" || difficulty === "hard") {
      this.difficulty = difficulty;
    }
    this.broadcastPlayers();
  }

  startGame(connection: Connection) {
    const host = this.playerFor(connection);
    if (!host?.isHost) return;
    if (this.phase !== "lobby") return;
    if (this.players.size < MIN_PLAYERS || this.players.size > MAX_PLAYERS) return;

    const everyoneElseReady = [...this.players.values()].filter((p) => !p.isHost).every((p) => p.ready);
    if (!everyoneElseReady) return;

    this.playerOrder = [...this.players.keys()];
    this.chains = this.playerOrder.map(() => ({
      entries: [{ type: "text", text: pickPrompt(this.difficulty) }],
    }));
    for (const p of this.players.values()) p.ready = false;
    this.beginRound(1);
  }

  async beginRound(round: number) {
    this.round = round;
    this.resolvedRound = 0;
    this.phase = "playing";
    this.submittedIds = new Set();
    this.drafts = new Map();
    for (const p of this.players.values()) p.submitted = false;
    this.roundEndsAt = Date.now() + this.roundDurationMs;
    await this.ctx.storage.setAlarm(this.roundEndsAt);

    for (const p of this.players.values()) {
      if (!p.connectionId) continue;
      const conn = this.getConnection(p.connectionId);
      if (conn) this.sendRoundTo(conn, p.id);
    }
    this.broadcastPlayers();
  }

  // Round r asks playerOrder[i] to respond to chains[(i - r) mod N]'s entry
  // at index r-1, and their response becomes that chain's entry r. This is
  // a bijection every round: every chain gets exactly one player, every
  // player gets exactly one chain.
  chainIndexFor(playerId: string, round: number): number | null {
    const i = this.playerOrder.indexOf(playerId);
    if (i === -1) return null;
    const n = this.playerOrder.length;
    return (((i - round) % n) + n) % n;
  }

  // Odd rounds illustrate the previous (always text) entry; even rounds
  // guess at the previous (always drawn) entry. Entry index parity mirrors
  // this exactly: entries[0, 2, 4, ...] are text, entries[1, 3, 5, ...] are
  // drawings — so this one check derives both.
  roundKind(round: number): "draw" | "guess" {
    return round % 2 === 1 ? "draw" : "guess";
  }

  // Content differs for every player every round, so (unlike the broadcast-
  // heavy games) this has to go out as individual private sends.
  sendRoundTo(connection: Connection, playerId: string) {
    const chainIndex = this.chainIndexFor(playerId, this.round);
    if (chainIndex === null) return;
    const chain = this.chains[chainIndex];
    const prevEntry: Entry = chain.entries[this.round - 1] ?? { type: "text", text: "" };
    const totalRounds = this.playerOrder.length - 1;
    // Who made the entry being responded to (the chain's owner for the
    // starting prompt), so the screen can say "MAYA drew this".
    const prevAuthorId = this.playerOrder[(chainIndex + this.round - 1) % this.playerOrder.length];

    connection.send(
      JSON.stringify({
        type: "round-start",
        round: this.round,
        totalRounds,
        kind: this.roundKind(this.round),
        prevEntry,
        prevAuthorId,
        durationMs: this.roundDurationMs,
        endsAt: this.roundEndsAt,
      })
    );
  }

  submitEntry(connection: Connection, data: { text?: string; strokes?: unknown }) {
    if (this.phase !== "playing") return;
    const player = this.playerFor(connection);
    if (!player || this.submittedIds.has(player.id)) return;
    const chainIndex = this.chainIndexFor(player.id, this.round);
    if (chainIndex === null) return;

    // The round's kind — not anything the client claims — decides what
    // shape this submission must take.
    const entry: Entry =
      this.roundKind(this.round) === "draw"
        ? { type: "drawing", strokes: sanitizeStrokes(data.strokes) }
        : {
            type: "text",
            text: (typeof data.text === "string" ? data.text : "").trim().slice(0, 140) || "(blank)",
          };

    this.chains[chainIndex].entries[this.round] = entry;
    this.submittedIds.add(player.id);
    this.drafts.delete(player.id);
    player.submitted = true;
    this.broadcastPlayers();
    this.checkAllSubmitted();
  }

  // Lightweight, silent update of what a player has drawn so far this
  // round — not a submission (doesn't mark them as submitted, doesn't
  // broadcast). Purely a safety net for resolveRound's placeholder below.
  saveDraft(connection: Connection, strokes: unknown) {
    if (this.phase !== "playing") return;
    if (this.roundKind(this.round) !== "draw") return;
    const player = this.playerFor(connection);
    if (!player || this.submittedIds.has(player.id)) return;
    this.drafts.set(player.id, sanitizeStrokes(strokes));
  }

  // Checked against the frozen seat list, not however many players are
  // currently connected — a disconnected seat still owes a submission, and
  // the alarm (not this check) is what fills it in with a placeholder.
  checkAllSubmitted() {
    if (this.phase !== "playing") return;
    if (this.playerOrder.length === 0) return;
    const allSubmitted = this.playerOrder.every((id) => this.submittedIds.has(id));
    if (allSubmitted) this.resolveRound();
  }

  async onAlarm() {
    if (this.phase === "playing") await this.resolveRound();
  }

  async resolveRound() {
    // The last submission and the timeout can both land here; advancing
    // twice would skip a round, so only the first call per round proceeds.
    if (this.phase !== "playing" || this.resolvedRound === this.round) return;
    this.resolvedRound = this.round;
    await this.ctx.storage.deleteAlarm();

    // Anyone who never explicitly submitted (AFK, disconnected, backgrounded
    // tab, or just too slow) gets whatever they'd drawn so far instead of a
    // blank canvas — only an actually-blank draft (or no draft at all)
    // falls back to an empty drawing.
    const kind = this.roundKind(this.round);
    for (const id of this.playerOrder) {
      if (this.submittedIds.has(id)) continue;
      const chainIndex = this.chainIndexFor(id, this.round);
      if (chainIndex === null) continue;
      this.chains[chainIndex].entries[this.round] =
        kind === "draw" ? { type: "drawing", strokes: this.drafts.get(id) ?? [] } : { type: "text", text: "(no answer)" };
    }

    const totalRounds = this.playerOrder.length - 1;
    if (this.round >= totalRounds) {
      this.finishGame();
    } else {
      await this.beginRound(this.round + 1);
    }
  }

  chainEntriesForReveal(chainIndex: number) {
    const chain = this.chains[chainIndex];
    const n = this.playerOrder.length;
    return chain.entries.map((entry, idx) => {
      const authorId = this.playerOrder[(chainIndex + idx) % n];
      return { ...entry, authorId, authorName: this.players.get(authorId)?.name ?? "?" };
    });
  }

  allChainsForReveal() {
    return this.chains.map((_, chainIndex) => this.chainEntriesForReveal(chainIndex));
  }

  // No host-paced stepping and no voting — every chain goes out to
  // everyone at once, so each player can page back and forth through them
  // independently and at their own pace. This phase then doubles as "is
  // everyone ready to play again?", gated the same way dealing a new
  // Secret Hitler round is: the host's own button only unlocks once every
  // other player has readied up.
  finishGame() {
    this.phase = "results";
    for (const p of this.players.values()) p.ready = false;
    this.broadcast(JSON.stringify({ type: "results", chains: this.allChainsForReveal() }));
    this.broadcastPlayers();
  }

  // A single "ready" message means different things depending on the
  // phase: toggling the optional lobby signal, or (one-way, can't undo)
  // confirming "play again" once the game is over.
  handleReady(connection: Connection) {
    const player = this.playerFor(connection);
    if (!player) return;

    if (this.phase === "lobby") {
      if (player.isHost) return;
      player.ready = !player.ready;
      this.broadcastPlayers();
      return;
    }

    if (this.phase === "results") {
      if (player.ready) return;
      player.ready = true;
      this.broadcastPlayers();
    }
  }

  resetToLobby(connection: Connection) {
    const host = this.playerFor(connection);
    if (!host?.isHost) return;

    if (this.phase === "results") {
      // Someone who disconnected during results and never came back
      // shouldn't block the host from starting a new game.
      const everyoneElseReady = [...this.players.values()]
        .filter((p) => !p.isHost && p.connected)
        .every((p) => p.ready);
      if (!everyoneElseReady) return;
    }

    this.phase = "lobby";
    this.playerOrder = [];
    this.chains = [];
    this.round = 0;
    this.submittedIds = new Set();
    this.drafts = new Map();
    // Anyone who never came back by the time the host resets doesn't
    // linger in the next lobby.
    for (const [id, p] of this.players) {
      if (!p.connected) this.players.delete(id);
    }
    for (const p of this.players.values()) {
      p.ready = false;
      p.submitted = false;
    }
    this.broadcast(JSON.stringify({ type: "lobby" }));
    this.broadcastPlayers();
  }

  sendStateTo(connection: Connection) {
    const player = this.playerFor(connection);
    if (!player) return;

    if (this.phase === "playing") {
      this.sendRoundTo(connection, player.id);
    } else if (this.phase === "results") {
      connection.send(JSON.stringify({ type: "results", chains: this.allChainsForReveal() }));
    }
  }

  broadcastPlayers() {
    this.broadcast(
      JSON.stringify({
        type: "players",
        phase: this.phase,
        minPlayers: MIN_PLAYERS,
        maxPlayers: MAX_PLAYERS,
        settings: { roundDurationMs: this.roundDurationMs, difficulty: this.difficulty },
        players: [...this.players.values()].map((p) => ({
          id: p.id,
          name: p.name,
          isHost: p.isHost,
          connected: p.connected,
          ready: p.ready,
          submitted: p.submitted,
        })),
      })
    );
  }
}
