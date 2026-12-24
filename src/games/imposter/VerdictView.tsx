import { CtaNote, PlayTopbar, PlayView } from "../../shared/Play";
import { countCaught, countMistakes } from "./rules";
import { VoteTally, type Table } from "./table";
import type { RoomState } from "./types";

type Props = {
  room: string | null;
  state: RoomState;
  table: Table;
  send: (message: object) => void;
};

// What a vote decided, while the game may still go on. The word isn't shown
// here: a caught imposter gets to guess it out loud first.
export function VerdictView({ room, state, table, send }: Props) {
  const { history, imposterCount, runnerId } = state;
  const { nameOf } = table;
  const last = history[history.length - 1];
  if (!last) return null;

  const { outId, wasImposter } = last;
  const left = imposterCount - countCaught(history);
  const running = runnerId !== null && runnerId === table.myId;
  const hidden = `${left} imposter${left === 1 ? "" : "s"} still hidden.`;

  let title = "It's a tie!";
  if (outId) title = wasImposter ? `${nameOf(outId)} was an imposter!` : `${nameOf(outId)} was crew!`;
  if (wasImposter && imposterCount === 1) title = `${nameOf(outId)} was the imposter!`;

  let detail = "";
  if (!wasImposter) detail = `${outId ? "" : "Nobody is out, but it counts as a wrong vote. "}${hidden} One more wrong vote and the imposters win.`;
  else if (left > 0) detail = `${hidden} ${countMistakes(history) > 0 ? "One more wrong vote and the imposters win." : "The crew can afford one wrong vote."}`;
  else if (imposterCount > 1) detail = "That's all of them.";

  let cta = <CtaNote strong={wasImposter ? "One last guess" : "Next vote coming up"} text={`Waiting for ${nameOf(runnerId)} to continue…`} />;
  if (running && wasImposter) {
    cta = (
      <>
        <button className="play-btn is-secondary imp-guessed-btn" type="button" onClick={() => send({ type: "guessed" })}>
          Guessed it
        </button>
        <button className="play-btn" type="button" onClick={() => send({ type: "next" })}>
          Didn't get it
        </button>
      </>
    );
  } else if (running) {
    cta = (
      <button className="play-btn" type="button" onClick={() => send({ type: "next" })}>
        Next vote
      </button>
    );
  }

  return (
    <PlayView cta={cta}>
      <PlayTopbar title="Imposter" subtitle={imposterCount > 1 ? `Vote ${history.length} result` : "Vote result"} room={room} />

      <section className={"play-card imp-verdict" + (wasImposter ? " is-caught" : " is-escaped")}>
        <span className="imp-outcome">{wasImposter ? "Caught" : "Wrong vote"}</span>
        {outId && (
          <div className="imp-suspects is-verdict">
            <div className="imp-suspect">
              <div className="imp-suspect-tile">
                {table.avatar(outId)}
                <span className={"imp-stamp" + (wasImposter ? "" : " is-crew")}>{wasImposter ? "IMPOSTER" : "CREW"}</span>
              </div>
            </div>
          </div>
        )}
        <h2 className="imp-outcome-title">{title}</h2>
        {detail && <p className="imp-outcome-detail">{detail}</p>}
      </section>

      {wasImposter && (
        <section className="play-card imp-last-chance">
          🎯 <b>Last chance: </b>
          {outId === table.myId ? "You get" : `${nameOf(outId)} gets`} one guess at the word, out loud. If it's right, the imposter
          {imposterCount > 1 ? "s win" : " wins"}. Keep the word to yourself either way.
        </section>
      )}

      {/* Only names an imposter once they've been voted out. */}
      <VoteTally table={table} title="Votes" vote={last} imposterIds={wasImposter && outId ? [outId] : []} />
    </PlayView>
  );
}
