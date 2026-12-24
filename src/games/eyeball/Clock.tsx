import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { avatarColor } from "../../shared/Avatar";
import type { Answer, ClockSpec, Spec } from "./rules";
import { INK, Prompt, Stage, type PlayProps } from "./parts";
import type { Result } from "./types";

type Step = "idle" | "holding" | "done";

// A press shorter than this is a slip, not an answer, so it doesn't use up
// the player's one try.
const MIN_HOLD_MS = 500;

export function ClockPlay({ spec, locked, submit, setNote }: PlayProps<ClockSpec>) {
  const [step, setStep] = useState<Step>(locked ? "done" : "idle");
  const [slip, setSlip] = useState<string | null>(null);
  const pressedAt = useRef<number | null>(null);
  // Normal's help: the time held so far, until showMs. Null once it's hidden.
  const showMs = spec.showMs ?? 0;
  const [shown, setShown] = useState<number | null>(null);

  useEffect(() => {
    if (step !== "holding" || !showMs) return;
    const tick = () => {
      const held = performance.now() - (pressedAt.current ?? performance.now());
      setShown(held < showMs ? Math.max(0, held) : null);
      if (held >= showMs) window.clearInterval(timer);
    };
    const timer = window.setInterval(tick, 50);
    tick();
    return () => {
      window.clearInterval(timer);
      setShown(null);
    };
  }, [step, showMs]);

  useEffect(() => {
    if (step === "idle") setNote(slip ?? "Press and hold when you're ready");
    else if (step === "holding") setNote(`Let go at ${spec.seconds} seconds`);
    else setNote(null);
  }, [step, slip, spec.seconds, setNote]);

  function press(e: ReactPointerEvent<HTMLButtonElement>) {
    if (step !== "idle") return;
    // Keep the finger's press on this button even if it drifts off the edge.
    e.currentTarget.setPointerCapture(e.pointerId);
    pressedAt.current = e.timeStamp;
    setSlip(null);
    setStep("holding");
  }

  function release(e: ReactPointerEvent<HTMLButtonElement>) {
    if (step !== "holding" || pressedAt.current === null) return;
    const held = e.timeStamp - pressedAt.current;
    pressedAt.current = null;
    if (held < MIN_HOLD_MS) {
      setSlip("That was a tap. Hold it down, then let go when the time's up");
      setStep("idle");
      return;
    }
    setStep("done");
    submit(Math.round(held));
  }

  // The phone took the touch away (a call, a system gesture): not their fault, so try again.
  function cancel() {
    if (step !== "holding") return;
    pressedAt.current = null;
    setSlip("Your hold was interrupted. Try again");
    setStep("idle");
  }

  return (
    <>
      <Prompt
        kicker="Clock"
        title={step === "done" ? "Got it" : `Hold for ${spec.seconds} seconds`}
        sub={step === "done" ? "Waiting for everyone else…" : (showMs ? `The timer hides after ${showMs / 1000} seconds. Keep counting, then let go. One try.` : "No timer. Let go when you think the time is up. One try.")}
      />
      <Stage>
        <div className="eb-center eb-hold-area" onContextMenu={(e) => e.preventDefault()}>
          <button
            type="button"
            className={"eb-hold-btn" + (step === "holding" ? " is-holding" : "")}
            disabled={step === "done"}
            onPointerDown={press}
            onPointerUp={release}
            onPointerCancel={cancel}
          >
            {step === "holding" ? (shown === null ? "Holding…" : (shown / 1000).toFixed(1)) : step === "done" ? "Done" : "Hold"}
          </button>
        </div>
      </Stage>
    </>
  );
}

export function ClockReveal({ spec, results, indexOf }: { spec: ClockSpec; results: Result[]; indexOf: (id: string) => number }) {
  const target = spec.seconds * 1000;
  const rows = results.filter((r) => typeof r.answer === "number");
  const longest = Math.max(target, ...rows.map((r) => r.answer as number));
  const left = 110;
  const width = 820;
  const x = (ms: number) => left + (ms / (longest * 1.06)) * width;
  const rowH = 100;
  const top = 70;
  const height = top + Math.max(rows.length, 1) * rowH + 10;

  return (
    <>
      <Prompt kicker="Clock" title={`The target was ${spec.seconds} seconds`} />
      <Stage className="is-chart">
        <svg className="eb-svg" viewBox={`0 0 1000 ${height}`} role="img" aria-label="How long everyone held, against the target">
          <text x={x(target)} y="44" textAnchor="middle" className="eb-svg-label is-small">
            {spec.seconds}s
          </text>
          {rows.map((r, k) => {
            const y = top + rowH / 2 + k * rowH;
            const color = avatarColor(indexOf(r.id));
            return (
              <g key={r.id}>
                <rect x="20" y={y - 30} width="60" height="60" rx="18" fill={color} />
                <text x="50" y={y + 13} textAnchor="middle" className="eb-pin-label">
                  {r.name.charAt(0)}
                </text>
                <rect x={left} y={y - 18} width={Math.max(8, x(r.answer as number) - left)} height="36" rx="18" fill={color} />
              </g>
            );
          })}
          <line x1={x(target)} y1="58" x2={x(target)} y2={height - 6} stroke={INK} strokeWidth="5" strokeDasharray="10 10" />
          {rows.length === 0 && (
            <text x="500" y="120" textAnchor="middle" fill={INK} className="eb-svg-label is-small">
              Nobody held the button
            </text>
          )}
        </svg>
      </Stage>
    </>
  );
}

export function clockFormat(answer: Answer, _error: number, spec?: Spec) {
  const held = answer as number;
  const value = `${(held / 1000).toFixed(2)}s`;
  if (spec?.kind !== "clock") return { value, off: "" };
  const diff = held - spec.seconds * 1000;
  if (Math.abs(diff) < 5) return { value, off: "Spot on" };
  return { value, off: `${(Math.abs(diff) / 1000).toFixed(2)}s ${diff > 0 ? "long" : "short"}` };
}
