import { useEffect, useState } from "react";
import { avatarColor } from "../../shared/Avatar";
import { spread, type Obstacle } from "./layout";
import { splitTarget, type Answer, type Point, type SplitSpec } from "./rules";
import { at, axes, startSpot } from "./splitLayout";
import { ACCENT, BADGE_R, Badge, INK, Prompt, SOFT, Stage, dragHandlers, type PlayProps } from "./parts";
import type { Result } from "./types";

/** The line from a blue Start dot to an arrowhead at the end. */
function Line({ spec, faded, avoid }: { spec: SplitSpec; faded?: boolean; avoid?: Obstacle[] }) {
  const { u, n } = axes(spec);
  const [x1, y1] = at(spec, 0);
  const [x2, y2] = at(spec, 1);
  const [labelX, labelY] = startSpot(spec, avoid);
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
      <text x={labelX} y={labelY + 14} textAnchor="middle" className="eb-svg-label is-small is-accent">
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

// How far apart badges sit along the line, and their two rows' distances
// from it. Neighbors take turns between the rows, so a crowd still fits.
const BADGE_GAP = 42;
const BADGE_ROWS = [120, 200];

export function SplitReveal({ spec, results, indexOf }: { spec: SplitSpec; results: Result[]; indexOf: (id: string) => number }) {
  const { u, n, length } = axes(spec);
  const name = spec.ask.mode === "percent" ? `${spec.ask.percent}%` : `${spec.ask.a} : ${spec.ask.b}`;
  const answers = results
    .flatMap((r) => (typeof r.answer === "number" ? [{ id: r.id, name: r.name, f: r.answer }] : []))
    .sort((a, b) => a.f - b.f);
  const along = spread(answers.map((a) => a.f * length), BADGE_GAP, 0, length);
  const marks = answers.map((a, i) => {
    const mark = at(spec, a.f);
    const [x0, y0] = at(spec, 0);
    const across = BADGE_ROWS[i % BADGE_ROWS.length];
    const badge: Point = [x0 + u[0] * along[i] + n[0] * across, y0 + u[1] * along[i] + n[1] * across];
    return { ...a, mark, badge, color: avatarColor(indexOf(a.id)) };
  });
  const avoid: Obstacle[] = marks.flatMap(({ mark, badge }) => [
    { from: mark, to: badge, clearance: 10 },
    { from: badge, to: badge, clearance: BADGE_R + 6 },
  ]);
  return (
    <>
      <Prompt kicker="Split" title={`${name} was here`} sub="The black mark is the answer." />
      <Stage>
        <svg className="eb-svg" viewBox="0 0 1000 1000" role="img" aria-label={`Where ${name} was, and everyone's marks`}>
          <Line spec={spec} faded avoid={avoid} />
          {/* The answer goes underneath and is wider, so it never hides a close guess. */}
          <Tick spec={spec} f={splitTarget(spec)} color={INK} len={70} width={30} />
          {marks.map(({ id, mark, badge, color }) => (
            <g key={id} stroke={color} strokeWidth="10" strokeLinecap="round">
              <line x1={mark[0] - n[0] * 45} y1={mark[1] - n[1] * 45} x2={mark[0] + n[0] * 45} y2={mark[1] + n[1] * 45} />
              <line x1={mark[0] + n[0] * 45} y1={mark[1] + n[1] * 45} x2={badge[0]} y2={badge[1]} strokeWidth="6" />
            </g>
          ))}
          {marks.map(({ id, name: player, badge, color }) => (
            <Badge key={id} at={badge} color={color} name={player} />
          ))}
        </svg>
      </Stage>
    </>
  );
}

export function splitFormat(answer: Answer, error: number) {
  return { value: `${Math.round((answer as number) * 100)}%`, off: `off by ${Math.round(error * 100)}%` };
}
