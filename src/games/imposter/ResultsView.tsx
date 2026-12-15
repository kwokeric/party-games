import { PlayTopbar, PlayView } from "../../shared/Play";
import { NextGameCard } from "../../shared/TournamentSettings";
import type { Table } from "./table";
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
  const { tally, votedOutId, caught, imposterIds, word, hint } = results;
  const { nameOf, amHost } = table;
  const showHint = state.settings.imposterHint;
  const voters = Math.max(1, state.roster.length);
  const votesFor = (id: string) => tally.find((t) => t.id === id)?.votes ?? 0;
  const wordRef = useFitText<HTMLElement>(24, 12);
  const hintRef = useFitText<HTMLElement>(24, 12);

  let detail: string;
  if (votedOutId === null) detail = "The vote was a tie, so nobody was voted out.";
  else if (caught) detail = `${nameOf(votedOutId)} got ${votesFor(votedOutId)} of ${voters} votes`;
  else detail = `Most votes went to ${nameOf(votedOutId)}, who was in on the word.`;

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
      className={amHost ? "has-tall-cta" : undefined}
      cta={
        amHost ? (
          <div className="play-cta-stack">
            <NextGameCard chips={nextGame} onChange={() => send({ type: "reset" })} />
            <div className="play-cta-row">
              <button
                className="play-btn"
                type="button"
                disabled={connectedCount < state.minPlayers || connectedCount > state.maxPlayers}
                onClick={() => send({ type: "play-again" })}
              >
                Play again
              </button>
            </div>
          </div>
        ) : (
          <p className="play-cta-note">
            <strong>Round over</strong>
            <span>Waiting for {table.host?.name ?? "the host"} to start the next round…</span>
          </p>
        )
      }
    >
      <PlayTopbar title="Imposter" subtitle="Results" room={room} />

      <section className={"play-card imp-verdict" + (caught ? " is-caught" : " is-escaped")}>
        <span className="imp-outcome">{caught ? "Caught" : "Escaped"}</span>
        {/* The big reveal: each imposter's tile pops in and gets stamped.
            Keyed on who they are, so the animation plays once per result
            and not on every update. */}
        <div key={imposterIds.join(",")} className={"imp-suspects" + (imposterIds.length > 1 ? " is-many" : "")}>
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
          {caught ? "The crew wins!" : imposterIds.length > 1 ? "The imposters win!" : "The imposter wins!"}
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

      <section className="play-card">
        <div className="play-card-head">
          <h2>Votes</h2>
        </div>
        <ul className="imp-tally">
          {/* Everyone who got a vote, plus any imposter who didn't, so a
              clean escape still shows the imposter sitting at zero. */}
          {tally
            .filter(({ id, votes }) => votes > 0 || imposterIds.includes(id))
            .map(({ id, votes }) => (
              <li key={id} className={imposterIds.includes(id) ? "is-imposter" : undefined}>
                {table.avatar(id)}
                <span className="imp-tally-name">{nameOf(id)}</span>
                <span className="imp-tally-bar">
                  <i style={{ width: `${(votes / voters) * 100}%` }} />
                </span>
                <b className="imp-tally-count">
                  {votes} vote{votes === 1 ? "" : "s"}
                </b>
              </li>
            ))}
        </ul>
      </section>

      {/* Only a caught imposter has anything left to play for. */}
      {caught && (
        <section className="play-card imp-last-chance">
          🎯 <b>Last chance: </b>
          {nameOf(votedOutId)} can still win by guessing the word out loud.
        </section>
      )}
    </PlayView>
  );
}
