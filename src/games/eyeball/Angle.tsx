import { useEffect, useState } from "react";
import { avatarColor } from "../../shared/Avatar";
import { spread } from "./layout";
import type { AngleSpec, Answer } from "./rules";
import { ACCENT, Badge, INK, Prompt, SOFT, Stage, arcPath, dragHandlers, polar, type PlayProps } from "./parts";
import type { Result } from "./types";

const C = 500;
const ARM = 400;

function Arm({ deg, len = ARM, color, width }: { deg: number; len?: number; color: string; width: number }) {
  const [x, y] = polar(C, C, deg, len);
  return <line x1={C} y1={C} x2={x} y2={y} stroke={color} strokeWidth={width} strokeLinecap="round" />;
}

export function AnglePlay({ spec, locked, setDraft, setNote }: PlayProps<AngleSpec>) {
  // How far the arm is open, counterclockwise from the gray line. null
  // until the player first drags it, so nobody locks in by accident.
  const [open, setOpen] = useState<number | null>(null);

  useEffect(() => {
    setNote(open === null ? "Drag to open the angle" : null);
    setDraft(open);
  }, [open, setDraft, setNote]);

  const drag = dragHandlers(([x, y]) => {
    const deg = (Math.atan2(C - y, x - C) * 180) / Math.PI;
    setOpen(Math.round(((deg % 360) + 360) % 360));
  }, locked);

  const shown = open ?? 0;
  const [hx, hy] = polar(C, C, shown, ARM - 20);
  return (
    <>
      <Prompt kicker="Angle" title={`Make ${spec.target}°`} sub="Drag anywhere to swing the blue arm counterclockwise from the gray line." />
      <Stage>
        <svg className="eb-svg eb-drag" viewBox="0 0 1000 1000" role="img" aria-label={`Drag to make ${spec.target} degrees`} {...drag}>
          {spec.guides && <QuarterTurns />}
          <Arm deg={0} color={SOFT} width={22} />
          {/* No arm until the first drag, so it doesn't hide the gray line. */}
          {open !== null && (
            <>
              <path d={arcPath(C, C, 0, shown, 110)} fill="none" stroke="#bcd3fa" strokeWidth="10" />
              <Arm deg={shown} len={ARM - 20} color={ACCENT} width={22} />
              <circle cx={hx} cy={hy} r="52" fill="#ffffff" stroke={ACCENT} strokeWidth="14" />
            </>
          )}
          <CounterclockwiseHint base={0} />
          <circle cx={C} cy={C} r="22" fill={INK} />
        </svg>
      </Stage>
    </>
  );
}

// Normal's help: where 90, 180 and 270 degrees are.
function QuarterTurns() {
  return (
    <g stroke="#dedad1" strokeWidth="8" strokeDasharray="4 22" strokeLinecap="round">
      {[90, 180, 270].map((deg) => {
        const [x, y] = polar(C, C, deg, ARM);
        return <line key={deg} x1={C} y1={C} x2={x} y2={y} />;
      })}
    </g>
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

// How far out badges sit, and how many degrees apart that keeps them.
const BADGE_AT = 425;
const BADGE_GAP = 10;

export function AngleReveal({ spec, results, indexOf }: { spec: AngleSpec; results: Result[]; indexOf: (id: string) => number }) {
  // Everyone's answer by how far it is from the target, -180 to 180.
  const answers = results
    .flatMap((r) => (typeof r.answer === "number" ? [{ id: r.id, name: r.name, off: ((r.answer - spec.target + 540) % 360) - 180 }] : []))
    .sort((a, b) => a.off - b.off);
  const badgeAt = spread(answers.map((a) => a.off), BADGE_GAP);
  const arms = answers.map((a, i) => ({
    ...a,
    tip: polar(C, C, spec.target + a.off, 330),
    badge: polar(C, C, spec.target + badgeAt[i], BADGE_AT),
    color: avatarColor(indexOf(a.id)),
  }));
  return (
    <>
      <Prompt kicker="Angle" title={`${spec.target}° was here`} sub="The black line is the answer." />
      <Stage>
        <svg className="eb-svg" viewBox="0 0 1000 1000" role="img" aria-label={`The angle was ${spec.target} degrees, and everyone's lines`}>
          <Arm deg={0} color={SOFT} width={18} />
          <path d={arcPath(C, C, 0, spec.target, 90)} fill="none" stroke={INK} strokeWidth="8" />
          {/* The answer goes underneath and is wider, so it never hides a close guess. */}
          <Arm deg={spec.target} len={350} color={INK} width={30} />
          {arms.map(({ id, tip, badge, color }) => (
            <g key={id} stroke={color} strokeLinecap="round">
              <line x1={C} y1={C} x2={tip[0]} y2={tip[1]} strokeWidth="10" />
              <line x1={tip[0]} y1={tip[1]} x2={badge[0]} y2={badge[1]} strokeWidth="6" />
            </g>
          ))}
          {arms.map(({ id, name, badge, color }) => (
            <Badge key={id} at={badge} color={color} name={name} />
          ))}
          <circle cx={C} cy={C} r="22" fill={INK} />
        </svg>
      </Stage>
    </>
  );
}

export function angleFormat(answer: Answer, error: number) {
  return { value: `${answer}°`, off: `${Math.round(error)}° off` };
}
