import { type Connection, type ConnectionContext, type WSMessage } from "partyserver";
import { GameServer } from "../game-server";
import words from "../../src/games/clue-crew/words.json";
import {
  DEFAULT_TURN_DURATION_MS,
  MAX_CLUE_COUNT,
  MAX_PLAYERS,
  MAX_TURN_DURATION_MS,
  MIN_CLUE_COUNT,
  MIN_PLAYERS,
  MIN_TEAM_SIZE,
  MIN_TURN_DURATION_MS,
  TEAMS,
  TURN_DURATION_STEP_MS,
  clueProblem,
  dealBoard,
  guessOutcome,
  guessesAllowed,
  otherTeam,
  shuffle,
  winner,
  wordsLeft,
  type Card,
  type Team,
} from "../../src/games/clue-crew/rules";

// Two teams race to find their words on a shared 5x5 board from one-word
// clues (rules: src/games/clue-crew/rules.ts).
//
// The lobby: everyone is on a team (newcomers join the smaller one and can
// switch), and every team with players has exactly one clue-giver. Any
// teammate can take the role over; if the clue-giver leaves the team, it
// passes to whoever on the team joined earliest. The host sets the turn
// timer and word list, and can shuffle the teams.
//
// The game: teams take turns. Each turn the team's clue-giver gives a clue
// ("clue" phase), then the rest of the team guesses ("guessing"): any of
// them can suggest cards (everyone sees the suggestions) and any of them can
// confirm a guess. A team gets the clue's number plus one guesses; a
// neutral card or the other team's card ends the turn, and the trap ends
// the game. Clue-givers are fixed when the game starts.
//
// Secrecy: which team a card belongs to is only sent to the two
// clue-givers while the game is on; everyone else learns a card's kind
// when it's found, and the whole board once the game is over.

type Phase = "lobby" | "clue" | "guessing" | "over";

// With no time limit, a step whose players have all gone (the clue-giver,
// or every guesser on the team) is skipped after this long, so a dead
// phone can't stall the game forever.
const ABSENT_GRACE_MS = 60_000;

type WordList = { id: string; name: string; words: string[] };
const WORD_LISTS = words.lists as WordList[];
// What the lobby's word list picker needs: names only, never the words.
const WORD_LIST_OPTIONS = WORD_LISTS.map(({ id, name }) => ({ id, name }));

type Settings = {
  /** Per step of a turn (the clue, then guessing); null means no limit. */
  turnDurationMs: number | null;
  wordList: string;
};

type Player = {
  id: string;
  // The connection currently live for this player, or null while they're
  // disconnected. this.players is keyed by the stable id from the client,
  // so a reconnect finds the same seat.
  connectionId: string | null;
  connected: boolean;
  name: string;
  isHost: boolean;
  team: Team;
};

type Clue = { team: Team; word: string; count: number; by: string };

type Pick = {
  index: number;
  by: string;
  team: Team;
  outcome: "correct" | "neutral" | "opponent" | "trap";
};

function validDuration(value: unknown): value is number | null {
  if (value === null) return true;
  return (
    typeof value === "number" &&
    value >= MIN_TURN_DURATION_MS &&
    value <= MAX_TURN_DURATION_MS &&
    (value - MIN_TURN_DURATION_MS) % TURN_DURATION_STEP_MS === 0
  );
}

export default class ClueCrew extends GameServer<Player> {
  persistKeys = [
    "players",
    "phase",
    "settings",
    "clueGiverPicks",
    "gameClueGivers",
    "board",
    "found",
    "firstTeam",
    "currentTeam",
    "clue",
    "clueHistory",
    "clueDraft",
    "guessesLeft",
    "guessesMade",
    "suggestions",
    "lastPick",
    "trapPickedBy",
    "winningTeam",
    "roundEndsAt",
  ];

  players = new Map<string, Player>();
  connIndex = new Map<string, string>();
  phase: Phase = "lobby";

  settings: Settings = {
    turnDurationMs: DEFAULT_TURN_DURATION_MS,
    wordList: WORD_LISTS[0].id,
  };

  // Each team's clue-giver in the lobby (kept settled by settleClueGivers).
  clueGiverPicks: Record<Team, string | null> = { blue: null, orange: null };

  // The game in progress (or just finished).
  gameClueGivers: Record<Team, string | null> = { blue: null, orange: null };
  board: Card[] = [];
  found = new Set<number>();
  firstTeam: Team = "blue";
  currentTeam: Team = "blue";
  clue: Clue | null = null;
  clueHistory: Clue[] = [];
  // What the clue-giver has typed but not sent. Given if time runs out.
  clueDraft: { word: unknown; count: unknown } | null = null;
  guessesLeft = 0;
  guessesMade = 0;
  // Each guesser's suggested card this turn, by player id.
  suggestions = new Map<string, number>();
  lastPick: Pick | null = null;
  trapPickedBy: Team | null = null;
  winningTeam: Team | null = null;
  // The current step's deadline, or 0 with no time limit.
  roundEndsAt = 0;

  onConnect(connection: Connection, ctx: ConnectionContext) {
    const url = new URL(ctx.request.url);
    const pid = url.searchParams.get("pid") || connection.id;
    const requestedName = url.searchParams.get("name")?.trim().slice(0, 20);

    const existing = this.players.get(pid);
    if (existing) {
      existing.connectionId = connection.id;
      existing.connected = true;
    } else {
      // Someone joining mid-game goes on the smaller team as a guesser.
      const isHost = url.searchParams.get("host") === "1" && !this.hasHost();
      this.players.set(pid, {
        id: pid,
        connectionId: connection.id,
        connected: true,
        name: requestedName || `Player ${this.players.size + 1}`,
        isHost,
        team: this.smallerTeam(),
      });
    }
    this.connIndex.set(connection.id, pid);

    connection.send(JSON.stringify({ type: "you", id: pid }));
    this.broadcastState();
    return this.armAbsentAlarm();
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
    // A reconnect can attach a new connection before the old one's close
    // arrives; only the seat's current connection counts.
    if (!player || player.connectionId !== connection.id) return;

    player.connectionId = null;
    player.connected = false;
    this.broadcastState();
    return this.armAbsentAlarm();
  }

  onMessage(connection: Connection, message: WSMessage) {
    if (typeof message !== "string") return;
    let data: {
      type?: string;
      team?: unknown;
      turnDurationMs?: unknown;
      wordList?: unknown;
      word?: unknown;
      count?: unknown;
      index?: unknown;
    };
    try {
      data = JSON.parse(message);
    } catch {
      return;
    }

    switch (data.type) {
      case "join-team":
        return this.joinTeam(connection, data.team);
      case "be-clue-giver":
        return this.beClueGiver(connection);
      case "shuffle-teams":
        return this.shuffleTeams(connection);
      case "settings":
        return this.updateSettings(connection, data);
      case "start":
        return this.start(connection);
      case "give-clue":
        return this.giveClue(connection, data.word, data.count);
      case "draft-clue":
        return this.saveClueDraft(connection, data.word, data.count);
      case "suggest":
        return this.suggest(connection, data.index);
      case "guess":
        return this.guess(connection, data.index);
      case "end-turn":
        return this.endTurnByGuesser(connection);
      case "back-to-lobby":
        return this.backToLobby(connection);
      case "play-again":
        return this.playAgain(connection);
    }
  }

  // A disconnected host can't act, so a different player may claim host
  // via ?host=1 if the original never returns; the original's own flag is
  // never cleared, so they get it back on reconnect.
  hasHost(): boolean {
    return [...this.players.values()].some((p) => p.isHost && p.connected);
  }

  teamMembers(team: Team): Player[] {
    return [...this.players.values()].filter((p) => p.team === team);
  }

  // Ties go to blue.
  smallerTeam(): Team {
    return this.teamMembers("orange").length < this.teamMembers("blue").length ? "orange" : "blue";
  }

  /**
   * The team's clue-giver. During a game, whoever it was at the start.
   * In the lobby, the team's pick if still on the team, else the earliest
   * member.
   */
  clueGiverOf(team: Team): string | null {
    if (this.phase !== "lobby") return this.gameClueGivers[team];
    this.settleClueGivers();
    return this.clueGiverPicks[team];
  }

  // Each team keeps its clue-giver while they're on it, so someone joining
  // never takes the role. When the clue-giver leaves (or the team had none),
  // it goes to the teammate who joined the room earliest.
  settleClueGivers() {
    for (const team of TEAMS) {
      const members = this.teamMembers(team);
      if (!members.some((p) => p.id === this.clueGiverPicks[team])) {
        this.clueGiverPicks[team] = members[0]?.id ?? null;
      }
    }
  }

  isClueGiver(player: Player) {
    return this.phase !== "lobby" && this.gameClueGivers[player.team] === player.id;
  }

  /** A player on the team whose turn it is, who isn't its clue-giver. */
  isActiveGuesser(player: Player | undefined): player is Player {
    return Boolean(player && player.team === this.currentTeam && !this.isClueGiver(player));
  }

  // ---- Lobby ----------------------------------------------------------

  joinTeam(connection: Connection, team: unknown) {
    const player = this.playerFor(connection);
    if (!player || this.phase !== "lobby") return;
    if (!TEAMS.includes(team as Team) || player.team === team) return;
    // Leaving drops their claim on the old team's clue-giver role, so
    // coming back later doesn't quietly take it from whoever has it now.
    if (this.clueGiverPicks[player.team] === player.id) this.clueGiverPicks[player.team] = null;
    player.team = team as Team;
    this.broadcastState();
  }

  beClueGiver(connection: Connection) {
    const player = this.playerFor(connection);
    if (!player || this.phase !== "lobby") return;
    this.clueGiverPicks[player.team] = player.id;
    this.broadcastState();
  }

  // Splits everyone into two teams as even as possible (the odd player out
  // lands on a random side) and picks a random clue-giver for each.
  shuffleTeams(connection: Connection) {
    const host = this.playerFor(connection);
    if (!host?.isHost || this.phase !== "lobby") return;
    const order = shuffle([...this.players.values()]);
    const firstTeam: Team = Math.random() < 0.5 ? "blue" : "orange";
    const half = Math.ceil(order.length / 2);
    order.forEach((p, i) => {
      p.team = i < half ? firstTeam : otherTeam(firstTeam);
    });
    for (const team of TEAMS) {
      const members = this.teamMembers(team);
      this.clueGiverPicks[team] = members.length ? members[Math.floor(Math.random() * members.length)].id : null;
    }
    this.broadcastState();
  }

  // Host only, lobby only; each field is checked on its own, so a bad
  // value never clobbers the rest.
  updateSettings(connection: Connection, next: { turnDurationMs?: unknown; wordList?: unknown }) {
    const host = this.playerFor(connection);
    if (!host?.isHost || this.phase !== "lobby") return;
    if ("turnDurationMs" in next && validDuration(next.turnDurationMs)) {
      this.settings.turnDurationMs = next.turnDurationMs;
    }
    if (typeof next.wordList === "string" && WORD_LISTS.some((l) => l.id === next.wordList)) {
      this.settings.wordList = next.wordList;
    }
    this.broadcastState();
  }

  /**
   * Why the host can't start yet, or null when the teams are ready. Only
   * connected players count, since the game would start without the rest.
   */
  startProblem(): string | null {
    const live = [...this.players.values()].filter((p) => p.connected);
    if (live.length < MIN_PLAYERS) return `Need at least ${MIN_PLAYERS} players`;
    if (live.length > MAX_PLAYERS) return `At most ${MAX_PLAYERS} players`;
    for (const team of TEAMS) {
      const count = live.filter((p) => p.team === team).length;
      if (count < MIN_TEAM_SIZE) return `${team === "blue" ? "Blue" : "Orange"} needs ${MIN_TEAM_SIZE} players`;
    }
    return null;
  }


  // ---- The game ---------------------------------------------------------

  async start(connection: Connection) {
    const host = this.playerFor(connection);
    if (!host?.isHost || this.phase !== "lobby" || this.startProblem()) return;
    this.dropAwayPlayers();

    const list = WORD_LISTS.find((l) => l.id === this.settings.wordList) ?? WORD_LISTS[0];
    this.firstTeam = Math.random() < 0.5 ? "blue" : "orange";
    this.board = dealBoard(list.words, this.firstTeam);
    this.found = new Set();
    this.gameClueGivers = { blue: this.clueGiverOf("blue"), orange: this.clueGiverOf("orange") };
    this.clueHistory = [];
    this.lastPick = null;
    this.trapPickedBy = null;
    this.winningTeam = null;
    await this.beginClue(this.firstTeam);
  }

  // The start of a team's turn: their clue-giver's clue step.
  async beginClue(team: Team) {
    this.phase = "clue";
    this.currentTeam = team;
    this.clue = null;
    this.clueDraft = null;
    this.guessesLeft = 0;
    this.guessesMade = 0;
    this.suggestions = new Map();
    await this.startStepTimer();
    this.broadcastState();
  }

  async giveClue(connection: Connection, word: unknown, count: unknown) {
    const player = this.playerFor(connection);
    if (!player || this.phase !== "clue") return;
    if (this.gameClueGivers[this.currentTeam] !== player.id) return;
    await this.acceptClue(player.id, word, count);
  }

  saveClueDraft(connection: Connection, word: unknown, count: unknown) {
    const player = this.playerFor(connection);
    if (!player || this.phase !== "clue" || this.gameClueGivers[this.currentTeam] !== player.id) return;
    this.clueDraft = typeof word === "string" && word.length <= 60 ? { word, count } : null;
  }

  /** Moves on to guessing if the clue is allowed; returns whether it was. */
  async acceptClue(by: string, word: unknown, count: unknown): Promise<boolean> {
    if (typeof word !== "string" || clueProblem(word, this.board, this.found)) return false;
    if (typeof count !== "number" || !Number.isInteger(count) || count < MIN_CLUE_COUNT || count > MAX_CLUE_COUNT) return false;

    this.clue = { team: this.currentTeam, word: word.trim().toUpperCase(), count, by };
    this.clueHistory.push(this.clue);
    this.phase = "guessing";
    this.guessesLeft = guessesAllowed(count);
    this.guessesMade = 0;
    this.suggestions = new Map();
    await this.startStepTimer();
    this.broadcastState();
    return true;
  }

  // A guesser points at a card for their team to see; null (or the same
  // card again) takes it back.
  suggest(connection: Connection, index: unknown) {
    const player = this.playerFor(connection);
    if (this.phase !== "guessing" || !this.isActiveGuesser(player)) return;
    if (index === null || index === this.suggestions.get(player.id)) {
      this.suggestions.delete(player.id);
    } else if (this.isFaceDown(index)) {
      this.suggestions.set(player.id, index);
    } else {
      return;
    }
    this.broadcastState();
  }

  isFaceDown(index: unknown): index is number {
    return typeof index === "number" && Number.isInteger(index) && index >= 0 && index < this.board.length && !this.found.has(index);
  }

  async guess(connection: Connection, index: unknown) {
    const player = this.playerFor(connection);
    if (this.phase !== "guessing" || !this.isActiveGuesser(player) || !this.isFaceDown(index)) return;

    const team = this.currentTeam;
    const outcome = guessOutcome(this.board[index].kind, team);
    this.found.add(index);
    this.lastPick = { index, by: player.id, team, outcome };
    this.guessesMade += 1;
    this.guessesLeft -= 1;
    // Nobody can suggest a card that's face up now.
    for (const [id, suggested] of this.suggestions) {
      if (suggested === index) this.suggestions.delete(id);
    }

    if (outcome === "trap") this.trapPickedBy = team;
    const won = winner(this.board, this.found, this.trapPickedBy);
    if (won) return this.finish(won);
    if (outcome !== "correct" || this.guessesLeft <= 0) return this.beginClue(otherTeam(team));
    this.broadcastState();
  }

  // A team has to make at least one guess before passing.
  async endTurnByGuesser(connection: Connection) {
    const player = this.playerFor(connection);
    if (this.phase !== "guessing" || !this.isActiveGuesser(player) || this.guessesMade === 0) return;
    await this.beginClue(otherTeam(this.currentTeam));
  }

  async finish(team: Team) {
    this.phase = "over";
    this.winningTeam = team;
    this.suggestions = new Map();
    this.roundEndsAt = 0;
    await this.ctx.storage.deleteAlarm();
    this.broadcastState();
  }

  // The host can end a game early, or go back after one; teams stay as
  // they are (anyone who never came back leaves).
  // A rematch straight from the game-over screen: same teams, clue-givers
  // and settings, fresh board. If the teams no longer work (someone left),
  // everyone goes to the lobby instead, where the host can see why.
  async playAgain(connection: Connection) {
    const host = this.playerFor(connection);
    if (!host?.isHost || this.phase !== "over") return;
    this.dropAwayPlayers();
    this.clueGiverPicks = { ...this.gameClueGivers };
    this.phase = "lobby";
    if (this.startProblem()) {
      this.phase = "over";
      return this.backToLobby(connection);
    }
    await this.start(connection);
  }

  async backToLobby(connection: Connection) {
    const host = this.playerFor(connection);
    if (!host?.isHost || this.phase === "lobby") return;
    // The game's clue-givers stay picked for the next game.
    this.clueGiverPicks = { ...this.gameClueGivers };
    this.phase = "lobby";
    this.dropAwayPlayers();
    this.board = [];
    this.found = new Set();
    this.clue = null;
    this.clueHistory = [];
    this.suggestions = new Map();
    this.lastPick = null;
    this.trapPickedBy = null;
    this.winningTeam = null;
    this.roundEndsAt = 0;
    await this.ctx.storage.deleteAlarm();
    this.broadcastState();
  }

  // ---- Timers -------------------------------------------------------------

  // Each step (clue, then guessing) gets the full time limit, if there is one.
  async startStepTimer() {
    if (this.settings.turnDurationMs) {
      this.roundEndsAt = Date.now() + this.settings.turnDurationMs;
      await this.ctx.storage.setAlarm(this.roundEndsAt);
    } else {
      this.roundEndsAt = 0;
      await this.armAbsentAlarm();
    }
  }

  /** Whether everyone who could act on the current step is disconnected. */
  stepIsAbandoned() {
    if (this.phase === "clue") {
      return !this.players.get(this.gameClueGivers[this.currentTeam] ?? "")?.connected;
    }
    if (this.phase === "guessing") {
      return !this.teamMembers(this.currentTeam).some((p) => p.connected && !this.isClueGiver(p));
    }
    return false;
  }

  // With no time limit, a hidden alarm skips a step nobody is left to play
  // (see ABSENT_GRACE_MS). Re-checked whenever someone connects or leaves.
  async armAbsentAlarm() {
    if (this.roundEndsAt || (this.phase !== "clue" && this.phase !== "guessing")) return;
    if (this.stepIsAbandoned()) {
      await this.ctx.storage.setAlarm(Date.now() + ABSENT_GRACE_MS);
    } else {
      await this.ctx.storage.deleteAlarm();
    }
  }

  // Time ran out (or, with no limit, the step was abandoned): the clue
  // step gives whatever clue was typed, or passes the turn if there's none
  // that's allowed, and guessing ends the turn. A suggested card is never
  // guessed for the team: it's only a suggestion, and could be the trap.
  async onAlarm() {
    if (this.phase !== "clue" && this.phase !== "guessing") return;
    if (!this.roundEndsAt && !this.stepIsAbandoned()) return;
    const giver = this.gameClueGivers[this.currentTeam];
    if (this.phase === "clue" && this.roundEndsAt && giver && this.clueDraft) {
      if (await this.acceptClue(giver, this.clueDraft.word, this.clueDraft.count)) return;
    }
    await this.beginClue(otherTeam(this.currentTeam));
  }

  // ---- What everyone sees -------------------------------------------------

  broadcastState() {
    this.broadcastPlayers();
    if (this.phase !== "lobby") {
      for (const conn of this.getConnections()) this.sendGameTo(conn);
    }
  }

  broadcastPlayers() {
    const message = JSON.stringify({
      type: "players",
      phase: this.phase,
      minPlayers: MIN_PLAYERS,
      maxPlayers: MAX_PLAYERS,
      settings: this.settings,
      wordLists: WORD_LIST_OPTIONS,
      clueGivers: { blue: this.clueGiverOf("blue"), orange: this.clueGiverOf("orange") },
      startProblem: this.phase === "lobby" ? this.startProblem() : null,
      players: [...this.players.values()].map((p) => ({
        id: p.id,
        name: p.name,
        isHost: p.isHost,
        connected: p.connected,
        team: p.team,
      })),
    });
    this.broadcast(message);
  }

  // Card kinds go only to the clue-givers until the game is over; everyone
  // else gets a kind once that card is found.
  sendGameTo(connection: Connection) {
    const pid = this.connIndex.get(connection.id);
    const viewer = pid ? this.players.get(pid) : undefined;
    const seesKey = this.phase === "over" || Boolean(viewer && this.isClueGiver(viewer));
    connection.send(
      JSON.stringify({
        type: "game",
        phase: this.phase,
        firstTeam: this.firstTeam,
        currentTeam: this.currentTeam,
        board: this.board.map((card, i) => ({
          word: card.word,
          found: this.found.has(i),
          kind: seesKey || this.found.has(i) ? card.kind : null,
        })),
        wordsLeft: { blue: wordsLeft(this.board, this.found, "blue"), orange: wordsLeft(this.board, this.found, "orange") },
        clue: this.clue,
        clueHistory: this.clueHistory,
        guessesLeft: this.guessesLeft,
        guessesMade: this.guessesMade,
        suggestions: Object.fromEntries(this.suggestions),
        lastPick: this.lastPick,
        winner: this.winningTeam,
        endedByTrap: this.trapPickedBy !== null,
        endsAt: this.roundEndsAt || null,
        durationMs: this.settings.turnDurationMs,
      })
    );
  }
}
