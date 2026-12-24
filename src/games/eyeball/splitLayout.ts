// The geometry of a Split round's line, in SVG units on a 1000 × 1000 stage.

import { placeLabel, type Obstacle } from "./layout";
import type { Point, SplitSpec } from "./rules";

export const at = (spec: SplitSpec, f: number): Point => [
  (spec.start[0] + (spec.end[0] - spec.start[0]) * f) * 1000,
  (spec.start[1] + (spec.end[1] - spec.start[1]) * f) * 1000,
];

/** The line's direction (u) and, across it, the side with more room (n). */
export function axes(spec: SplitSpec) {
  const dx = spec.end[0] - spec.start[0];
  const dy = spec.end[1] - spec.start[1];
  const len = Math.hypot(dx, dy);
  const u: Point = [dx / len, dy / len];
  let n: Point = [-u[1], u[0]];
  // Turn n toward the middle of the stage, so the arrow never runs off it.
  const mx = (spec.start[0] + spec.end[0]) / 2;
  const my = (spec.start[1] + spec.end[1]) / 2;
  if (n[0] * (0.5 - mx) + n[1] * (0.5 - my) < 0) n = [-n[0], -n[1]];
  return { u, n, length: len * 1000 };
}

/** Half the width and height of the word "Start". */
export const START_HALF: Point = [56, 20];

/** Where the word "Start" goes: by its dot, on the side away from the arrow if it fits there. */
export function startSpot(spec: SplitSpec, avoid: Obstacle[] = []): Point {
  const { n } = axes(spec);
  const start = at(spec, 0);
  return placeLabel(start, START_HALF, Math.atan2(-n[1], -n[0]), [
    { from: start, to: at(spec, 1), clearance: 18 },
    { from: start, to: start, clearance: 36 },
    ...avoid,
  ]);
}
