import { ChangeGame } from "../../shared/ChangeGame";
import { PlayTopbar, PlayView } from "../../shared/Play";
import { NextGameCard } from "../../shared/TournamentSettings";
import { countCaught } from "./rules";
import { VoteTally, type Table } from "./table";
import type { Results, RoomState } from "./types";
import { useFitText } from "./useFitText";

type Props = {
  room: string | null;
  state: RoomState;
  results: Results;
  table: Table;
  send: (message: object) => void;
};

export function ResultsView({ room, state, results, table, send }: Props) {
  const { outcome, imposterIds, word, hint } = results;
  const { history } = state;
  const crewWins = outcome === "caught";
  const several = imposterIds.length > 1;
  const { nameOf, amHost } = table;
  const showHint = state.settings.imposterHint;
  const wordRef = useFitText<HTMLElement>(24, 12);
  const hintRef = useFitText<HTMLElement>(24, 12);

  const last = history[history.length - 1];
  const lastOut = last?.outId ?? null;
  let detail = "";
  if (outcome === "guessed") detail = `${nameOf(lastOut)} was caught, but guessed the word.`;
  else if (crewWins && several) detail = `All ${imposterIds.length} imposters were caught.`;
  else if (crewWins) detail = `${nameOf(lastOut)} got ${last?.tally[0]?.votes ?? 0} of ${last?.tally.length ?? 0} votes`;
  else if (last) {
    detail = lastOut === null ? "The vote was a tie, so nobody was voted out." : `Most votes went to ${nameOf(lastOut)}, who was in on the word.`;
    if (several) detail += ` The crew caught ${countCaught(history)} of ${imposterIds.length}.`;
  }

  const connectedCount = state.players.filter((p) => p.connected).length;
  const { imposterCount, imposterHint, categories } = state.settings;
  const chosen = state.categories.filter((c) => categories.includes(c.id));
  const nextGame = [
    `${imposterCount} imposter${imposterCount === 1 ? "" : "s"}`,
    imposterHint ? "Hint on" : "No hint",
    chosen.length === state.categories.length ? "All categories" : chosen.length === 1 ? chosen[0].name : `${chosen.length} categories`,
  ];

  return (
    <PlayView
      cta={
        amHost ? (
          <>
            <ChangeGame gameId="imposter" players={state.players} className="play-btn play-change-btn" />
            <button
              className="play-btn"
              type="button"
              disabled={connectedCount < state.minPlayers || connectedCount > state.maxPlayers}
              onClick={() => send({ type: "play-again" })}
            >
              Play again
            </button>
          </>
        ) : (
          <p className="play-cta-note">
            <strong>Round over</strong>
            <span>Waiting for {table.host?.name ?? "the host"} to start the next round…</span>
          </p>
        )
      }
    >
      <PlayTopbar title="Imposter" subtitle="Results" room={room} />

      <section className={"play-card imp-verdict" + (crewWins ? " is-caught" : " is-escaped")}>
        <span className="imp-outcome">{crewWins ? "Caught" : outcome === "guessed" ? "Guessed it" : "Escaped"}</span>
        {/* The big reveal: each imposter's tile pops in and gets stamped.
            Keyed on who they are, so the animation plays once per result
            and not on every update. */}
        <div key={imposterIds.join(",")} className={"imp-suspects" + (several ? " is-many" : "")}>
          {imposterIds.map((id) => (
            <div key={id} className="imp-suspect">
              <div className="imp-suspect-tile">
                {table.avatar(id)}
                <span className="imp-stamp">IMPOSTER</span>
              </div>
              <span className="imp-suspect-name">{nameOf(id)}</span>
            </div>
          ))}
        </div>
        <h2 className="imp-outcome-title">
          {crewWins ? "The crew wins!" : several ? "The imposters win!" : "The imposter wins!"}
        </h2>
        <p className="imp-outcome-detail">{detail}</p>
      </section>

      <section className="play-card">
        <div className={"imp-facts" + (showHint ? "" : " is-single")}>
          <div className="imp-fact is-word">
            <small>The word</small>
            <b ref={wordRef}>{word}</b>
          </div>
          <div className="imp-fact is-hint" hidden={!showHint}>
            <small>Their hint</small>
            <b ref={hintRef}>{hint}</b>
          </div>
        </div>
      </section>

      {history.map((vote, i) => (
        <VoteTally key={i} table={table} title={history.length > 1 ? `Vote ${i + 1}` : "Votes"} vote={vote} imposterIds={imposterIds} />
      ))}

      {amHost && <NextGameCard chips={nextGame} onChange={() => send({ type: "reset" })} />}
    </PlayView>
  );
}
