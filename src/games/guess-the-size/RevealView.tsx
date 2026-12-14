import { useLayoutEffect, useRef } from "react";
import { Avatar } from "../../shared/Avatar";
import { ConnectionStatus, CtaNote, PlayTopbar, PlayView, RoundTrack } from "../../shared/Play";
import { ResultRow } from "../../shared/Results";
import { useSvgText } from "../../shared/useSvgText";
import { applySize, formatMeters, ObjectVisual } from "./drawing";
import { stackPins } from "./pins";
import type { Player, Reveal, Round } from "./types";

// The tallest/widest of the guesses and the true size is drawn this big.
const STAGE_PX = 220;
// On the reveal stage the drawings stand this far above its bottom edge
// (see .reveal-stage in reveal.css).
const REVEAL_BASELINE = 12;
// Where 0 m is, from the left: the drawings' left edge (.obj-guess and
// .obj-true in game.css), so on a width the axis lines up with them.
const AXIS_ORIGIN = 30;
// The guess axis under the stage (see .reveal-axis in reveal.css): the
// true-size label above the line, then each pin's stem and avatar below
// it, with pins that would overlap dropped a row.
const AXIS_LINE_Y = 30;
const PIN_GAP = 24;
const PIN_ROW = 26;
const PIN_STEM = 6;
const PIN_SIZE = 22;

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

    // On a height, a short dashed tick at the true height as well. (A
    // width's true size is marked on the axis below, in line with the
    // drawing's right edge.)
    const stage = stageRef.current;
    const line = trueLineRef.current;
    if (!stage || !line) return;
    const top = Math.max(8, stage.clientHeight - REVEAL_BASELINE - trueLength * pxPerMeter - 12);
    line.style.left = "26px";
    line.style.width = "40px";
    line.style.top = `${top}px`;
  }, [svg, objectB.axis, pxPerMeter, myGuess, trueLength]);

  // Everyone's guess, yours included, as a pin on one axis at the same
  // scale as the drawings, with the true size marked on it too: a correct
  // guess sits right under the true-size mark.
  const guessed = guesses.filter((g): g is typeof g & { guess_m: number } => typeof g.guess_m === "number");
  const { spots, rows } = stackPins(
    guessed.map((g) => AXIS_ORIGIN + g.guess_m * pxPerMeter),
    PIN_GAP
  );
  const trueX = AXIS_ORIGIN + trueLength * pxPerMeter;
  const axisHeight = AXIS_LINE_Y + 2 + PIN_STEM + (rows - 1) * PIN_ROW + PIN_SIZE + 4;

  const indexOf = (id: string) => players.findIndex((p) => p.id === id);
  const me = players.find((p) => p.id === myId);
  const readyCount = players.filter((p) => p.ready).length;
  // Whichever silhouette is smaller sits in front, so it's never hidden.
  const guessInFront = myGuess <= trueLength;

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
          <RoundTrack roundNumber={roundNumber} maxRounds={maxRounds} />
          <ConnectionStatus connected={connected} />
        </div>
        <div ref={stageRef} className="stage reveal-stage">
          <div className="baseline" />
          {objectB.axis === "height" && <div ref={trueLineRef} className="true-line" />}
          <div className="obj obj-guess" style={{ zIndex: guessInFront ? 2 : 1 }}>
            <ObjectVisual svg={svg} spanRef={guessImgRef} />
          </div>
          <div className="obj obj-true" style={{ zIndex: guessInFront ? 1 : 2 }}>
            <ObjectVisual svg={svg} spanRef={trueImgRef} />
          </div>
        </div>
        <div className="reveal-axis" style={{ height: `${axisHeight}px` }} aria-label="Everyone's guesses">
          <div className="reveal-axis-line" style={{ left: `${AXIS_ORIGIN}px`, width: `${STAGE_PX + 12}px`, top: `${AXIS_LINE_Y}px` }} />
          <span className="reveal-axis-zero" style={{ left: `${AXIS_ORIGIN}px`, top: `${AXIS_LINE_Y + 6}px` }}>
            0
          </span>
          <div className={"reveal-axis-true" + (trueX < 80 ? " is-start" : "")} style={{ left: `${trueX}px` }}>
            <span className="reveal-axis-true-pill">{formatMeters(trueLength)} true size</span>
            <span className="reveal-axis-true-tick" style={{ height: `${AXIS_LINE_Y + 2 - 20}px` }} />
          </div>
          {guessed.map((g, i) => (
            <div
              key={g.id}
              className={"reveal-pin" + (g.id === myId ? " is-you" : "")}
              // Rows nearer the line in front, so a lower row's longer stem
              // passes behind the avatars above it.
              style={{ left: `${spots[i].x}px`, top: `${AXIS_LINE_Y + 2}px`, zIndex: rows - spots[i].row + 1 }}
              title={`${g.name}: ${formatMeters(g.guess_m)}`}
            >
              <span className="reveal-pin-stem" style={{ height: `${PIN_STEM + spots[i].row * PIN_ROW}px` }} />
              <Avatar name={g.name} index={indexOf(g.id)} />
            </div>
          ))}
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
