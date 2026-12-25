import {
  type Connection,
  type ConnectionContext,
  type WSMessage,
} from "partyserver";
import { GameServer } from "../game-server";
import colors from "../../src/games/match-the-color/colors.json";
import {
  DEFAULT_MAX_ROUNDS,
  DEFAULT_ROUND_DURATION_MS,
  MAX_ROUND_DURATION_MS,
  MAX_ROUNDS_LIMIT,
  MIN_ROUND_DURATION_MS,
  MIN_ROUNDS,
  randomStartColors,
  scoreColor,
  type Hsb,
} from "../../src/games/match-the-color/rules";

// A game is a fixed-length tournament: whoever has the highest average
// score across all rounds wins. Mirrors Guess the Size's structure.

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, Math.round(value)));
}

type NamedColor = (typeof colors)[number];

type Player = {
  id: string;
  // The connection currently live for this player, or null while they're
  // disconnected. Never used as the player's identity — connections come
  // and go on reconnect, this.players is keyed by the stable id instead.
  connectionId: string | null;
  connected: boolean;
  name: string;
  isHost: boolean;
  color: Hsb;
  locked: boolean;
  ready: boolean;
  totalScore: number;
  roundScores: number[];
};

type Phase = "lobby" | "playing" | "reveal" | "final";

function pickTarget(): NamedColor {
  return colors[Math.floor(Math.random() * colors.length)];
}

export default class MatchTheColor extends GameServer<Player> {
  persistKeys = ["players", "phase", "target", "roundNumber", "roundEndsAt", "maxRounds", "roundDurationMs"];

  players = new Map<string, Player>();
  // Maps a live connection id to the stable player id that owns it, so a
  // reconnect (which always arrives as a brand new connection) can be
  // reattached to the same player record instead of creating a new one.
  connIndex = new Map<string, string>();
  phase: Phase = "lobby";
  target: NamedColor | null = null;
  roundNumber = 0;
  roundEndsAt = 0;
  maxRounds = DEFAULT_MAX_ROUNDS;
  roundDurationMs = DEFAULT_ROUND_DURATION_MS;

  onConnect(connection: Connection, ctx: ConnectionContext) {
    const url = new URL(ctx.request.url);
    // The client mints and persists this in sessionStorage per room, so a
    // page refresh reconnects as the SAME player instead of a new one. A
    // connection with no pid (an old cached tab, a non-browser client)
    // falls back to the connection id, same as the old unconditional
    // behavior.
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
        connected: true,
        name: requestedName || `Player ${this.players.size + 1}`,
        isHost,
        // Someone joining mid-round gets a start of their own too.
        color: randomStartColors(1, this.target ?? { h: 0, s: 0, b: 0 })[0],
        locked: false,
        ready: false,
        totalScore: 0,
        roundScores: [],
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

    // The seat is only given up if they stay away for several minutes
    // (see GameServer), so a phone blinking offline keeps its place.
    player.connectionId = null;
    player.connected = false;
    this.broadcastPlayers();
    this.checkAllLocked();
    this.checkAllReady();
  }

  onMessage(connection: Connection, message: WSMessage) {
    if (typeof message !== "string") return;
    let data: {
      type?: string;
      h?: number;
      s?: number;
      b?: number;
      maxRounds?: number;
      roundDurationMs?: number | null;
    };
    try {
      data = JSON.parse(message);
    } catch {
      return;
    }

    if (data.type === "start") {
      this.startGame(connection);
    } else if (data.type === "settings") {
      this.updateSettings(connection, data.maxRounds, data.roundDurationMs);
    } else if (
      data.type === "color" &&
      typeof data.h === "number" &&
      typeof data.s === "number" &&
      typeof data.b === "number"
    ) {
      this.updateColor(connection, { h: data.h, s: data.s, b: data.b });
    } else if (data.type === "lock") {
      this.lockIn(connection);
    } else if (data.type === "ready") {
      this.handleReady(connection);
    } else if (data.type === "back-to-lobby") {
      this.backToLobby(connection);
    }
  }

  // A disconnected host can't send anything, so excluding them lets a
  // different player claim host via ?host=1 if the original never returns —
  // while a matching reconnect (same pid) restores the original's own
  // isHost flag untouched, since it's never cleared on disconnect.
  hasHost(): boolean {
    return [...this.players.values()].some((p) => p.isHost && p.connected);
  }

  // Only the host can tune the format, and only before anything's started —
  // once the tournament is running, mid-game changes would desync scores
  // that are already averaged against the old round count.
  updateSettings(connection: Connection, maxRounds?: number, roundDurationMs?: number | null) {
    const player = this.playerFor(connection);
    if (!player?.isHost) return;
    if (this.phase !== "lobby") return;

    if (typeof maxRounds === "number") {
      this.maxRounds = clamp(maxRounds, MIN_ROUNDS, MAX_ROUNDS_LIMIT);
    }
    if (roundDurationMs === null) {
      this.roundDurationMs = null;
    } else if (typeof roundDurationMs === "number") {
      this.roundDurationMs = clamp(roundDurationMs, MIN_ROUND_DURATION_MS, MAX_ROUND_DURATION_MS);
    }
    this.broadcastPlayers();
  }

  // Starts a brand new tournament (round 1 of this.maxRounds). Only the host
  // can do this, and only from the lobby.
  startGame(connection: Connection) {
    const player = this.playerFor(connection);
    if (!player?.isHost) return;
    if (this.phase !== "lobby") return;

    for (const p of this.players.values()) {
      p.totalScore = 0;
      p.roundScores = [];
      p.ready = false;
    }
    this.roundNumber = 0;
    this.beginRound();
  }

  async beginRound() {
    this.roundNumber += 1;
    this.target = pickTarget();
    this.phase = "playing";
    this.roundEndsAt = this.roundDurationMs ? Date.now() + this.roundDurationMs : 0;
    const starts = randomStartColors(this.players.size, this.target);
    for (const [i, p] of [...this.players.values()].entries()) {
      p.color = starts[i];
      p.locked = false;
      p.ready = false;
    }

    // With no timer this just clears any stale alarm from a previous round's
    // settings, and the round only ends once everyone locks in; with one
    // set, the alarm — not the client — is what actually ends the round:
    // whatever color a player has when it fires becomes their score, even
    // if their tab is slow, backgrounded, or never sends another message.
    if (this.roundEndsAt) {
      await this.ctx.storage.setAlarm(this.roundEndsAt);
    } else {
      await this.ctx.storage.deleteAlarm();
    }

    this.broadcastRoundStart();
    this.broadcastPlayers();
  }

  broadcastRoundStart() {
    for (const connection of this.getConnections()) this.sendRoundStartTo(connection);
  }

  // Each player gets the round with their own color: their random start
  // when the round begins, or wherever they'd got to if they reconnect.
  sendRoundStartTo(connection: Connection) {
    if (!this.target) return;
    const player = this.playerFor(connection);
    connection.send(
      JSON.stringify({
        type: "round-start",
        roundNumber: this.roundNumber,
        maxRounds: this.maxRounds,
        target: this.target,
        durationMs: this.roundDurationMs,
        endsAt: this.roundEndsAt || null,
        start: player?.color ?? null,
        locked: player?.locked ?? false,
      })
    );
  }

  updateColor(connection: Connection, color: Hsb) {
    if (this.phase !== "playing") return;
    const player = this.playerFor(connection);
    if (!player || player.locked) return;
    player.color = color;
  }

  lockIn(connection: Connection) {
    if (this.phase !== "playing") return;
    const player = this.playerFor(connection);
    if (!player || player.locked) return;
    player.locked = true;
    this.broadcastPlayers();
    this.checkAllLocked();
  }

  // Locking in early is optional (the alarm is the real deadline), but if
  // everyone's already locked there's no reason to keep waiting on the
  // timer — and a disconnected player no longer blocks that check, so the
  // group isn't stuck waiting on someone who isn't there.
  checkAllLocked() {
    if (this.phase !== "playing") return;
    const connectedPlayers = [...this.players.values()].filter((p) => p.connected);
    if (connectedPlayers.length === 0) return;
    const allLocked = connectedPlayers.every((p) => p.locked);
    if (allLocked) this.reveal();
  }

  async onAlarm() {
    if (this.phase === "playing") await this.reveal();
  }

  async reveal() {
    if (!this.target) return;
    this.phase = "reveal";
    await this.ctx.storage.deleteAlarm();

    const target = this.target;
    const results = [...this.players.values()].map((p) => {
      const score = scoreColor(p.color, target);
      p.totalScore += score;
      p.roundScores.push(score);
      return { id: p.id, name: p.name, h: p.color.h, s: p.color.s, b: p.color.b, score };
    });
    results.sort((a, b) => b.score - a.score);

    // Everyone needs to ready up again before the next round (or the final
    // results, on the last round) can begin.
    for (const p of this.players.values()) p.ready = false;

    this.broadcast(
      JSON.stringify({
        type: "reveal",
        roundNumber: this.roundNumber,
        maxRounds: this.maxRounds,
        target,
        results,
      })
    );
    this.broadcastPlayers();
  }

  // A single "ready" message means different things depending on what
  // everyone's currently waiting on: readying up to start round 1 from the
  // lobby, readying up for the next round after a reveal, or voting for a
  // rematch once final results are in.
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
      this.checkAllReady();
    }
  }

  // Only currently-connected players need to be ready, so someone who left
  // permanently doesn't stall the group forever.
  checkAllReady() {
    const connectedPlayers = [...this.players.values()].filter((p) => p.connected);
    if (connectedPlayers.length === 0) return;
    const allReady = connectedPlayers.every((p) => p.ready);
    if (!allReady) return;

    if (this.phase === "reveal") {
      if (this.roundNumber >= this.maxRounds) this.finishGame();
      else this.beginRound();
    } else if (this.phase === "final") {
      // Anyone who has been gone for minutes by the time the group votes for a
      // rematch doesn't get carried into the new tournament.
      this.dropAwayPlayers();
      for (const p of this.players.values()) {
        p.totalScore = 0;
        p.roundScores = [];
        p.ready = false;
      }
      this.roundNumber = 0;
      this.beginRound();
    }
  }

  finishGame() {
    this.phase = "final";
    for (const p of this.players.values()) p.ready = false;
    this.broadcast(
      JSON.stringify({ type: "final", maxRounds: this.maxRounds, standings: this.computeStandings() })
    );
    this.broadcastPlayers();
  }

  // From the final results, the host can take everyone back to the lobby
  // (to change the rounds or time limit) instead of a straight rematch.
  // Seats and the host stay; scores and ready-ups start over.
  backToLobby(connection: Connection) {
    const player = this.playerFor(connection);
    if (!player?.isHost || this.phase !== "final") return;

    this.dropAwayPlayers();
    this.phase = "lobby";
    this.target = null;
    this.roundNumber = 0;
    this.roundEndsAt = 0;
    for (const p of this.players.values()) {
      p.locked = false;
      p.ready = false;
      p.totalScore = 0;
      p.roundScores = [];
    }
    this.broadcastPlayers();
  }

  computeStandings() {
    return [...this.players.values()]
      .map((p) => ({
        id: p.id,
        name: p.name,
        avgScore: Math.round((p.totalScore / this.maxRounds) * 10) / 10,
        roundScores: p.roundScores,
      }))
      .sort((a, b) => b.avgScore - a.avgScore);
  }

  sendStateTo(connection: Connection) {
    if (this.phase === "lobby" || !this.target) return;
    const target = this.target;

    if (this.phase === "playing") this.sendRoundStartTo(connection);

    if (this.phase === "reveal") {
      const results = [...this.players.values()]
        .map((p) => ({
          id: p.id,
          name: p.name,
          h: p.color.h,
          s: p.color.s,
          b: p.color.b,
          score: scoreColor(p.color, target),
        }))
        .sort((a, b) => b.score - a.score);
      connection.send(
        JSON.stringify({
          type: "reveal",
          roundNumber: this.roundNumber,
          maxRounds: this.maxRounds,
          target,
          results,
        })
      );
    }

    if (this.phase === "final") {
      connection.send(
        JSON.stringify({ type: "final", maxRounds: this.maxRounds, standings: this.computeStandings() })
      );
    }
  }

  broadcastPlayers() {
    this.broadcast(
      JSON.stringify({
        type: "players",
        phase: this.phase,
        settings: { maxRounds: this.maxRounds, roundDurationMs: this.roundDurationMs },
        players: [...this.players.values()].map((p) => ({
          id: p.id,
          name: p.name,
          isHost: p.isHost,
          connected: p.connected,
          locked: p.locked,
          ready: p.ready,
        })),
      })
    );
  }
}
