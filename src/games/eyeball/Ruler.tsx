import { avatarColor } from "../../shared/Avatar";
import { spread } from "./layout";
import { Badge, INK } from "./parts";
import type { Point } from "./rules";
import type { Result } from "./types";

// Everyone's answers along one line, with a black mark at the right one.
// It fills the bottom of the stage, from RULER_Y down.

export const RULER_Y = 790;
// How far apart badges sit, and their two rows. Neighbors take turns
// between the rows, so a crowd still fits.
const BADGE_GAP = 42;
const BADGE_ROWS = [872, 948];

type Props = {
  results: Result[];
  indexOf: (id: string) => number;
  /** Where an answer goes, 0 to 1000. */
  xOf: (answer: number) => number;
  target: number;
  /** What the two ends mean. */
  ends?: [string, string];
};

export function Ruler({ results, indexOf, xOf, target, ends }: Props) {
  const answers = results
    .flatMap((r) => (typeof r.answer === "number" ? [{ id: r.id, name: r.name, x: Math.min(950, Math.max(50, xOf(r.answer))) }] : []))
    .sort((a, b) => a.x - b.x);
  const badgeX = spread(answers.map((a) => a.x), BADGE_GAP, 50, 950);
  const marks = answers.map((a, i) => ({ ...a, badge: [badgeX[i], BADGE_ROWS[i % 2]] as Point, color: avatarColor(indexOf(a.id)) }));
  return (
    <>
      <line x1="50" y1={RULER_Y} x2="950" y2={RULER_Y} stroke="#e4e1da" strokeWidth="10" strokeLinecap="round" />
      {ends && (
        <g className="eb-svg-label is-end">
          <text x="50" y={RULER_Y - 28}>{ends[0]}</text>
          <text x="950" y={RULER_Y - 28} textAnchor="end">{ends[1]}</text>
        </g>
      )}
      {marks.map(({ id, x, badge, color }) => (
        <line key={id} x1={x} y1={RULER_Y} x2={badge[0]} y2={badge[1]} stroke={color} strokeWidth="7" strokeLinecap="round" />
      ))}
      <line x1={target} y1={RULER_Y - 36} x2={target} y2={RULER_Y + 32} stroke={INK} strokeWidth="16" strokeLinecap="round" />
      {marks.map(({ id, name, badge, color }) => (
        <Badge key={id} at={badge} color={color} name={name} />
      ))}
    </>
  );
}
