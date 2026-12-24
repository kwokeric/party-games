// Where to put labels and player badges on a stage so they don't cover
// each other or the drawing. In SVG units, on a 1000 × 1000 stage.

import type { Point } from "./rules";

/** Something to keep clear of: a line, plus how much room it needs around it. */
export type Obstacle = { from: Point; to: Point; clearance: number };

const EDGE = 12;

/** How close a line comes to a box (0 if it goes through it). */
export function boxDistance([cx, cy]: Point, [halfW, halfH]: Point, { from, to }: Pick<Obstacle, "from" | "to">): number {
  let nearest = Infinity;
  const steps = 60;
  for (let i = 0; i <= steps; i++) {
    const x = from[0] + ((to[0] - from[0]) * i) / steps;
    const y = from[1] + ((to[1] - from[1]) * i) / steps;
    nearest = Math.min(nearest, Math.hypot(Math.max(0, Math.abs(x - cx) - halfW), Math.max(0, Math.abs(y - cy) - halfH)));
  }
  return nearest;
}

/**
 * The center for a label of the given half size: as close to the anchor
 * as it can be while staying on the stage and off every obstacle, turning
 * as little as possible from the preferred direction (radians).
 */
export function placeLabel(anchor: Point, half: Point, prefer: number, avoid: Obstacle[]): Point {
  for (let radius = 60; radius <= 400; radius += 10) {
    for (let turn = 0; turn <= 180; turn += 10) {
      for (const side of turn === 0 || turn === 180 ? [1] : [1, -1]) {
        const angle = prefer + (side * turn * Math.PI) / 180;
        const spot: Point = [anchor[0] + Math.cos(angle) * radius, anchor[1] + Math.sin(angle) * radius];
        const inside = spot.every((v, i) => v - half[i] >= EDGE && v + half[i] <= 1000 - EDGE);
        if (inside && avoid.every((o) => boxDistance(spot, half, o) >= o.clearance)) return spot;
      }
    }
  }
  return anchor;
}

/**
 * Moves positions apart until neighbors are at least `gap` from each
 * other, each staying near where it was. `sorted` goes low to high; the
 * result stays between min and max if there's room for everyone.
 */
export function spread(sorted: number[], gap: number, min = -Infinity, max = Infinity): number[] {
  const up = [...sorted];
  for (let i = 1; i < up.length; i++) up[i] = Math.max(up[i], up[i - 1] + gap);
  const down = [...sorted];
  for (let i = down.length - 2; i >= 0; i--) down[i] = Math.min(down[i], down[i + 1] - gap);
  // Halfway between pushing everyone up and pushing everyone down.
  const out = up.map((v, i) => (v + down[i]) / 2);
  for (let i = out.length - 1; i >= 0; i--) out[i] = Math.min(out[i], max - (out.length - 1 - i) * gap);
  for (let i = 0; i < out.length; i++) out[i] = Math.max(out[i], min + i * gap);
  return out;
}
