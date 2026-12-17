import { useEffect, useState } from "react";
import { avatarColor } from "../../shared/Avatar";
import { splitTarget, type Answer, type SplitSpec } from "./rules";
import { ACCENT, INK, Prompt, SOFT, Stage, dragHandlers, type PlayProps } from "./parts";
import type { Result } from "./types";

const at = (spec: SplitSpec, f: number): [number, number] => [
  (spec.start[0] + (spec.end[0] - spec.start[0]) * f) * 1000,
  (spec.start[1] + (spec.end[1] - spec.start[1]) * f) * 1000,
];

function Line({ spec, faded }: { spec: SplitSpec; faded?: boolean }) {
  const [x1, y1] = at(spec, 0);
  const [x2, y2] = at(spec, 1);
  return (
    <>
      <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={faded ? SOFT : INK} strokeWidth="18" strokeLinecap="round" />
      <circle cx={x1} cy={y1} r="30" fill={ACCENT} />
      <circle cx={x2} cy={y2} r="20" fill="#ffffff" stroke={INK} strokeWidth="9" />
    </>
  );
}

/** A short mark across the line at f. */
function Tick({ spec, f, color, len, width }: { spec: SplitSpec; f: number; color: string; len: number; width: number }) {
  const [x, y] = at(spec, f);
  const dx = spec.end[0] - spec.start[0];
  const dy = spec.end[1] - spec.start[1];
  const n = Math.hypot(dx, dy);
  const [px, py] = [-dy / n, dx / n];
  return <line x1={x - px * len} y1={y - py * len} x2={x + px * len} y2={y + py * len} stroke={color} strokeWidth={width} strokeLinecap="round" />;
}

export const askTitle = (spec: SplitSpec) =>
  spec.ask.mode === "percent" ? `Mark ${spec.ask.percent}% of the way` : `Split it ${spec.ask.a} : ${spec.ask.b}`;

const askSub = (spec: SplitSpec) =>
  spec.ask.mode === "percent"
    ? "Measured from the blue end. Tap or drag along the line."
    : `The part by the blue end is ${spec.ask.a}, the rest is ${spec.ask.b}. Tap or drag along the line.`;

export function SplitPlay({ spec, locked, setDraft, setNote }: PlayProps<SplitSpec>) {
  const [mark, setMark] = useState<number | null>(null);

  useEffect(() => {
    setNote(mark === null ? "Tap the line where it splits" : null);
    setDraft(mark);
  }, [mark, setDraft, setNote]);

  // A press anywhere lands on the nearest point of the line.
  const drag = dragHandlers(([x, y]) => {
    const [x1, y1] = at(spec, 0);
    const [x2, y2] = at(spec, 1);
    const dx = x2 - x1;
    const dy = y2 - y1;
    const f = ((x - x1) * dx + (y - y1) * dy) / (dx * dx + dy * dy);
    setMark(Math.round(Math.min(1, Math.max(0, f)) * 1000) / 1000);
  }, locked);

  const ring = mark === null ? null : at(spec, mark);
  return (
    <>
      <Prompt kicker="Split" title={askTitle(spec)} sub={askSub(spec)} />
      <Stage>
        <svg className="eb-svg eb-drag" viewBox="0 0 1000 1000" role="img" aria-label="Drag along the line" {...drag}>
          <Line spec={spec} />
          {ring && <circle cx={ring[0]} cy={ring[1]} r="46" fill="#ffffff" stroke={ACCENT} strokeWidth="14" />}
        </svg>
      </Stage>
    </>
  );
}

export function SplitReveal({ spec, results, indexOf }: { spec: SplitSpec; results: Result[]; indexOf: (id: string) => number }) {
  const target = splitTarget(spec);
  // The label sits off to one side of the line, never on it.
  const [tx, ty] = at(spec, target);
  const dx = spec.end[0] - spec.start[0];
  const dy = spec.end[1] - spec.start[1];
  const n = Math.hypot(dx, dy);
  const side = -dy / n >= 0 ? 1 : -1;
  const lx = tx + side * (-dy / n) * 150;
  const ly = ty + side * (dx / n) * 150 + 18;
  const name = spec.ask.mode === "percent" ? `${spec.ask.percent}%` : `${spec.ask.a} : ${spec.ask.b}`;
  return (
    <>
      <Prompt kicker="Split" title={`${name} was here`} />
      <Stage className="is-short">
        <svg className="eb-svg" viewBox="0 0 1000 1000" role="img" aria-label={`Where ${name} was, and everyone's marks`}>
          <Line spec={spec} faded />
          {results.map((r) =>
            typeof r.answer === "number" ? <Tick key={r.id} spec={spec} f={r.answer} color={avatarColor(indexOf(r.id))} len={55} width={16} /> : null
          )}
          <Tick spec={spec} f={target} color={INK} len={85} width={20} />
          <text x={Math.min(880, Math.max(120, lx))} y={Math.min(960, Math.max(60, ly))} textAnchor="middle" className="eb-svg-label">
            {spec.ask.mode === "percent" ? `${spec.ask.percent}%` : `${Math.round(target * 100)}%`}
          </text>
        </svg>
      </Stage>
    </>
  );
}

export function splitFormat(answer: Answer, error: number) {
  return { value: `${Math.round((answer as number) * 100)}%`, off: `off by ${Math.round(error * 100)}%` };
}
