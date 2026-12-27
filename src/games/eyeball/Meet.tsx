import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { ACCENT, GetReady, INK, Prompt, Stage, useSteps, type PlayProps, type RevealProps } from "./parts";
import { GET_READY_MS, ZERO_SCORE_AT, type Answer } from "./rules";
import { Ruler } from "./Ruler";
import { MEET_GRACE_MS, meetDots, type MeetSpec } from "./shapes";

const STEPS = [GET_READY_MS];

function Dots({ spec, ms }: { spec: MeetSpec; ms: number }) {
  const [a, b] = meetDots(spec, ms);
  return (
    <>
      <circle cx={a[0]} cy={a[1]} r="30" fill={ACCENT} />
      <circle cx={b[0]} cy={b[1]} r="30" fill="#d9694d" />
    </>
  );
}

export function MeetPlay({ spec, locked, submit, setNote }: PlayProps<MeetSpec>) {
  const moving = useSteps(STEPS) > 0;
  const [elapsed, setElapsed] = useState(0);
  const [tapped, setTapped] = useState(locked);
  const startedAt = useRef<number | null>(null);

  function answer(ms: number) {
    if (tapped) return;
    setTapped(true);
    submit(Math.round(ms));
  }

  useEffect(() => {
    if (!moving || tapped) return;
    startedAt.current ??= performance.now();
    const start = startedAt.current;
    let frame = requestAnimationFrame(function tick() {
      const ms = performance.now() - start;
      if (ms > spec.meetMs + MEET_GRACE_MS) return answer(ms);
      setElapsed(ms);
      frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
    // The round never changes while it's on screen.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [moving, tapped]);

  useEffect(() => {
    setNote(moving ? "Tap when they'd touch" : "Watch the dots…");
  }, [moving, setNote]);

  function tap(e: ReactPointerEvent) {
    if (startedAt.current !== null) answer(Math.max(0, e.timeStamp - startedAt.current));
  }

  // Tapping doesn't freeze the dots in view, or show where they got to:
  // that's for the results.
  return (
    <>
      <Prompt
        kicker="Meet"
        title="Tap when they meet"
        sub={spec.from[0] === spec.from[1] ? "Two dots go behind the circle at the same speed. Tap when they'd touch." : "Two dots go behind the circle at different speeds. Tap when they'd touch."}
      />
      <Stage>
        <svg className="eb-svg eb-drag" viewBox="0 0 1000 1000" role="img" aria-label="Tap when the dots meet" onPointerDown={tap}>
          <Dots spec={spec} ms={Math.min(elapsed, spec.meetMs)} />
          <circle cx="500" cy="500" r={spec.hide} fill={INK} />
          <text x="500" y="532" textAnchor="middle" className="eb-svg-label is-on-dark">
            {tapped ? "Got it" : "?"}
          </text>
        </svg>
        {!moving && <GetReady ms={GET_READY_MS} />}
      </Stage>
    </>
  );
}

const ZERO_MS = ZERO_SCORE_AT.meet * 1000;

export function MeetReveal({ spec, results, indexOf, myId }: RevealProps<MeetSpec>) {
  const mine = results.find((r) => r.id === myId)?.answer;
  const [a, b] = meetDots(spec, 0);
  return (
    <>
      <Prompt
        kicker="Meet"
        title="Here's when they met"
        sub={typeof mine === "number" ? "The dots are where they were when you tapped." : "The black mark is when they met."}
      />
      <Stage>
        <svg className="eb-svg" viewBox="0 0 1000 1000" role="img" aria-label="When the dots met, and when everyone tapped">
          <g transform="translate(120 -28) scale(0.76)">
            <circle cx="500" cy="500" r={spec.hide} fill="#eeebe4" />
            <g stroke="#d8d4cb" strokeWidth="8">
              <line x1={a[0]} y1={a[1]} x2="500" y2="500" />
              <line x1={b[0]} y1={b[1]} x2="500" y2="500" />
            </g>
            <Dots spec={spec} ms={typeof mine === "number" ? Math.min(mine, spec.meetMs + 1000) : spec.meetMs} />
          </g>
          <Ruler results={results} indexOf={indexOf} xOf={(ms) => 500 + ((ms - spec.meetMs) / ZERO_MS) * 450} target={500} ends={["Early", "Late"]} />
        </svg>
      </Stage>
    </>
  );
}

export function meetFormat(answer: Answer, error: number, spec: { kind: string }) {
  if (error < 0.005) return { value: "", off: "Spot on" };
  return { value: "", off: `${error.toFixed(2)}s ${(answer as number) > (spec as MeetSpec).meetMs ? "late" : "early"}` };
}
