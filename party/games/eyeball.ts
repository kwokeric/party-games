import {
  type Connection,
  type ConnectionContext,
  type WSMessage,
} from "partyserver";
import { GameServer } from "../game-server";
import {
  DEFAULT_SETTINGS,
  ROUND_MS,
  answerError,
  cleanAnswer,
  cleanSettings,
  makeOrder,
  makeRound,
  scoreFromError,
  type Answer,
  type Kind,
  type Settings,
  type Spec,
} from "../../src/games/eyeball/rules";

// Eyeball: quick minigames (Count, Angle, Track, Tempo, Split, Clock) in a
// random order. The host picks which ones, how many rounds and how hard. Every round
// scores players out of 100 for how close they got; best average wins.

type Player = {
  id: string;
  // The connection currently live for this player, or null while they're
  // disconnected. this.players is keyed by the stable id instead.
  connectionId: string | null;
  connected: boolean;
  name: string;
  isHost: boolean;
  answer: Answer | null;
  // What they have on screen but haven't locked in. Counts as their answer
  // if time runs out.
  draft?: Answer | null;
  ready: boolean;
  totalScore: number;
  roundScores: number[];
};

type Phase = "lobby" | "playing" | "reveal" | "final";

type Result = { id: string; name: string; answer: Answer | null; error: number | null; score: number };

export default class Eyeball extends GameServer<Player> {
  persistKeys = ["players", "phase", "settings", "order", "roundNumber", "spec", "roundEndsAt", "results"];

  players = new Map<string, Player>();
  // Maps a live connection id to the stable player id that owns it, so a
  // reconnect can be reattached to the same player.
  connIndex = new Map<string, string>();
  phase: Phase = "lobby";
  settings: Settings = { ...DEFAULT_SETTINGS, kinds: [...DEFAULT_SETTINGS.kinds] };
  order: Kind[] = [];
  roundNumber = 0;
  spec: Spec | null = null;
  roundEndsAt = 0;
  results: Result[] = [];

  get maxRounds() {
    return this.order.length || this.settings.rounds;
  }

  onConnect(connection: Connection, ctx: ConnectionContext) {
    const url = new URL(ctx.request.url);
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
        answer: null,
        ready: false,
        totalScore: 0,
        roundScores: [],
      });
    }
    this.connIndex.set(connection.id, pid);

    connection.send(JSON.stringify({ type: "you", id: pid }));
    this.broadcastPlayers();
    this.sendStateTo(connection);
  }

  playerFor(connection: Connection): Player | undefined {
    const pid = this.connIndex.get(connection.id);
    return pid ? this.players.get(pid) : undefined;
  }

  onClose(connection: Connection) {
    const pid = this.connIndex.get(connection.id);
    this.connIndex.delete(connection.id);
    if (!pid) return;
    const player = this.players.get(pid);
    // A reconnect can attach a new connection before the old one's close arrives.
    if (!player || player.connectionId !== connection.id) return;

    player.connectionId = null;
    player.connected = false;
    this.broadcastPlayers();
    this.checkAllAnswered();
    this.checkAllReady();
  }

  onMessage(connection: Connection, message: WSMessage) {
    if (typeof message !== "string") return;
    let data: { type?: string; value?: unknown; round?: unknown; settings?: unknown };
    try {
      data = JSON.parse(message);
    } catch {
      return;
    }

    // An answer that was stuck on a dropped connection until the next round.
    const stale = typeof data.round === "number" && data.round !== this.roundNumber;

    if (data.type === "start") this.startGame(connection);
    else if (data.type === "answer") {
      if (!stale) this.submitAnswer(connection, data.value);
    } else if (data.type === "draft") {
      if (!stale) this.saveDraft(connection, data.value);
    }
    else if (data.type === "ready") this.handleReady(connection);
    else if (data.type === "settings") this.updateSettings(connection, data.settings);
    else if (data.type === "back-to-lobby") this.backToLobby(connection);
  }

  hasHost(): boolean {
    return [...this.players.values()].some((p) => p.isHost && p.connected);
  }

  // Only the host, and only in the lobby: changing mid-game would muddle
  // averages already worked out against the old round count.
  updateSettings(connection: Connection, next: unknown) {
    const player = this.playerFor(connection);
    if (!player?.isHost || this.phase !== "lobby") return;
    this.settings = cleanSettings(next, this.settings);
    this.broadcastPlayers();
  }

  startGame(connection: Connection) {
    const player = this.playerFor(connection);
    if (!player?.isHost || this.phase !== "lobby") return;
    if (this.settings.kinds.length === 0) return;
    this.newGame();
  }

  // From the final screen, the host takes everyone back to the lobby to
  // change the settings, instead of a straight rematch.
  async backToLobby(connection: Connection) {
    const player = this.playerFor(connection);
    if (!player?.isHost || this.phase !== "final") return;
    this.dropAwayPlayers();
    this.phase = "lobby";
    this.order = [];
    this.roundNumber = 0;
    this.spec = null;
    this.roundEndsAt = 0;
    this.results = [];
    for (const p of this.players.values()) {
      p.answer = null;
      p.draft = null;
      p.ready = false;
      p.totalScore = 0;
      p.roundScores = [];
    }
    await this.ctx.storage.deleteAlarm();
    this.broadcastPlayers();
  }

  // A fresh game: scores cleared and the chosen minigames in a new order.
  newGame() {
    for (const p of this.players.values()) {
      p.totalScore = 0;
      p.roundScores = [];
      p.ready = false;
    }
    // A room saved before the host could pick has no settings.
    const settings = this.settings ?? DEFAULT_SETTINGS;
    this.order = makeOrder(settings.kinds.length ? settings.kinds : DEFAULT_SETTINGS.kinds, settings.rounds);
    this.roundNumber = 0;
    this.beginRound();
  }

  async beginRound() {
    this.roundNumber += 1;
    const kind = this.order[this.roundNumber - 1];
    // A room saved before there were difficulties has none.
    const difficulty = this.settings?.difficulty ?? DEFAULT_SETTINGS.difficulty;
    // Hardcore Track saves its wildest throw (two bounces) for the last round.
    this.spec = makeRound(kind, difficulty, Math.random, this.roundNumber === this.maxRounds);
    this.phase = "playing";
    this.results = [];
    this.roundEndsAt = Date.now() + ROUND_MS[kind];
    for (const p of this.players.values()) {
      p.answer = null;
      p.draft = null;
      p.ready = false;
    }

    // The alarm, not any one phone, ends the round: whoever hasn't
    // locked in by then is scored on their draft, or nothing without one.
    await this.ctx.storage.setAlarm(this.roundEndsAt);
    this.broadcastRoundStart();
    this.broadcastPlayers();
  }

  broadcastRoundStart() {
    for (const connection of this.getConnections()) this.sendRoundStartTo(connection);
  }

  sendRoundStartTo(connection: Connection) {
    if (!this.spec) return;
    const player = this.playerFor(connection);
    connection.send(
      JSON.stringify({
        type: "round-start",
        roundNumber: this.roundNumber,
        maxRounds: this.maxRounds,
        spec: this.spec,
        endsAt: this.roundEndsAt,
        durationMs: ROUND_MS[this.spec.kind],
        // A player who reloads after answering waits instead of playing again.
        answered: player?.answer != null,
      })
    );
  }

  submitAnswer(connection: Connection, value: unknown) {
    if (this.phase !== "playing" || !this.spec) return;
    const player = this.playerFor(connection);
    if (!player || player.answer != null) return;
    const answer = cleanAnswer(this.spec, value);
    if (answer === null) return;
    player.answer = answer;
    this.broadcastPlayers();
    this.checkAllAnswered();
  }

  // Silent: not locked in, so nobody is told. null takes a draft back.
  saveDraft(connection: Connection, value: unknown) {
    if (this.phase !== "playing" || !this.spec) return;
    const player = this.playerFor(connection);
    if (player && player.answer == null) player.draft = value === null ? null : cleanAnswer(this.spec, value);
  }

  // No need to wait out the clock once everyone still here has answered.
  checkAllAnswered() {
    if (this.phase !== "playing") return;
    const here = [...this.players.values()].filter((p) => p.connected);
    if (here.length === 0) return;
    if (here.every((p) => p.answer != null)) this.reveal();
  }

  async onAlarm() {
    if (this.phase === "playing") await this.reveal();
  }

  async reveal() {
    const spec = this.spec;
    if (!spec || this.phase !== "playing") return;

    // Out of time: whatever they had on screen is their answer.
    for (const p of this.players.values()) p.answer ??= p.draft ?? null;

    // Scores first, and only then the move to "reveal": if anything here
    // failed, the round would still be open and could end again, instead
    // of the room being stuck on a reveal nobody ever received.
    const results = [...this.players.values()]
      .map((p) => {
        // No answer in time scores 0. An answer that can't be scored (say,
        // from before an update changed the round) scores 0 too.
        let error: number | null = null;
        try {
          error = p.answer == null ? null : answerError(spec, p.answer);
        } catch {
          error = null;
        }
        const score = error === null || !Number.isFinite(error) ? 0 : scoreFromError(spec.kind, error);
        return { player: p, result: { id: p.id, name: p.name, answer: p.answer, error, score } };
      })
      .sort((a, b) => b.result.score - a.result.score);

    for (const { player: p, result } of results) {
      // Players saved by an older version of the game may be missing these.
      p.totalScore = (Number.isFinite(p.totalScore) ? p.totalScore : 0) + result.score;
      p.roundScores = [...(Array.isArray(p.roundScores) ? p.roundScores : []), result.score];
      p.ready = false;
    }
    this.results = results.map((r) => r.result);
    this.phase = "reveal";
    await this.ctx.storage.deleteAlarm();

    this.broadcastReveal();
    this.broadcastPlayers();
  }

  revealMessage() {
    return JSON.stringify({
      type: "reveal",
      roundNumber: this.roundNumber,
      maxRounds: this.maxRounds,
      spec: this.spec,
      results: this.results,
    });
  }

  broadcastReveal() {
    this.broadcast(this.revealMessage());
  }

  // "Ready" readies up in the lobby, moves on after a reveal, or votes
  // for a rematch from the final results.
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

  checkAllReady() {
    const here = [...this.players.values()].filter((p) => p.connected);
    if (here.length === 0 || !here.every((p) => p.ready)) return;

    if (this.phase === "reveal") {
      if (this.roundNumber >= this.maxRounds) this.finishGame();
      else this.beginRound();
    } else if (this.phase === "final") {
      // Players gone for minutes don't get carried into the rematch.
      this.dropAwayPlayers();
      this.newGame();
    }
  }

  finishGame() {
    this.phase = "final";
    for (const p of this.players.values()) p.ready = false;
    this.broadcast(this.finalMessage());
    this.broadcastPlayers();
  }

  finalMessage() {
    return JSON.stringify({ type: "final", order: this.order, settings: this.settings, standings: this.computeStandings() });
  }

  computeStandings() {
    return [...this.players.values()]
      .map((p) => ({
        id: p.id,
        name: p.name,
        avgScore: Math.round(((Number.isFinite(p.totalScore) ? p.totalScore : 0) / this.maxRounds) * 10) / 10,
        roundScores: p.roundScores,
      }))
      .sort((a, b) => b.avgScore - a.avgScore);
  }

  sendStateTo(connection: Connection) {
    if (this.phase === "playing") this.sendRoundStartTo(connection);
    else if (this.phase === "reveal" && this.spec) connection.send(this.revealMessage());
    else if (this.phase === "final") connection.send(this.finalMessage());
  }

  broadcastPlayers() {
    this.broadcast(
      JSON.stringify({
        type: "players",
        phase: this.phase,
        settings: this.settings,
        players: [...this.players.values()].map((p) => ({
          id: p.id,
          name: p.name,
          isHost: p.isHost,
          connected: p.connected,
          answered: p.answer != null,
          ready: p.ready,
        })),
      })
    );
  }
}
