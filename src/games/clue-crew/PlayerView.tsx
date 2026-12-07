import { useState } from "react";
import { Avatar } from "../../shared/Avatar";
import { CtaNote, PlayView } from "../../shared/Play";
import type { GameConnection } from "../../shared/useGameConnection";
import { Board } from "./Board";
import { TEAM_NAMES } from "./LobbyView";
import { ClueBanner, PickNote, Scores, Topbar, guessersOf, plural, suggestionTags, type Table } from "./parts";
import { otherTeam, type Team } from "./rules";
import type { Game } from "./types";

type Props = {
  table: Table;
  connection: GameConnection;
  game: Game;
  /** This player's team. */
  team: Team;
};

// What everyone but the clue-givers sees. On their team's guessing step
// they can tap cards to suggest them (the whole table sees the
// suggestions) and lock one in; the rest of the time they watch.
export function PlayerView({ table, connection, game, team }: Props) {
  const guessing = game.phase === "guessing" && game.currentTeam === team;
  const mySuggestion = table.myId ? (game.suggestions[table.myId] ?? null) : null;
  // Set when this player sends a guess or ends the turn, so a quick second
  // tap can't send it twice before the server answers.
  const [sentAt, setSentAt] = useState<number | null>(null);
  const waitingOnServer = sentAt === game.guessesMade;

  function pick(index: number) {
    table.send({ type: "suggest", index });
  }

  function guess() {
    if (mySuggestion === null || waitingOnServer) return;
    table.send({ type: "guess", index: mySuggestion });
    setSentAt(game.guessesMade);
  }

  function endTurn() {
    if (game.guessesMade === 0 || waitingOnServer) return;
    table.send({ type: "end-turn" });
    setSentAt(game.guessesMade);
  }

  let cta;
  if (guessing) {
    const word = mySuggestion === null ? null : game.board[mySuggestion]?.word.toUpperCase();
    cta = (
      <>
        <button className="play-btn is-secondary cc-end-btn" type="button" disabled={game.guessesMade === 0 || waitingOnServer} onClick={endTurn}>
          End turn
        </button>
        <button className="play-btn cc-guess-btn" type="button" disabled={word === null || waitingOnServer} onClick={guess}>
          {word ? `Guess ${word}` : "Pick a card"}
        </button>
      </>
    );
  } else {
    cta = <WatchingNote table={table} game={game} team={team} />;
  }

  return (
    <PlayView className={`cc-view is-${team}`} cta={cta}>
      <Topbar table={table} connection={connection} game={game} subtitle={guessing ? `You're guessing for ${TEAM_NAMES[team]}` : `You're on ${TEAM_NAMES[team]}`} />
      <Scores game={game} />
      {game.phase === "guessing" && game.clue && <ClueBanner table={table} clue={game.clue} />}
      {guessing && (
        <p className="cc-turn-status">
          <b>{game.guessesMade} found</b> · {plural(game.guessesLeft, "guess", "guesses")} left
        </p>
      )}
      {game.lastPick && <PickNote table={table} game={game} pick={game.lastPick} />}
      <Board
        cards={game.board}
        recent={game.lastPick?.index ?? null}
        tags={game.phase === "guessing" ? suggestionTags(table, game) : {}}
        onPick={guessing ? pick : undefined}
        selected={guessing ? mySuggestion : null}
      />
      {guessing && <p className="cc-board-hint">Tap a card to suggest it. Tap it again to take it back. Anyone on your team can lock in a guess.</p>}
    </PlayView>
  );
}

/** The bar while this player can't act: who the game is waiting on. */
function WatchingNote({ table, game, team }: { table: Table; game: Game; team: Team }) {
  const current = game.currentTeam;
  const mine = current === team;
  const clueGiver = table.nameOf(table.clueGivers[current]);
  let strong: string;
  let text: string;
  if (game.phase === "clue") {
    strong = mine ? `${clueGiver} is thinking of a clue` : `${TEAM_NAMES[current]} is thinking of a clue`;
    text = mine ? "Get ready to guess." : `${clueGiver} gives their clue. You're up next.`;
  } else {
    strong = `${TEAM_NAMES[current]} is guessing…`;
    text = `${plural(game.guessesLeft, "guess", "guesses")} left. ${TEAM_NAMES[otherTeam(current)]} is up next.`;
  }
  // Whoever the table is waiting on: the clue-giver, or the guessers.
  const waitingOn = game.phase === "clue" ? table.players.filter((p) => p.id === table.clueGivers[current]) : guessersOf(table, current);
  return (
    <>
      <div className="play-stack cc-waiting-on" aria-hidden="true">
        {waitingOn.slice(0, 4).map((p) => (
          <Avatar key={p.id} name={p.name} index={table.players.indexOf(p)} />
        ))}
      </div>
      <CtaNote strong={strong} text={text} />
    </>
  );
}
