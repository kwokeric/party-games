// The rounds about shapes and moving dots: Slice, Pour, Balance, Same Size
// and Meet. Like rules.ts, plain data and pure functions shared by the
// server and the page. Shapes are in SVG units, on a 1000 × 1000 stage.

import type { Difficulty, Point } from "./rules";

type Random = () => number;

const between = (random: Random, min: number, max: number) => min + random() * (max - min);
const intBetween = (random: Random, min: number, max: number) => Math.floor(between(random, min, max + 1));
const TURN = 2 * Math.PI;
const tidy = ([x, y]: Point): Point => [Math.round(x), Math.round(y)];

/** The area of a polygon. */
export function area(shape: Point[]): number {
  let twice = 0;
  shape.forEach(([x, y], i) => {
    const [a, b] = shape[(i + 1) % shape.length];
    twice += x * b - a * y;
  });
  return Math.abs(twice) / 2;
}

/** A round lump: bumpier the wilder it is, and never more than `most` from its center. */
function blob(random: Random, [cx, cy]: Point, radius: number, wild: number, most = Infinity): Point[] {
  const waves = [2, 3, 4, 5].map((k) => ({ k, size: (between(random, 0.4, 1) * wild) / k, shift: random() * TURN }));
  const reach = Array.from({ length: 96 }, (_, i) => {
    const t = (i / 96) * TURN;
    return radius * (1 + waves.reduce((sum, w) => sum + w.size * Math.cos(w.k * t + w.shift), 0));
  });
  const scale = Math.min(1, most / Math.max(...reach));
  return reach.map((r, i) => {
    const t = (i / 96) * TURN;
    return tidy([cx + r * scale * Math.cos(t), cy + r * scale * Math.sin(t)]);
  });
}

/* ---------------- Slice ---------------- */

/** A shape to cut in two with a straight line, the bigger piece being `big` percent of it. */
export type SliceSpec = { kind: "slice"; shape: Point[]; big: number };

/** A cut has to be dragged at least this far, so its direction is clear. */
export const MIN_CUT = 60;

export function makeSlice(random: Random = Math.random, difficulty: Difficulty = "hardcore"): SliceSpec {
  const normal = difficulty === "normal";
  return {
    kind: "slice",
    shape: blob(random, [500, 500], 300, normal ? 0.5 : 0.95, 400),
    big: normal ? 50 : 5 * intBetween(random, 12, 16),
  };
}

/** The two pieces a shape falls into, cut along the line through two points. */
export function slice(shape: Point[], [x1, y1, x2, y2]: number[]): [Point[], Point[]] {
  const across = ([x, y]: Point) => (x - x1) * (y1 - y2) + (y - y1) * (x2 - x1);
  const piece = (sign: number) => {
    const out: Point[] = [];
    shape.forEach((a, i) => {
      const b = shape[(i + 1) % shape.length];
      const da = sign * across(a);
      const db = sign * across(b);
      if (da >= 0) out.push(a);
      if (da >= 0 !== db >= 0) {
        const t = da / (da - db);
        out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
      }
    });
    return out;
  };
  return [piece(1), piece(-1)];
}

/** How much of the shape the bigger piece is, in percent. */
export function biggerPiece(shape: Point[], cut: number[]): number {
  const share = (100 * area(slice(shape, cut)[0])) / area(shape);
  return Math.max(share, 100 - share);
}

/** A cut from a page, tidied, or null if it doesn't really cut the shape. */
export function cleanCut(shape: Point[], value: unknown): number[] | null {
  if (!Array.isArray(value) || value.length !== 4) return null;
  if (!value.every((v) => typeof v === "number" && Number.isFinite(v))) return null;
  const cut = value.map((v: number) => Math.round(Math.min(1000, Math.max(0, v))));
  if (Math.hypot(cut[2] - cut[0], cut[3] - cut[1]) < MIN_CUT) return null;
  return biggerPiece(shape, cut) > 99.5 ? null : cut;
}

/* ---------------- Pour ---------------- */

/**
 * A glass to fill to `target` percent. widths are half its width at evenly
 * spaced heights, bottom to top, and it takes fullMs to fill. With a
 * guide, half full is marked.
 */
export type PourSpec = { kind: "pour"; widths: number[]; target: number; fullMs: number; guide?: boolean };

const GLASS_STEPS = 48;

export function makePour(random: Random = Math.random, difficulty: Difficulty = "hardcore"): PourSpec {
  const normal = difficulty === "normal";
  const slope = between(random, -90, 110);
  const [a, b] = [random() * TURN, random() * TURN];
  const widthAt = (h: number) => (normal ? 180 + slope * (h - 0.5) : 165 + 75 * Math.sin(h * 6.6 + a) + 38 * Math.sin(h * 12 + b));
  const widths = Array.from({ length: GLASS_STEPS + 1 }, (_, i) => Math.round(widthAt(i / GLASS_STEPS)));
  let target = 50;
  if (normal) {
    do target = 10 * intBetween(random, 3, 8);
    while (target === 50);
    return { kind: "pour", widths, target, fullMs: 4_800, guide: true };
  }
  do target = intBetween(random, 22, 88);
  while (target % 5 === 0);
  return { kind: "pour", widths, target, fullMs: 2_600 };
}

/** Half the glass's width at a height (0 to 1). */
export function glassWidth({ widths }: Pick<PourSpec, "widths">, height: number): number {
  const at = Math.min(1, Math.max(0, height)) * (widths.length - 1);
  const i = Math.min(widths.length - 2, Math.floor(at));
  return widths[i] + (widths[i + 1] - widths[i]) * (at - i);
}

/** How high the glass is filled (0 to 1) when it's this percent full. It rises slower where the glass is wider. */
export function fillHeight({ widths }: Pick<PourSpec, "widths">, percent: number): number {
  const steps = widths.slice(1).map((w, i) => (w + widths[i]) / 2);
  let left = (Math.min(100, Math.max(0, percent)) / 100) * steps.reduce((a, b) => a + b, 0);
  for (let i = 0; i < steps.length; i++) {
    if (left <= steps[i]) return (i + left / steps[i]) / steps.length;
    left -= steps[i];
  }
  return 1;
}

/* ---------------- Balance ---------------- */

export const BALANCE_LEFT = 120;
export const BALANCE_W = 760;
/** The bottom of the shape. */
export const BALANCE_FLOOR = 600;

/** A flat-bottomed shape to find the balance point of. */
export type BalanceSpec = { kind: "balance"; shape: Point[] };

/** Where along x a shape would balance: the middle of its area. */
export function balancePoint(shape: Point[]): number {
  let sum = 0;
  let moment = 0;
  shape.forEach(([x, y], i) => {
    const [a, b] = shape[(i + 1) % shape.length];
    const cross = x * b - a * y;
    sum += cross;
    moment += (x + a) * cross;
  });
  return moment / (3 * sum);
}

export function makeBalance(random: Random = Math.random, difficulty: Difficulty = "hardcore"): BalanceSpec {
  // Until it's lopsided enough that the middle is a poor guess.
  for (;;) {
    const shape: Point[] = [[BALANCE_LEFT, BALANCE_FLOOR]];
    if (difficulty === "normal") {
      const w = BALANCE_W / 4;
      for (let i = 0; i < 4; i++) {
        const y = BALANCE_FLOOR - between(random, 50, 400);
        shape.push([BALANCE_LEFT + w * i, y], [BALANCE_LEFT + w * (i + 1), y]);
      }
    } else {
      const waves = [1, 2, 3, 4].map((k) => ({ k, size: between(random, 0.3, 1) / k, shift: random() * TURN }));
      const lean = between(random, -1, 1);
      for (let i = 0; i <= 80; i++) {
        const u = i / 80;
        const bumps = waves.reduce((sum, v) => sum + v.size * Math.sin(v.k * TURN * 0.7 * u + v.shift), 0);
        const height = 190 + 170 * lean * (2 * u - 1) + 130 * bumps;
        shape.push([BALANCE_LEFT + BALANCE_W * u, BALANCE_FLOOR - Math.min(430, Math.max(24, height))]);
      }
    }
    shape.push([BALANCE_LEFT + BALANCE_W, BALANCE_FLOOR]);
    const out = shape.map(tidy);
    if (Math.abs(balancePoint(out) - 500) > 45) return { kind: "balance", shape: out };
  }
}

/* ---------------- Same Size ---------------- */

/** A shape to match with a square of the same area, which starts with sides of `start`. */
export type SizeSpec = { kind: "size"; shape: Point[]; start: number };

export const SQUARE_MIN = 40;
export const SQUARE_MAX = 470;

/** The side of the square that matches. */
export const squareSide = ({ shape }: Pick<SizeSpec, "shape">) => Math.sqrt(area(shape));

export function makeSize(random: Random = Math.random, difficulty: Difficulty = "hardcore"): SizeSpec {
  const center: Point = [270, 500];
  let shape: Point[];
  if (difficulty === "normal") {
    shape = blob(random, center, between(random, 105, 190), 0);
  } else if (random() < 0.5) {
    const points = intBetween(random, 5, 8);
    const inner = between(random, 0.4, 0.6);
    const outer = between(random, 160, 225);
    const turn = random() * TURN;
    shape = Array.from({ length: points * 2 }, (_, i) => {
      const r = outer * (i % 2 ? inner : 1);
      const t = turn + (i * Math.PI) / points;
      return tidy([center[0] + r * Math.cos(t), center[1] + r * Math.sin(t)]);
    });
  } else {
    shape = blob(random, center, between(random, 110, 160), 0.6, 230);
  }
  // Clearly wrong to begin with, so where it starts gives nothing away.
  const right = squareSide({ shape });
  let start = 0;
  do start = Math.round(between(random, 80, 420));
  while (Math.abs(start / right - 1) < 0.25);
  return { kind: "size", shape, start };
}

/* ---------------- Meet ---------------- */

/**
 * Two dots heading for the middle of the stage, arriving together after
 * meetMs. Each comes from `from` away, in direction `dirs` (degrees), and
 * goes out of sight within `hide` of the middle.
 */
export type MeetSpec = { kind: "meet"; dirs: [number, number]; from: [number, number]; hide: number; meetMs: number };

/** With no tap this long after they met, the round gives up waiting. */
export const MEET_GRACE_MS = 1_500;

export function makeMeet(random: Random = Math.random, difficulty: Difficulty = "hardcore"): MeetSpec {
  const first = intBetween(random, 0, 359);
  // Normal: head-on, at the same speed.
  if (difficulty === "normal") return { kind: "meet", dirs: [first, first + 180], from: [430, 430], hide: 175, meetMs: 2_800 };
  const turn = intBetween(random, 97, 155) * (random() < 0.5 ? -1 : 1);
  const near = intBetween(random, 330, 370);
  return {
    kind: "meet",
    dirs: [first, first + turn],
    from: random() < 0.5 ? [430, near] : [near, 430],
    hide: 255,
    meetMs: intBetween(random, 2_200, 3_200),
  };
}

/** Where the two dots are, ms after setting off. */
export function meetDots({ dirs, from, meetMs }: MeetSpec, ms: number): [Point, Point] {
  const dot = (i: 0 | 1): Point => {
    const left = (from[i] * (meetMs - ms)) / meetMs;
    const t = (dirs[i] * Math.PI) / 180;
    return [500 + left * Math.cos(t), 500 + left * Math.sin(t)];
  };
  return [dot(0), dot(1)];
}
