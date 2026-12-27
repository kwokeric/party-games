import { ConnectionStatus, CtaNote, PlayTopbar, PlayView, RoundTrack } from "../../shared/Play";
import { ResultRow } from "../../shared/Results";
import { AngleReveal, angleFormat } from "./Angle";
import { BalanceReveal, balanceFormat } from "./Balance";
import { ClockReveal, clockFormat } from "./Clock";
import { CountReveal, countFormat } from "./Count";
import { MeetReveal, meetFormat } from "./Meet";
import { PourReveal, pourFormat } from "./Pour";
import { KIND_TITLES, type Answer, type Spec } from "./rules";
import { SizeReveal, sizeFormat } from "./SameSize";
import { SliceReveal, sliceFormat } from "./Slice";
import { SplitReveal, splitFormat } from "./Split";
import { TempoReveal, tempoFormat } from "./Tempo";
import { TrackReveal, trackFormat } from "./Track";
import type { Player, Reveal } from "./types";

type Props = {
  room: string | null;
  connected: boolean;
  reveal: Reveal;
  players: Player[];
  myId: string | null;
  send: (message: object) => void;
};

const FORMATS: Record<Spec["kind"], (answer: Answer, error: number, spec: Spec) => { value: string; off: string }> = {
  count: countFormat,
  angle: angleFormat,
  track: trackFormat,
  tempo: tempoFormat,
  split: splitFormat,
  clock: clockFormat,
  slice: sliceFormat,
  pour: pourFormat,
  balance: balanceFormat,
  size: sizeFormat,
  meet: meetFormat,
};

export function RevealView({ room, connected, reveal, players, myId, send }: Props) {
  const { roundNumber, maxRounds, spec, results } = reveal;
  const me = players.find((p) => p.id === myId);
  const readyCount = players.filter((p) => p.ready).length;
  const indexOf = (id: string) => players.findIndex((p) => p.id === id);
  const shared = { results, indexOf, myId };

  return (
    <PlayView
      cta={
        <>
          <CtaNote strong={`${readyCount} of ${players.length} ready`} text={roundNumber < maxRounds ? `Next: round ${roundNumber + 1}` : "Final scores next"} />
          <button className="play-btn" type="button" disabled={me?.ready} onClick={() => send({ type: "ready" })}>
            {me?.ready ? "Waiting…" : "Ready"}
          </button>
        </>
      }
    >
      <PlayTopbar title="Eyeball" subtitle={`Round ${roundNumber} of ${maxRounds} · ${KIND_TITLES[spec.kind]} results`} room={room} />

      <section className="play-card eb-round">
        <div className="eb-reveal-top">
          <RoundTrack roundNumber={roundNumber} maxRounds={maxRounds} />
          <ConnectionStatus connected={connected} />
        </div>
        {spec.kind === "count" ? (
          <CountReveal spec={spec} />
        ) : spec.kind === "angle" ? (
          <AngleReveal spec={spec} {...shared} />
        ) : spec.kind === "track" ? (
          <TrackReveal spec={spec} {...shared} />
        ) : spec.kind === "tempo" ? (
          <TempoReveal spec={spec} {...shared} />
        ) : spec.kind === "clock" ? (
          <ClockReveal spec={spec} {...shared} />
        ) : spec.kind === "slice" ? (
          <SliceReveal spec={spec} {...shared} />
        ) : spec.kind === "pour" ? (
          <PourReveal spec={spec} {...shared} />
        ) : spec.kind === "balance" ? (
          <BalanceReveal spec={spec} {...shared} />
        ) : spec.kind === "size" ? (
          <SizeReveal spec={spec} {...shared} />
        ) : spec.kind === "meet" ? (
          <MeetReveal spec={spec} {...shared} />
        ) : (
          <SplitReveal spec={spec} {...shared} />
        )}
      </section>

      <section className="play-card">
        <div className="play-card-head">
          <h2>Results</h2>
          <span>Score</span>
        </div>
        <ol className="play-list">
          {results.map((r, i) => {
            const shown = r.answer !== null && r.error !== null ? FORMATS[spec.kind](r.answer, r.error, spec) : null;
            return (
              <ResultRow
                key={r.id}
                place={i + 1}
                name={r.name}
                avatarIndex={indexOf(r.id)}
                isYou={r.id === myId}
                extra={
                  <span className="eb-answer">
                    {shown ? (
                      <>
                        {shown.value && <b>{shown.value}</b>}
                        <span>{shown.off}</span>
                      </>
                    ) : (
                      <span>No answer</span>
                    )}
                  </span>
                }
                score={String(r.score)}
                ready={players.find((p) => p.id === r.id)?.ready ?? false}
              />
            );
          })}
        </ol>
      </section>
    </PlayView>
  );
}
