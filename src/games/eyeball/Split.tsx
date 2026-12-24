import { useEffect, useState } from "react";
import { avatarColor } from "../../shared/Avatar";
import { splitTarget, type Answer, type SplitSpec } from "./rules";
import { ACCENT, INK, Prompt, SOFT, Stage, dragHandlers, type PlayProps } from "./parts";
import type { Result } from "./types";

const at = (spec: SplitSpec, f: number): [number, number] => [
  (spec.start[0] + (spec.end[0] - spec.start[0]) * f) * 1000,
  (spec.start[1] + (spec.end[1] - spec.start[1]) * f) * 1000,
];

/** The line's direction (u) and, across it, the side with more room (n). */
function axes(spec: SplitSpec) {
  const dx = spec.end[0] - spec.start[0];
  const dy = spec.end[1] - spec.start[1];
  const len = Math.hypot(dx, dy);
  const u: [number, number] = [dx / len, dy / len];
  let n: [number, number] = [-u[1], u[0]];
  // Turn n toward the middle of the stage, so the arrow never runs off it.
  const mx = (spec.start[0] + spec.end[0]) / 2;
  const my = (spec.start[1] + spec.end[1]) / 2;
  if (n[0] * (0.5 - mx) + n[1] * (0.5 - my) < 0) n = [-n[0], -n[1]];
  return { u, n };
}

const clamp = (v: number) => Math.min(930, Math.max(70, v));

/** The line from a blue Start dot to an arrowhead at the end. */
function Line({ spec, faded }: { spec: SplitSpec; faded?: boolean }) {
  const { u, n } = axes(spec);
  const [x1, y1] = at(spec, 0);
  const [x2, y2] = at(spec, 1);
  const color = faded ? SOFT : INK;
  const head = [
    [x2 + u[0] * 30, y2 + u[1] * 30],
    [x2 - u[0] * 34 + n[0] * 32, y2 - u[1] * 34 + n[1] * 32],
    [x2 - u[0] * 34 - n[0] * 32, y2 - u[1] * 34 - n[1] * 32],
  ];
  return (
    <>
      <line x1={x1} y1={y1} x2={x2 - u[0] * 20} y2={y2 - u[1] * 20} stroke={color} strokeWidth="18" strokeLinecap="round" />
      <polygon points={head.map((p) => p.join(",")).join(" ")} fill={color} strokeLinejoin="round" />
      <circle cx={x1} cy={y1} r="28" fill={ACCENT} />
      {/* Start is labeled on the side away from the dragged arrow. */}
      <text x={clamp(x1 - n[0] * 80)} y={clamp(y1 - n[1] * 80) + 14} textAnchor="middle" className="eb-svg-label is-small is-accent">
        Start
      </text>
    </>
  );
}

/** The arrow the player drags: it points at the exact spot on the line. */
function Pointer({ spec, f }: { spec: SplitSpec; f: number }) {
  const { n } = axes(spec);
  const [x, y] = at(spec, f);
  const p = (along: number, across: number) => {
    const [ux, uy] = axes(spec).u;
    return `${x + n[0] * along + ux * across},${y + n[1] * along + uy * across}`;
  };
  return (
    <g>
      <line x1={x - n[0] * 26} y1={y - n[1] * 26} x2={x + n[0] * 26} y2={y + n[1] * 26} stroke={ACCENT} strokeWidth="8" strokeLinecap="round" />
      <polygon points={[p(16, 0), p(110, 54), p(110, -54)].join(" ")} fill={ACCENT} strokeLinejoin="round" />
      <line x1={x + n[0] * 105} y1={y + n[1] * 105} x2={x + n[0] * 240} y2={y + n[1] * 240} stroke={ACCENT} strokeWidth="30" strokeLinecap="round" />
    </g>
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
    ? "Measured from Start. Drag the arrow along the line."
    : `The part from Start is ${spec.ask.a}, the rest is ${spec.ask.b}. Drag the arrow along the line.`;

export function SplitPlay({ spec, locked, setDraft, setNote }: PlayProps<SplitSpec>) {
  const [mark, setMark] = useState<number | null>(null);

  useEffect(() => {
    setNote(mark === null ? "Touch the line to place the arrow" : null);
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

  return (
    <>
      <Prompt kicker="Split" title={askTitle(spec)} sub={askSub(spec) + (spec.guide ? " The gray mark is halfway." : "")} />
      <Stage>
        <svg className="eb-svg eb-drag" viewBox="0 0 1000 1000" role="img" aria-label="Drag along the line" {...drag}>
          <Line spec={spec} />
          {spec.guide && <Tick spec={spec} f={0.5} color={SOFT} len={42} width={12} />}
          {mark !== null && <Pointer spec={spec} f={mark} />}
        </svg>
      </Stage>
    </>
  );
}

export function SplitReveal({ spec, results, indexOf }: { spec: SplitSpec; results: Result[]; indexOf: (id: string) => number }) {
  const target = splitTarget(spec);
  // The label sits off to one side of the line, never on it.
  const [tx, ty] = at(spec, target);
  const { n } = axes(spec);
  const lx = tx + n[0] * 150;
  const ly = ty + n[1] * 150 + 18;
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
