import { useEffect, useState } from "react";
import { avatarColor } from "../../shared/Avatar";
import { GET_READY_MS, type AngleSpec, type Answer } from "./rules";
import { ACCENT, GetReady, INK, Prompt, SOFT, Stage, arcPath, dragHandlers, polar, useSteps, type PlayProps } from "./parts";
import type { Result } from "./types";

const C = 500;
const ARM = 400;

function Arm({ deg, len = ARM, color, width }: { deg: number; len?: number; color: string; width: number }) {
  const [x, y] = polar(C, C, deg, len);
  return <line x1={C} y1={C} x2={x} y2={y} stroke={color} strokeWidth={width} strokeLinecap="round" />;
}

export function AnglePlay({ spec, locked, setDraft, setNote }: PlayProps<AngleSpec>) {
  const step = useSteps([GET_READY_MS, spec.showMs]);
  // How far the arm is open, counterclockwise from the gray line. null
  // until the player first drags it, so nobody locks in by accident.
  const [open, setOpen] = useState<number | null>(null);

  useEffect(() => {
    setNote(step < 2 ? "Remember it…" : open === null ? "Drag the blue arm" : null);
    setDraft(step >= 2 ? open : null);
  }, [step, open, setDraft, setNote]);

  const drag = dragHandlers(([x, y]) => {
    const deg = (Math.atan2(C - y, x - C) * 180) / Math.PI;
    setOpen(Math.round((((deg - spec.answerBase) % 360) + 360) % 360));
  }, locked || step < 2);

  if (step < 2) {
    return (
      <>
        <Prompt kicker="Angle" title="Remember this angle" sub="It disappears in 2 seconds. Then you copy it from a new starting line." />
        <Stage>
          {step === 0 ? (
            <GetReady ms={GET_READY_MS} />
          ) : (
            <svg className="eb-svg" viewBox="0 0 1000 1000" role="img" aria-label="The angle to remember">
              <path d={arcPath(C, C, spec.shownBase, spec.target, 110)} fill="none" stroke={ACCENT} strokeWidth="10" />
              <Arm deg={spec.shownBase} color={INK} width={22} />
              <Arm deg={spec.shownBase + spec.target} color={INK} width={22} />
              <circle cx={C} cy={C} r="22" fill={INK} />
            </svg>
          )}
        </Stage>
      </>
    );
  }

  const shown = open ?? 0;
  const [hx, hy] = polar(C, C, spec.answerBase + shown, ARM - 20);
  return (
    <>
      <Prompt kicker="Angle" title="Copy the angle" sub="Drag the blue arm, opening it counterclockwise from the gray line." />
      <Stage>
        <svg className="eb-svg eb-drag" viewBox="0 0 1000 1000" role="img" aria-label="Drag to open the angle" {...drag}>
          <Arm deg={spec.answerBase} color={SOFT} width={22} />
          {open !== null && <path d={arcPath(C, C, spec.answerBase, shown, 110)} fill="none" stroke="#bcd3fa" strokeWidth="10" />}
          <Arm deg={spec.answerBase + shown} len={ARM - 20} color={ACCENT} width={22} />
          <circle cx={hx} cy={hy} r="52" fill="#ffffff" stroke={ACCENT} strokeWidth="14" />
          <CounterclockwiseHint base={spec.answerBase} />
          <circle cx={C} cy={C} r="22" fill={INK} />
        </svg>
      </Stage>
    </>
  );
}

// A small curved arrow by the gray line, showing which way to open.
function CounterclockwiseHint({ base }: { base: number }) {
  const [x0, y0] = polar(C, C, base + 8, 270);
  const [x1, y1] = polar(C, C, base + 28, 270);
  const [ax, ay] = polar(C, C, base + 34, 270);
  return (
    <g stroke={SOFT} strokeWidth="9" strokeLinecap="round" fill="none">
      <path d={`M ${x0} ${y0} A 270 270 0 0 0 ${x1} ${y1}`} />
      <circle cx={ax} cy={ay} r="10" fill={SOFT} stroke="none" />
    </g>
  );
}

export function AngleReveal({ spec, results, indexOf }: { spec: AngleSpec; results: Result[]; indexOf: (id: string) => number }) {
  const [px, py] = polar(C, C, spec.target, ARM + 60);
  // Kept inside the stage when the angle is nearly flat.
  const lx = Math.min(900, Math.max(100, px));
  const ly = Math.min(940, Math.max(60, py));
  return (
    <>
      <Prompt kicker="Angle" title={`It was ${spec.target}°`} />
      <Stage className="is-short">
        <svg className="eb-svg" viewBox="0 0 1000 1000" role="img" aria-label={`The angle was ${spec.target} degrees`}>
          <Arm deg={0} color={SOFT} width={18} />
          {results.map((r) =>
            typeof r.answer === "number" ? <Arm key={r.id} deg={r.answer} len={ARM - 40} color={avatarColor(indexOf(r.id))} width={12} /> : null
          )}
          <path d={arcPath(C, C, 0, spec.target, 90)} fill="none" stroke={INK} strokeWidth="8" />
          <Arm deg={spec.target} color={INK} width={22} />
          <circle cx={C} cy={C} r="22" fill={INK} />
          <text x={lx} y={ly + 16} textAnchor="middle" className="eb-svg-label">
            {spec.target}°
          </text>
        </svg>
      </Stage>
    </>
  );
}

export function angleFormat(answer: Answer, error: number) {
  return { value: `${answer}°`, off: `${Math.round(error)}° off` };
}
