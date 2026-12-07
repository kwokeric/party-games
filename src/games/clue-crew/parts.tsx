import { playerColor } from "../../shared/Avatar";
import { CountdownRing, PlayTopbar } from "../../shared/Play";
import type { GameConnection } from "../../shared/useGameConnection";
import type { SuggestionTag } from "./Board";
import { TEAM_NAMES } from "./LobbyView";
import { TEAMS, type Team } from "./rules";
import type { Clue, Game, Pick, Player } from "./types";

/** What every game screen needs to know about the table. */
export type Table = {
  room: string | null;
  myId: string | null;
  me: Player | undefined;
  players: Player[];
  clueGivers: Record<Team, string | null>;
  nameOf: (id: string | null) => string;
  send: (message: object) => void;
};

/** "Sam", "Jordan and Sam", "Jordan, Sam and Lee". */
export function listNames(names: string[]) {
  if (names.length <= 1) return names[0] ?? "";
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

/** A team's guessers: everyone on it but its clue-giver. */
export function guessersOf(table: Table, team: Team) {
  return table.players.filter((p) => p.team === team && p.id !== table.clueGivers[team]);
}

/** The guessers' suggestions as tags on their cards, in avatar colors matching the lobby. */
export function suggestionTags(table: Table, game: Game) {
  const tags: Record<number, SuggestionTag[]> = {};
  table.players.forEach((p, i) => {
    const index = game.suggestions[p.id];
    if (index === undefined) return;
    (tags[index] ??= []).push({ id: p.id, name: p.name, color: playerColor(i) });
  });
  return tags;
}

export function plural(count: number, one: string, many = `${one}s`) {
  return `${count} ${count === 1 ? one : many}`;
}

/** The top bar, with this step's countdown (if it has one) beside the room code. */
export function Topbar({ table, connection, game, subtitle }: { table: Table; connection: GameConnection; game: Game; subtitle: string }) {
  const timer =
    game.endsAt && game.durationMs ? (
      <CountdownRing key={game.endsAt} connection={connection} endsAt={game.endsAt} durationMs={game.durationMs} className="cc-timer" />
    ) : null;
  return <PlayTopbar title="Clue Crew" subtitle={subtitle} room={table.room} extra={timer} />;
}

/** Each team's words still to find; the team whose turn it is shows solid. */
export function Scores({ game }: { game: Game }) {
  return (
    <div className="cc-scores">
      {TEAMS.map((team) => (
        <div key={team} className={`cc-score is-${team}` + (team === game.currentTeam ? " is-current" : "")}>
          <span>{TEAM_NAMES[team]}</span>
          <b>{game.wordsLeft[team]} left</b>
        </div>
      ))}
    </div>
  );
}

/** The clue being guessed: "Eric's clue for Blue · SAILOR · 2 words". */
export function ClueBanner({ table, clue }: { table: Table; clue: Clue }) {
  const label = clue.by === table.myId ? "Your clue" : `${table.nameOf(clue.by)}'s clue for ${TEAM_NAMES[clue.team]}`;
  return (
    <section className={`cc-clue is-${clue.team}`} aria-label="The clue">
      <div className="cc-clue-text">
        <span>{label}</span>
        <b>{clue.word}</b>
      </div>
      <div className="cc-clue-count">
        <b>{clue.count}</b>
        <span>{clue.count === 1 ? "word" : "words"}</span>
      </div>
    </section>
  );
}

/** What the last guess turned up, e.g. "Sam found ANCHOR." */
export function PickNote({ table, game, pick }: { table: Table; game: Game; pick: Pick }) {
  const card = game.board[pick.index];
  const who = pick.by === table.myId ? "You" : table.nameOf(pick.by);
  const word = card?.word.toUpperCase() ?? "";
  let text: string;
  if (pick.outcome === "correct") text = `${who} found ${word}.`;
  else if (pick.outcome === "neutral") text = `${who} picked ${word}, a neutral word.`;
  else if (pick.outcome === "opponent") text = `${who} picked ${word}, one of ${TEAM_NAMES[pick.team === "blue" ? "orange" : "blue"]}'s.`;
  else text = `${who} picked ${word}, the trap.`;
  return (
    <p className={`cc-pick is-${card?.kind ?? "neutral"}`} role="status">
      <span className="cc-pick-swatch" aria-hidden="true" />
      <span>{text}</span>
    </p>
  );
}
