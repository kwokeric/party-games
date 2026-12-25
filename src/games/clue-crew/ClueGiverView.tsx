import { useEffect, useRef, useState } from "react";
import { CtaNote, PlayView } from "../../shared/Play";
import type { GameConnection } from "../../shared/useGameConnection";
import { Board, KeyLegend } from "./Board";
import { TEAM_NAMES } from "./LobbyView";
import { ClueBanner, PickNote, Scores, Topbar, guessersOf, listNames, plural, suggestionTags, type Table } from "./parts";
import { MAX_CLUE_COUNT, MIN_CLUE_COUNT, clueProblem, type Team } from "./rules";
import type { Game } from "./types";

type Props = {
  table: Table;
  connection: GameConnection;
  game: Game;
  /** The team this player gives clues for. */
  team: Team;
};

// What a clue-giver sees all game: the board with every card's secret
// kind. On their team's clue step they also get the clue form; the rest of
// the time they watch.
export function ClueGiverView({ table, connection, game, team }: Props) {
  const myTurn = game.currentTeam === team;
  // The score pills show whose turn it is.
  const subtitle = `You give ${TEAM_NAMES[team]}'s clues`;
  const giving = myTurn && game.phase === "clue";
  const form = useClueForm(table, game, team, giving);

  let cta;
  if (giving) {
    const guessers = guessersOf(table, team).map((p) => p.name);
    const waiting = guessers.length ? `${listNames(guessers)} ${guessers.length === 1 ? "is" : "are"} waiting` : "Your team is waiting";
    cta = (
      <>
        <CtaNote strong={waiting} text="Give one word and a number" />
        <button className="play-btn" type="button" disabled={!form.ready} onClick={form.submit}>
          {form.sent ? "Sending…" : "Give clue"}
        </button>
      </>
    );
  } else {
    cta = <WatchingNote table={table} game={game} team={team} />;
  }

  return (
    <PlayView className={`cc-view is-${team}`} cta={cta}>
      <Topbar table={table} connection={connection} game={game} subtitle={subtitle} />
      <Scores game={game} />
      {game.phase === "guessing" && game.clue && <ClueBanner table={table} clue={game.clue} />}
      {game.lastPick && <PickNote table={table} game={game} pick={game.lastPick} />}
      <Board cards={game.board} showKey recent={game.lastPick?.index ?? null} tags={suggestionTags(table, game)} />
      <KeyLegend />
      {giving && form.fields}
    </PlayView>
  );
}

/** The bar's note while it isn't this clue-giver's turn to give a clue. */
function WatchingNote({ table, game, team }: { table: Table; game: Game; team: Team }) {
  const current = TEAM_NAMES[game.currentTeam];
  if (game.phase === "clue") {
    return <CtaNote strong={`${current} is thinking of a clue`} text={`${table.nameOf(table.clueGivers[game.currentTeam])} gives their clue. You're up next.`} />;
  }
  const left = plural(game.guessesLeft, "guess", "guesses");
  if (game.currentTeam === team) {
    return <CtaNote strong="Your team is guessing" text={`${left} left. No hints, just watch!`} />;
  }
  return <CtaNote strong={`${current} is guessing`} text={`${left} left. You're up next.`} />;
}

/** The clue box and the number stepper, checked as they're typed. */
function useClueForm(table: Table, game: Game, team: Team, giving: boolean) {
  const [word, setWord] = useState("");
  const [count, setCount] = useState(1);
  const [sent, setSent] = useState(false);

  const found = new Set(game.board.flatMap((card, i) => (card.found ? [i] : [])));
  const problem = clueProblem(word, game.board, found);
  // No point pointing at more words than the team has left.
  const maxCount = Math.max(MIN_CLUE_COUNT, Math.min(MAX_CLUE_COUNT, game.wordsLeft[team]));
  const shownCount = Math.min(count, maxCount);
  const ready = !sent && problem === null;

  // The server gives whatever is typed here if time runs out first. Nothing
  // is sent until they type, so a reload doesn't wipe what it already has.
  const { send } = table;
  const typed = useRef(false);
  useEffect(() => {
    if (!giving || sent || (!word && !typed.current)) return;
    typed.current = true;
    send({ type: "draft-clue", word: word.trim(), count: shownCount });
  }, [giving, sent, word, shownCount, send]);

  function submit() {
    if (!ready) return;
    table.send({ type: "give-clue", word: word.trim(), count: shownCount });
    setSent(true);
  }

  const fields = (
    <section className="play-card cc-clue-form" aria-label="Your clue">
      <label className="cc-clue-word">
        <span className="play-label">Your clue · one word</span>
        <input
          className="cc-clue-input"
          type="text"
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          maxLength={30}
          placeholder="Type a word"
          value={word}
          disabled={sent}
          aria-invalid={word.trim() !== "" && problem !== null}
          onChange={(e) => setWord(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && submit()}
        />
      </label>
      <div className="cc-clue-number">
        <span className="play-label">For</span>
        <div className="cc-stepper">
          <button type="button" aria-label="Fewer words" disabled={sent || shownCount <= MIN_CLUE_COUNT} onClick={() => setCount(shownCount - 1)}>
            −
          </button>
          <b aria-live="polite">{shownCount}</b>
          <button type="button" aria-label="More words" disabled={sent || shownCount >= maxCount} onClick={() => setCount(shownCount + 1)}>
            +
          </button>
        </div>
      </div>
      <p className={"cc-clue-hint" + (word.trim() !== "" && problem ? " is-problem" : "")} role="status">
        {word.trim() !== "" && problem
          ? problem
          : `Your team gets ${plural(shownCount + 1, "guess", "guesses")}: the ${shownCount === 1 ? "word" : `${shownCount} words`} plus one.`}
      </p>
    </section>
  );

  return { fields, submit, ready, sent };
}
