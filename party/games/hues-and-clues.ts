import {
  type Connection,
  type ConnectionContext,
  type WSMessage,
} from "partyserver";
import { GameServer } from "../game-server";
import {
  chebyshevDistance,
  DEFAULT_GUESS_DURATION_MS,
  isValidCell,
  MAX_GUESS_DURATION_MS,
  MAX_PLAYERS,
  MIN_GUESS_DURATION_MS,
  MIN_PLAYERS,
  pickCardOptions,
  pointsForDistance,
  randomCell,
  sanitizeClue,
  type Cell,
} from "../../src/games/hues-and-clues/rules";

// Each round: one player (the clue-giver) privately gets 4 random cells on
// the grid, picks one as their secret target, then gives everyone a single
// word as a clue. Guessers take turns, one at a time, placing a guess pin —
// once a cell is claimed, nobody else may place on it. After everyone's had
// one guess, the clue-giver gives a second clue (up to two words, may reuse
// the first), and the same turn order goes around again for a final guess.
// Scoring is based on that final guess. Clue-giving rotates through every
// player once per game. Colors are never sent over the wire — only
// {col, row} — the board size and color math are shared with the page
// through src/games/hues-and-clues/rules.ts.

type Phase = "lobby" | "turn" | "guessing" | "clue2" | "reveal" | "final";

const TURN_DURATION_MS = 60_000; // time to pick a card + give the first clue
const CLUE2_DURATION_MS = 45_000; // time to give the second clue

// With no guess limit, how long a disconnected guesser has to come back
// before their turn is skipped.
const ABSENT_GUESSER_GRACE_MS = 30_000;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

type GuessRound = 1 | 2;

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
  score: number;
};

function cellKey(cell: Cell): string {
  return `${cell.col},${cell.row}`;
}

export default class HuesAndClues extends GameServer<Player> {
  persistKeys = ["players", "phase", "guessDurationMs", "playerOrder", "turnIndex", "cardOptions", "targetCell", "guessOrder", "guessTurnIndex", "guessRound", "occupiedCells", "roundEndsAt", "clue1", "clue2", "guesses1", "guesses2", "lastReveal", "draftCard", "draftClue", "draftGuess"];

  players = new Map<string, Player>();
  // Maps a live connection id to the stable player id that owns it, so a
  // reconnect (which always arrives as a brand new connection) can be
  // reattached to the same seat in playerOrder/guessOrder instead of being
  // orphaned.
  connIndex = new Map<string, string>();
  phase: Phase = "lobby";

  guessDurationMs: number | null = DEFAULT_GUESS_DURATION_MS;

  // Frozen at game start — turn rotation is keyed off these ids, so this
  // array must never change once a game is running.
  playerOrder: string[] = [];
  turnIndex = 0; // playerOrder[turnIndex] is this round's clue-giver

  cardOptions: Cell[] = [];
  targetCell: Cell | null = null;
  clue1 = "";
  clue2 = "";

  // Turn order for guessing (playerOrder minus the clue-giver), and where
  // we are in it. Re-used for both guess rounds within one turn.
  guessOrder: string[] = [];
  guessTurnIndex = 0;
  guessRound: GuessRound = 1;
  guesses1 = new Map<string, Cell>();
  guesses2 = new Map<string, Cell>();
  // Once any player claims a cell (in either guess round), nobody else may
  // place there for the rest of this turn — "col,row" -> playerId.
  occupiedCells = new Map<string, string>();

  roundEndsAt = 0;

  // What the player whose step it is has on screen but hasn't sent yet: the
  // card they tapped, the clue they've typed, or the pin they've placed.
  // Used if their time runs out.
  draftCard: number | null = null;
  draftClue = "";
  draftGuess: Cell | null = null;

  // The current round's reveal message, kept so a player who refreshes
  // during the reveal sees it (and its Continue button) again instead of
  // stalling everyone else waiting on their ready.
  lastReveal: string | null = null;

  onConnect(connection: Connection, ctx: ConnectionContext) {
    const url = new URL(ctx.request.url);
    // The client mints and persists this in sessionStorage per room, so a
    // page refresh reconnects as the SAME player instead of a new one —
    // critically, as the SAME seat in playerOrder/guessOrder, so whose turn
    // it is carries over correctly. A connection with no pid (an old cached
    // tab, a non-browser client) falls back to the connection id, same as
    // the old unconditional behavior.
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
        score: 0,
      });
    }
    this.connIndex.set(connection.id, pid);

    // Back in time for their own (untimed) guess turn: cancel the skip.
    this.armAbsentGuesserAlarm();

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

    // Once playerOrder is frozen, turn rotation is keyed off these ids
    // forever — deleting the record (like a fresh lobby would) would
    // permanently corrupt whose turn is next. Mark it disconnected instead.
    // isHost is deliberately left untouched: a matching reconnect (same
    // pid) should come back as host if they left as host — hasHost()
    // below is what lets a DIFFERENT player claim the role if the
    // original host never returns. A disconnect mid-guess on their own
    // turn is skipped by the per-turn alarm (or, with no guess limit, by
    // armAbsentGuesserAlarm below) like any other stall.
    // The seat is only given up if they stay away for several minutes
    // (see GameServer), so a phone blinking offline keeps its place.
    player.connectionId = null;
    player.connected = false;
    this.broadcastPlayers();
    this.armAbsentGuesserAlarm();
  }

  onMessage(connection: Connection, message: WSMessage) {
    if (typeof message !== "string") return;
    let data: {
      type?: string;
      index?: number;
      text?: string;
      col?: number;
      row?: number;
      guessDurationMs?: number | null;
    };
    try {
      data = JSON.parse(message);
    } catch {
      return;
    }

    if (data.type === "start") {
      this.startGame(connection);
    } else if (data.type === "settings") {
      this.updateSettings(connection, data.guessDurationMs);
    } else if (data.type === "ready") {
      this.handleReady(connection);
    } else if (data.type === "pick-card" && typeof data.index === "number") {
      this.pickCard(connection, data.index);
    } else if (data.type === "submit-clue") {
      this.submitClue(connection, data.text);
    } else if (data.type === "submit-clue2") {
      this.submitClue2(connection, data.text);
    } else if (data.type === "submit-guess" && typeof data.col === "number" && typeof data.row === "number") {
      this.submitGuess(connection, { col: data.col, row: data.row });
    } else if (data.type === "draft") {
      this.saveDraft(connection, data);
    } else if (data.type === "back-to-lobby") {
      this.backToLobby(connection);
    }
  }

  // The host's Change button on the final screen: straight back to the
  // lobby to adjust settings, without waiting for everyone to press Play again.
  backToLobby(connection: Connection) {
    const host = this.playerFor(connection);
    if (!host?.isHost || this.phase !== "final") return;
    this.resetToLobby();
  }

  // A disconnected host can't send anything, so excluding them lets a
  // different player claim host via ?host=1 if the original never returns —
  // while a matching reconnect (same pid) restores the original's own
  // isHost flag untouched, since it's never cleared on disconnect.
  hasHost(): boolean {
    return [...this.players.values()].some((p) => p.isHost && p.connected);
  }

  // Only the host, and only from the lobby — mirrors Match the Color's
  // settings gate, so a change mid-game can't desync a turn already in
  // flight. `null` (no limit) is always accepted as-is; a real duration is
  // clamped into the allowed range.
  updateSettings(connection: Connection, guessDurationMs?: number | null) {
    const player = this.playerFor(connection);
    if (!player?.isHost) return;
    if (this.phase !== "lobby") return;

    if (guessDurationMs === null) {
      this.guessDurationMs = null;
    } else if (typeof guessDurationMs === "number") {
      this.guessDurationMs = clamp(guessDurationMs, MIN_GUESS_DURATION_MS, MAX_GUESS_DURATION_MS);
    }
    this.broadcastPlayers();
  }

  // Only the host, only from the lobby, and only once every other player
  // has readied up — mirrors Secret Hitler's dealRoles gate.
  startGame(connection: Connection) {
    const host = this.playerFor(connection);
    if (!host?.isHost) return;
    if (this.phase !== "lobby") return;
    if (this.players.size < MIN_PLAYERS || this.players.size > MAX_PLAYERS) return;

    // Someone whose phone is locked doesn't hold up the start; they keep
    // their seat and are dealt in all the same.
    const everyoneElseReady = [...this.players.values()].filter((p) => !p.isHost && p.connected).every((p) => p.ready);
    if (!everyoneElseReady) return;

    this.playerOrder = [...this.players.keys()];
    this.turnIndex = 0;
    for (const p of this.players.values()) {
      p.score = 0;
      p.ready = false;
    }
    this.beginTurn();
  }

  clueGiverId(): string | null {
    return this.playerOrder[this.turnIndex] ?? null;
  }

  async beginTurn() {
    this.phase = "turn";
    this.cardOptions = pickCardOptions();
    this.draftCard = null;
    this.draftClue = "";
    this.draftGuess = null;
    this.targetCell = null;
    this.clue1 = "";
    this.clue2 = "";
    this.guessOrder = this.playerOrder.filter((id) => id !== this.clueGiverId());
    this.guessTurnIndex = 0;
    this.guessRound = 1;
    this.guesses1 = new Map();
    this.guesses2 = new Map();
    this.occupiedCells = new Map();
    this.roundEndsAt = Date.now() + TURN_DURATION_MS;
    await this.ctx.storage.setAlarm(this.roundEndsAt);

    for (const p of this.players.values()) {
      if (!p.connectionId) continue;
      const conn = this.getConnection(p.connectionId);
      if (conn) this.sendTurnStateTo(conn, p.id);
    }
    this.broadcastPlayers();
  }

  sendTurnStateTo(connection: Connection, playerId: string) {
    const clueGiverId = this.clueGiverId();
    const isClueGiver = playerId === clueGiverId;
    connection.send(
      JSON.stringify({
        type: "turn-start",
        round: this.turnIndex + 1,
        totalRounds: this.playerOrder.length,
        clueGiverId,
        clueGiverName: this.players.get(clueGiverId ?? "")?.name ?? "?",
        isClueGiver,
        cardOptions: isClueGiver ? this.cardOptions : undefined,
        // Which card the clue-giver already locked in, so a refresh lands
        // them back on the clue step for THAT color instead of offering
        // the cards again (a second pick is ignored server-side).
        pickedIndex:
          isClueGiver && this.targetCell
            ? this.cardOptions.findIndex((c) => c.col === this.targetCell!.col && c.row === this.targetCell!.row)
            : undefined,
        durationMs: TURN_DURATION_MS,
        endsAt: this.roundEndsAt,
      })
    );
  }

  pickCard(connection: Connection, index: number) {
    if (this.phase !== "turn") return;
    if (this.playerFor(connection)?.id !== this.clueGiverId()) return;
    if (this.targetCell) return; // already picked this turn
    const cell = this.cardOptions[index];
    if (!cell) return;
    this.targetCell = cell;
  }

  submitClue(connection: Connection, text: unknown) {
    if (this.phase !== "turn") return;
    if (this.playerFor(connection)?.id !== this.clueGiverId()) return;
    if (!this.targetCell) return; // must pick a card first
    this.clue1 = sanitizeClue(text, 1);
    this.beginGuessing(1);
  }

  submitClue2(connection: Connection, text: unknown) {
    if (this.phase !== "clue2") return;
    if (this.playerFor(connection)?.id !== this.clueGiverId()) return;
    this.clue2 = sanitizeClue(text, 2);
    this.beginGuessing(2);
  }

  saveDraft(connection: Connection, data: { index?: unknown; text?: unknown; col?: unknown; row?: unknown }) {
    const playerId = this.playerFor(connection)?.id;
    if (!playerId) return;
    if (this.phase === "guessing") {
      const cell = { col: data.col, row: data.row };
      if (playerId === this.guessOrder[this.guessTurnIndex] && isValidCell(cell)) this.draftGuess = cell;
      return;
    }
    if ((this.phase !== "turn" && this.phase !== "clue2") || playerId !== this.clueGiverId()) return;
    if (typeof data.index === "number") this.draftCard = data.index;
    if (typeof data.text === "string") this.draftClue = data.text.slice(0, 100);
  }

  async beginGuessing(round: GuessRound) {
    this.phase = "guessing";
    this.guessRound = round;
    this.guessTurnIndex = 0;
    await this.startGuesserTurn();
  }

  // Advances to whoever's turn it is now; once the whole guessOrder has
  // gone, either moves on to the second clue or resolves the reveal.
  async startGuesserTurn() {
    this.draftGuess = null;
    if (this.guessTurnIndex >= this.guessOrder.length) {
      if (this.guessRound === 1) {
        await this.beginClue2();
      } else {
        await this.resolveReveal();
      }
      return;
    }
    // No limit (the default) means no visible timer — the turn simply
    // waits for that player to act, same as this codebase's other
    // "no timer" settings. The one exception is a guesser who isn't
    // connected: see armAbsentGuesserAlarm.
    if (this.guessDurationMs) {
      this.roundEndsAt = Date.now() + this.guessDurationMs;
      await this.ctx.storage.setAlarm(this.roundEndsAt);
    } else {
      this.roundEndsAt = 0;
      await this.armAbsentGuesserAlarm();
    }
    this.broadcastGuessTurn();
    this.broadcastPlayers();
  }

  // With no guess limit, a guesser whose phone died would stall the game
  // forever. While it's their turn and they're disconnected, a hidden
  // ABSENT_GUESSER_GRACE_MS alarm skips them unless they come back first.
  // Re-run whenever the current guesser connects or disconnects.
  async armAbsentGuesserAlarm() {
    if (this.phase !== "guessing" || this.guessDurationMs) return;
    const guesser = this.players.get(this.guessOrder[this.guessTurnIndex] ?? "");
    if (guesser && !guesser.connected) {
      await this.ctx.storage.setAlarm(Date.now() + ABSENT_GUESSER_GRACE_MS);
    } else {
      await this.ctx.storage.deleteAlarm();
    }
  }

  async beginClue2() {
    this.phase = "clue2";
    this.draftClue = "";
    this.roundEndsAt = Date.now() + CLUE2_DURATION_MS;
    await this.ctx.storage.setAlarm(this.roundEndsAt);

    for (const p of this.players.values()) {
      if (!p.connectionId) continue;
      const conn = this.getConnection(p.connectionId);
      if (conn) conn.send(JSON.stringify(this.clue2Payload(p.id)));
    }
    this.broadcastPlayers();
  }

  clue2Payload(forPlayerId: string) {
    return {
      type: "clue2-start",
      round: this.turnIndex + 1,
      totalRounds: this.playerOrder.length,
      isClueGiver: forPlayerId === this.clueGiverId(),
      clue1: this.clue1,
      // Their own color again, in case they refreshed or ran out of time.
      target: forPlayerId === this.clueGiverId() ? this.targetCell : undefined,
      // Where everyone's first guesses landed, to steer the second clue.
      round1Pins: this.pinsForRound(1),
      durationMs: CLUE2_DURATION_MS,
      endsAt: this.roundEndsAt,
    };
  }

  pinsForRound(round: GuessRound) {
    const map = round === 1 ? this.guesses1 : this.guesses2;
    return [...map.entries()].map(([id, cell]) => ({
      id,
      name: this.players.get(id)?.name ?? "?",
      col: cell.col,
      row: cell.row,
    }));
  }

  guessTurnPayload() {
    return {
      type: "guess-turn",
      round: this.turnIndex + 1,
      totalRounds: this.playerOrder.length,
      guessRound: this.guessRound,
      order: this.guessOrder.map((id) => ({ id, name: this.players.get(id)?.name ?? "?" })),
      turnIndex: this.guessTurnIndex,
      guesserId: this.guessOrder[this.guessTurnIndex] ?? null,
      clue1: this.clue1,
      clue2: this.clue2,
      round1Pins: this.pinsForRound(1),
      round2Pins: this.guessRound === 2 ? this.pinsForRound(2) : [],
      durationMs: this.guessDurationMs,
      endsAt: this.roundEndsAt || null,
    };
  }

  broadcastGuessTurn() {
    this.broadcast(JSON.stringify(this.guessTurnPayload()));
  }

  // Only the player whose turn it currently is may place a guess, and only
  // on a cell nobody else has already claimed this turn (a player may
  // re-confirm their OWN earlier cell — e.g. keeping the same guess 2 —
  // but never take someone else's).
  submitGuess(connection: Connection, cell: Cell) {
    if (this.phase !== "guessing") return;
    const playerId = this.playerFor(connection)?.id;
    if (!playerId || playerId !== this.guessOrder[this.guessTurnIndex]) return;
    if (!isValidCell(cell) || !this.placeGuess(playerId, cell)) return;

    this.guessTurnIndex += 1;
    this.startGuesserTurn();
  }

  /** Puts a pin down for this guess round, unless someone else holds the cell. */
  placeGuess(playerId: string, cell: Cell): boolean {
    const key = cellKey(cell);
    const owner = this.occupiedCells.get(key);
    if (owner && owner !== playerId) return false;

    this.occupiedCells.set(key, playerId);
    const map = this.guessRound === 1 ? this.guesses1 : this.guesses2;
    map.set(playerId, cell);
    return true;
  }

  async onAlarm() {
    if (this.phase === "turn") await this.forceResolveTurn();
    else if (this.phase === "clue2") await this.forceResolveClue2();
    else if (this.phase === "guessing") await this.forceSkipGuesser();
  }

  // The clue-giver ran out of time — use the card and clue they had on
  // screen, or else a random one of their own card options (or no clue) rather than softlocking the round.
  async forceResolveTurn() {
    if (!this.targetCell) {
      const picked = this.draftCard === null ? undefined : this.cardOptions[this.draftCard];
      this.targetCell = picked ?? this.cardOptions[Math.floor(Math.random() * this.cardOptions.length)] ?? randomCell();
    }
    if (!this.clue1) this.clue1 = sanitizeClue(this.draftClue, 1);
    await this.beginGuessing(1);
  }

  async forceResolveClue2() {
    if (!this.clue2) this.clue2 = sanitizeClue(this.draftClue, 2);
    await this.beginGuessing(2);
  }

  // Whoever's turn it was keeps the pin they'd placed but not locked in; with
  // none, they just get skipped — same safety net as every
  // other alarm in this game, just scoped to one player's turn instead of
  // the whole round.
  async forceSkipGuesser() {
    const guesserId = this.guessOrder[this.guessTurnIndex];
    // The no-limit absent-guesser alarm only skips someone still gone.
    if (!this.guessDurationMs) {
      const guesser = this.players.get(this.guessOrder[this.guessTurnIndex] ?? "");
      if (guesser?.connected) return;
    }
    if (guesserId && this.draftGuess) this.placeGuess(guesserId, this.draftGuess);
    this.guessTurnIndex += 1;
    await this.startGuesserTurn();
  }

  async resolveReveal() {
    // The last guess and a timeout can both land here; score the round once.
    if (this.phase !== "guessing") return;
    this.phase = "reveal";
    await this.ctx.storage.deleteAlarm();
    const target = this.targetCell;
    const clueGiverId = this.clueGiverId();

    const results: {
      id: string;
      name: string;
      col: number | null;
      row: number | null;
      distance: number | null;
      points: number;
      isClueGiver?: boolean;
    }[] = [];
    // The clue-giver earns 1 point per final guess landing within 1 cell
    // of their target, rewarding clues that steer everyone close.
    let clueGiverPoints = 0;
    for (const id of this.guessOrder) {
      const player = this.players.get(id);
      if (!player) continue;
      // Score the final guess; fall back to guess 1 if they never got a
      // second guess in (disconnected, skipped) rather than scoring 0 for
      // what might still have been a perfectly good first guess.
      const finalGuess = this.guesses2.get(id) ?? this.guesses1.get(id) ?? null;
      if (!finalGuess || !target) {
        results.push({ id, name: player.name, col: null, row: null, distance: null, points: 0 });
        continue;
      }
      const distance = chebyshevDistance(finalGuess, target);
      const points = pointsForDistance(distance);
      player.score += points;
      if (distance <= 1) clueGiverPoints += 1;
      results.push({ id, name: player.name, col: finalGuess.col, row: finalGuess.row, distance, points });
    }

    const clueGiver = this.players.get(clueGiverId ?? "");
    if (clueGiver) {
      clueGiver.score += clueGiverPoints;
      results.push({
        id: clueGiver.id,
        name: clueGiver.name,
        col: null,
        row: null,
        distance: null,
        points: clueGiverPoints,
        isClueGiver: true,
      });
    }

    this.phase = "reveal";
    for (const p of this.players.values()) p.ready = false;

    this.lastReveal = JSON.stringify({
      type: "reveal",
      round: this.turnIndex + 1,
      totalRounds: this.playerOrder.length,
      target,
      clue1: this.clue1,
      clue2: this.clue2,
      clueGiverName: this.players.get(clueGiverId ?? "")?.name ?? "?",
      round1Pins: this.pinsForRound(1),
      results,
    });
    this.broadcast(this.lastReveal);
    this.broadcastPlayers();
  }

  // A single "ready" message means different things depending on phase:
  // toggling the optional lobby signal, confirming "continue" after a
  // round's reveal, or confirming "play again" at the end — all one-way
  // (can't undo) outside the lobby, and symmetric (no host exemption)
  // outside it, mirroring Match the Color's round-reveal/rematch flow.
  handleReady(connection: Connection) {
    const player = this.playerFor(connection);
    if (!player) return;

    if (this.phase === "lobby") {
      if (player.isHost) return;
      player.ready = !player.ready;
      this.broadcastPlayers();
      return;
    }

    if (this.phase === "reveal" || this.phase === "final") {
      if (player.ready) return;
      player.ready = true;
      this.broadcastPlayers();
      this.checkAllReadyToContinue();
    }
  }

  // Only currently-connected players need to confirm "continue" — someone
  // who disconnected and never came back doesn't stall the rest of the
  // table forever.
  checkAllReadyToContinue() {
    const connectedPlayers = [...this.players.values()].filter((p) => p.connected);
    if (connectedPlayers.length === 0) return;
    const allReady = connectedPlayers.every((p) => p.ready);
    if (!allReady) return;

    if (this.phase === "reveal") {
      if (this.turnIndex + 1 < this.playerOrder.length) {
        this.turnIndex += 1;
        this.beginTurn();
      } else {
        this.finishGame();
      }
    } else if (this.phase === "final") {
      this.resetToLobby();
    }
  }

  finishGame() {
    this.phase = "final";
    for (const p of this.players.values()) p.ready = false;
    this.broadcast(JSON.stringify({ type: "final", standings: this.computeStandings() }));
    this.broadcastPlayers();
  }

  computeStandings() {
    return [...this.players.values()]
      .map((p) => ({ id: p.id, name: p.name, score: p.score }))
      .sort((a, b) => b.score - a.score);
  }

  resetToLobby() {
    this.phase = "lobby";
    this.playerOrder = [];
    this.turnIndex = 0;
    this.cardOptions = [];
    this.targetCell = null;
    this.clue1 = "";
    this.clue2 = "";
    this.guessOrder = [];
    this.guessTurnIndex = 0;
    this.guessRound = 1;
    this.guesses1 = new Map();
    this.guesses2 = new Map();
    this.occupiedCells = new Map();
    // Anyone who has been gone for minutes by the time the table resets doesn't
    // linger in the next lobby.
    this.dropAwayPlayers();
    for (const p of this.players.values()) {
      p.ready = false;
      p.score = 0;
    }
    this.broadcast(JSON.stringify({ type: "lobby" }));
    this.broadcastPlayers();
  }

  sendStateTo(connection: Connection) {
    const player = this.playerFor(connection);
    if (!player) return;

    if (this.phase === "turn") {
      this.sendTurnStateTo(connection, player.id);
    } else if (this.phase === "clue2") {
      connection.send(JSON.stringify(this.clue2Payload(player.id)));
    } else if (this.phase === "guessing") {
      connection.send(JSON.stringify(this.guessTurnPayload()));
    } else if (this.phase === "reveal" && this.lastReveal) {
      connection.send(this.lastReveal);
    } else if (this.phase === "final") {
      connection.send(JSON.stringify({ type: "final", standings: this.computeStandings() }));
    }
  }

  broadcastPlayers() {
    this.broadcast(
      JSON.stringify({
        type: "players",
        phase: this.phase,
        minPlayers: MIN_PLAYERS,
        maxPlayers: MAX_PLAYERS,
        settings: { guessDurationMs: this.guessDurationMs },
        clueGiverId: this.phase === "lobby" || this.phase === "final" ? null : this.clueGiverId(),
        players: [...this.players.values()].map((p) => ({
          id: p.id,
          name: p.name,
          isHost: p.isHost,
          connected: p.connected,
          ready: p.ready,
          score: p.score,
        })),
      })
    );
  }
}
