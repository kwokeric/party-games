import { type Connection, type ConnectionContext, type WSMessage } from "partyserver";
import { GameServer } from "../game-server";
import words from "../../src/games/clue-crew/words.json";
import {
  DEFAULT_TURN_DURATION_MS,
  MAX_PLAYERS,
  MAX_TURN_DURATION_MS,
  MIN_PLAYERS,
  MIN_TEAM_SIZE,
  MIN_TURN_DURATION_MS,
  TEAMS,
  TURN_DURATION_STEP_MS,
  shuffle,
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

type Phase = "lobby";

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
  persistKeys = ["players", "phase", "settings", "clueGiverPicks"];

  players = new Map<string, Player>();
  connIndex = new Map<string, string>();
  phase: Phase = "lobby";

  settings: Settings = {
    turnDurationMs: DEFAULT_TURN_DURATION_MS,
    wordList: WORD_LISTS[0].id,
  };

  // Who each team chose as clue-giver. Only a preference: clueGiverOf()
  // falls back to the earliest teammate when the pick has left the team.
  clueGiverPicks: Record<Team, string | null> = { blue: null, orange: null };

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
        team: this.smallerTeam(),
      });
    }
    this.connIndex.set(connection.id, pid);

    connection.send(JSON.stringify({ type: "you", id: pid }));
    this.broadcastPlayers();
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
    if (this.phase === "lobby") this.removeFromLobbyLater(pid);
    this.broadcastPlayers();
  }

  onMessage(connection: Connection, message: WSMessage) {
    if (typeof message !== "string") return;
    let data: { type?: string; team?: unknown; turnDurationMs?: unknown; wordList?: unknown };
    try {
      data = JSON.parse(message);
    } catch {
      return;
    }

    if (data.type === "join-team") {
      this.joinTeam(connection, data.team);
    } else if (data.type === "be-clue-giver") {
      this.beClueGiver(connection);
    } else if (data.type === "shuffle-teams") {
      this.shuffleTeams(connection);
    } else if (data.type === "settings") {
      this.updateSettings(connection, data);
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

  /** The team's clue-giver: their pick if still on the team, else the earliest member. */
  clueGiverOf(team: Team): string | null {
    const members = this.teamMembers(team);
    const pick = this.clueGiverPicks[team];
    if (pick && members.some((p) => p.id === pick)) return pick;
    return members[0]?.id ?? null;
  }

  joinTeam(connection: Connection, team: unknown) {
    const player = this.playerFor(connection);
    if (!player || this.phase !== "lobby") return;
    if (!TEAMS.includes(team as Team) || player.team === team) return;
    // Leaving drops their claim on the old team's clue-giver role, so
    // coming back later doesn't quietly take it from whoever has it now.
    if (this.clueGiverPicks[player.team] === player.id) this.clueGiverPicks[player.team] = null;
    player.team = team as Team;
    this.broadcastPlayers();
  }

  beClueGiver(connection: Connection) {
    const player = this.playerFor(connection);
    if (!player || this.phase !== "lobby") return;
    this.clueGiverPicks[player.team] = player.id;
    this.broadcastPlayers();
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
      p.team = i < half ? firstTeam : firstTeam === "blue" ? "orange" : "blue";
    });
    for (const team of TEAMS) {
      const members = this.teamMembers(team);
      this.clueGiverPicks[team] = members.length ? members[Math.floor(Math.random() * members.length)].id : null;
    }
    this.broadcastPlayers();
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
    this.broadcastPlayers();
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

  broadcastPlayers() {
    const message = JSON.stringify({
      type: "players",
      phase: this.phase,
      minPlayers: MIN_PLAYERS,
      maxPlayers: MAX_PLAYERS,
      settings: this.settings,
      wordLists: WORD_LIST_OPTIONS,
      clueGivers: { blue: this.clueGiverOf("blue"), orange: this.clueGiverOf("orange") },
      startProblem: this.startProblem(),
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
}
