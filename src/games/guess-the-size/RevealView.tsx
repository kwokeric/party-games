import { useLayoutEffect, useRef } from "react";
import { Avatar } from "../../shared/Avatar";
import { CtaNote, PlayTopbar, PlayView } from "../../shared/Play";
import { ResultRow } from "../../shared/Results";
import { useSvgText } from "../../shared/useSvgText";
import { applySize, BASELINE_OFFSET, formatMeters, ObjectVisual } from "./drawing";
import { ConnectionStatus } from "./GuessingView";
import type { Player, Reveal, Round } from "./types";

// A reveal marker's tick plus its avatar chip (see reveal.css).
const MARKER_HEIGHT = 34;
// The tallest/widest of the guesses and the true size is drawn this big.
const STAGE_PX = 220;

type Props = {
  room: string | null;
  connected: boolean;
  round: Round;
  reveal: Reveal;
  players: Player[];
  myId: string | null;
  send: (message: object) => void;
};

export function RevealView({ room, connected, round, reveal, players, myId, send }: Props) {
  const { objectB } = round;
  const { roundNumber, maxRounds, objectBTrueLength_m: trueLength, guesses } = reveal;
  const svg = useSvgText(objectB.svg);

  const mine = guesses.find((g) => g.id === myId);
  const myGuess = mine?.guess_m ?? reveal.sliderGuess;
  // Scaled to fit every guess (not just mine) and the true size, so no
  // marker falls off the stage.
  const sizes = guesses.map((g) => g.guess_m).filter((v): v is number => typeof v === "number");
  const pxPerMeter = STAGE_PX / Math.max(trueLength, myGuess, ...sizes);

  const stageRef = useRef<HTMLDivElement>(null);
  const guessImgRef = useRef<HTMLSpanElement>(null);
  const trueImgRef = useRef<HTMLSpanElement>(null);
  const trueLineRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    if (!svg) return;
    applySize(guessImgRef.current, objectB.axis, pxPerMeter, myGuess);
    applySize(trueImgRef.current, objectB.axis, pxPerMeter, trueLength);

    const stage = stageRef.current;
    const line = trueLineRef.current;
    const trueSvg = trueImgRef.current?.querySelector("svg");
    if (!stage || !line || !trueSvg) return;
    if (objectB.axis === "width") {
      // A dashed line across exactly the true shape's drawn width, measured
      // from the drawing itself so it lines up even when the SVG doesn't
      // start flush at its box's left edge.
      const stageRect = stage.getBoundingClientRect();
      const svgRect = trueSvg.getBoundingClientRect();
      line.style.left = `${svgRect.left - stageRect.left}px`;
      line.style.width = `${svgRect.width}px`;
      line.style.top = "38px";
    } else {
      // A full-width line means nothing for a height; a short tick at the
      // true height instead.
      const top = Math.max(8, stage.clientHeight - BASELINE_OFFSET - trueLength * pxPerMeter - 12);
      line.style.left = "26px";
      line.style.width = "40px";
      line.style.top = `${top}px`;
    }
  }, [svg, objectB.axis, pxPerMeter, myGuess, trueLength]);

  const indexOf = (id: string) => players.findIndex((p) => p.id === id);
  const me = players.find((p) => p.id === myId);
  const readyCount = players.filter((p) => p.ready).length;
  // Whichever silhouette is smaller sits in front, so it's never hidden.
  const guessInFront = myGuess <= trueLength;
  const opponents = guesses.filter((g) => g.id !== myId && typeof g.guess_m === "number");

  return (
    <PlayView
      cta={
        <>
          <CtaNote
            strong={`${readyCount} of ${players.length} ready`}
            text={roundNumber < maxRounds ? `Next: round ${roundNumber + 1}` : "Final results next"}
          />
          <button className="play-btn" type="button" disabled={me?.ready} onClick={() => send({ type: "ready" })}>
            {me?.ready ? "Waiting…" : "Ready"}
          </button>
        </>
      }
    >
      <PlayTopbar title="Guess the Size" subtitle={`Round ${roundNumber} of ${maxRounds} · Results`} room={room} />

      <section className="play-card gts-reveal-card">
        <div className="gts-reveal-top">
          <div className="round-track">
            {Array.from({ length: maxRounds }, (_, i) => (
              <span key={i} className={i < roundNumber ? "done" : undefined} />
            ))}
          </div>
          <ConnectionStatus connected={connected} />
        </div>
        <div ref={stageRef} className="stage reveal-stage">
          <div className="baseline" />
          <div ref={trueLineRef} className="true-line">
            <span className="reveal-true-pill">{formatMeters(trueLength)} true size</span>
          </div>
          <div className="obj obj-guess" style={{ zIndex: guessInFront ? 2 : 1 }}>
            <ObjectVisual svg={svg} spanRef={guessImgRef} />
          </div>
          <div className="obj obj-true" style={{ zIndex: guessInFront ? 1 : 2 }}>
            <ObjectVisual svg={svg} spanRef={trueImgRef} />
          </div>
          <div>
            {/* Everyone else's guesses, as small markers on the same scale. */}
            {opponents.map((g, i) => {
              const px = (g.guess_m ?? 0) * pxPerMeter;
              const style =
                objectB.axis === "width"
                  ? // Hung just below the ground line, pointing up at the guess,
                    // so the chips never cover the silhouettes.
                    { left: `${26 + px}px`, bottom: `${BASELINE_OFFSET - MARKER_HEIGHT}px` }
                  : { left: `${40 + i * 18}px`, bottom: `${BASELINE_OFFSET + px}px` };
              return (
                <div key={g.id} className="reveal-marker" style={style}>
                  <span className="reveal-marker-tick" />
                  <Avatar name={g.name} index={indexOf(g.id)} />
                </div>
              );
            })}
          </div>
        </div>
        <div className="gts-stats">
          <div className="gts-stat is-guess">
            <span>Your guess</span>
            <strong>{mine ? formatMeters(myGuess) : "-"}</strong>
          </div>
          <div className="gts-stat">
            <span>True size</span>
            <strong>{formatMeters(trueLength)}</strong>
          </div>
          <div className="gts-stat is-off">
            <span>Off by</span>
            <strong>{mine ? `${Math.round((Math.abs(myGuess - trueLength) / trueLength) * 100)}%` : "-"}</strong>
          </div>
        </div>
      </section>

      <section className="play-card">
        <div className="play-card-head">
          <h2>Results</h2>
          <span>Guess · Score</span>
        </div>
        <ol className="play-list">
          {guesses.map((g, i) => (
            <ResultRow
              key={g.id}
              place={i + 1}
              name={g.name}
              avatarIndex={indexOf(g.id)}
              isYou={g.id === myId}
              extra={<span className="reveal-result-guess">{typeof g.guess_m === "number" ? formatMeters(g.guess_m) : "-"}</span>}
              score={String(g.score)}
              ready={players.find((p) => p.id === g.id)?.ready ?? false}
            />
          ))}
        </ol>
      </section>
    </PlayView>
  );
}
