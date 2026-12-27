// Eyeball's rounds, shared by the server (which makes each round and scores
// it) and the page (which draws it). Everything here is plain data and pure
// functions, so both sides get the same answer from the same round.

import {
  BALANCE_LEFT,
  BALANCE_W,
  SQUARE_MAX,
  SQUARE_MIN,
  balancePoint,
  biggerPiece,
  cleanCut,
  makeBalance,
  makeMeet,
  makePour,
  makeSize,
  makeSlice,
  squareSide,
  type BalanceSpec,
  type MeetSpec,
  type PourSpec,
  type SizeSpec,
  type SliceSpec,
} from "./shapes";

export type Kind = "count" | "angle" | "track" | "tempo" | "split" | "clock" | "slice" | "pour" | "balance" | "size" | "meet";

/** Every minigame, in the order the lobby lists them. */
export const KINDS: Kind[] = ["count", "angle", "track", "tempo", "split", "clock", "slice", "pour", "balance", "size", "meet"];

export const KIND_TITLES: Record<Kind, string> = {
  count: "Count",
  angle: "Angle",
  track: "Track",
  tempo: "Tempo",
  split: "Split",
  clock: "Clock",
  slice: "Slice",
  pour: "Pour",
  balance: "Balance",
  size: "Same Size",
  meet: "Meet",
};

/**
 * Each round is scored out of 100: 100 for spot on, falling evenly to 0
 * at this much error (in the round's own unit, as answerError gives it).
 */
export const ZERO_SCORE_AT: Record<Kind, number> = {
  count: 0.6, // 60% off
  angle: 90, // 90 degrees off
  track: 0.5, // half the room off
  tempo: 0.3, // gaps 30% off
  split: 0.3, // 30% of the line off
  clock: 0.4, // 40% too long or short
  slice: 0.25, // a quarter of the shape on the wrong side
  pour: 0.4, // 40% of the glass off
  balance: 0.25, // a quarter of the shape's width off
  size: 0.6, // 60% too big or small
  meet: 0.6, // 0.6 seconds off
};

/**
 * How long each round lasts on the server, from the moment it starts.
 * It covers the part players watch, plus time to answer.
 */
export const ROUND_MS: Record<Kind, number> = {
  count: 25_000,
  angle: 20_000,
  track: 25_000,
  tempo: 35_000,
  split: 20_000,
  clock: 30_000,
  slice: 25_000,
  pour: 25_000,
  balance: 20_000,
  size: 20_000,
  meet: 20_000,
};

/* ---------------- Settings ---------------- */

/**
 * Hardcore gives no help. Normal gives each minigame one helping hand:
 * dots that stay longer, guide lines, clicks to tap along to. The help is
 * part of the round's spec, and scoring is the same for both.
 */
export type Difficulty = "normal" | "hardcore";

export const DIFFICULTIES: Difficulty[] = ["normal", "hardcore"];

export const DIFFICULTY_TITLES: Record<Difficulty, string> = { normal: "Normal", hardcore: "Hardcore" };

/** The host's choices: which minigames to play, how many rounds and how hard. */
export type Settings = { kinds: Kind[]; rounds: number; difficulty: Difficulty };

export const MIN_ROUNDS = 1;
export const MAX_ROUNDS = 12;
/** Fewer than there are minigames, so each game is a different mix. */
export const DEFAULT_ROUNDS = 6;

export const DEFAULT_SETTINGS: Settings = { kinds: [...KINDS], rounds: DEFAULT_ROUNDS, difficulty: "normal" };

/** Tidies settings from a page: known minigames only, in KINDS order, and rounds in range. */
export function cleanSettings(next: unknown, current: Settings): Settings {
  // A room saved before there were difficulties has none.
  const out: Settings = { kinds: [...current.kinds], rounds: current.rounds, difficulty: current.difficulty ?? DEFAULT_SETTINGS.difficulty };
  if (!next || typeof next !== "object") return out;
  const { kinds, rounds, difficulty } = next as Partial<Record<keyof Settings, unknown>>;
  if (Array.isArray(kinds)) out.kinds = KINDS.filter((k) => kinds.includes(k));
  if (typeof rounds === "number" && Number.isFinite(rounds)) {
    out.rounds = Math.min(MAX_ROUNDS, Math.max(MIN_ROUNDS, Math.round(rounds)));
  }
  const known = DIFFICULTIES.find((d) => d === difficulty);
  if (known) out.difficulty = known;
  return out;
}

/**
 * A game's rounds: the chosen minigames shuffled, and shuffled again for
 * as many rounds as it takes, so each comes up about as often as the others
 * and never twice in a row. Fewer rounds than minigames plays a random few.
 */
export function makeOrder(kinds: Kind[], rounds: number, random: Random = Math.random): Kind[] {
  if (kinds.length === 0) return [];
  const order: Kind[] = [];
  while (order.length < rounds) {
    const batch = shuffle(kinds, random);
    // Don't repeat the round just played across the join between batches.
    if (batch.length > 1 && batch[0] === order[order.length - 1]) {
      const j = 1 + Math.floor(random() * (batch.length - 1));
      [batch[0], batch[j]] = [batch[j], batch[0]];
    }
    order.push(...batch);
  }
  return order.slice(0, rounds);
}

/** The "get ready" countdown before something is shown. */
export const GET_READY_MS = 3_000;

export type Point = [number, number];

/** Dots spread over a 1 × 1 box, shown for flashMs. */
export type CountSpec = { kind: "count"; dots: Point[]; flashMs: number };

/**
 * An angle in degrees (0 to 359) to make, opening counterclockwise from a
 * flat line pointing right. The blue arm starts at `start`, the same for
 * everyone. With guides, the quarter turns are drawn in.
 */
export type AngleSpec = { kind: "angle"; target: number; start: number; guides?: boolean };

/**
 * A ball thrown in a room TRACK_W wide and TRACK_H tall, with walls on
 * both sides. Shown for the first showFraction of its flight.
 */
export type TrackSpec = {
  kind: "track";
  x0: number;
  y0: number;
  vx: number;
  vy: number;
  bounces: number;
  showFraction: number;
  /** Where it lands, 0 to TRACK_W. */
  landX: number;
  /** Flight time in ms. */
  flightMs: number;
};

/** 8 beats to watch, then 4 taps to keep going. The beat plays on for the first `guided` taps. */
export type TempoSpec = { kind: "tempo"; bpm: number; beats: number; taps: number; guided?: number };

/** A line from start to end, in a 1 × 1 box, to split at target (0 to 1 from start). With a guide, halfway is marked. */
export type SplitSpec = {
  kind: "split";
  start: Point;
  end: Point;
  ask: { mode: "percent"; percent: number } | { mode: "ratio"; a: number; b: number };
  guide?: boolean;
};

/** Hold a button for this many seconds. A timer shows for the first showMs, if there is one. */
export type ClockSpec = { kind: "clock"; seconds: number; showMs?: number };

export type Spec = CountSpec | AngleSpec | TrackSpec | TempoSpec | SplitSpec | ClockSpec | SliceSpec | PourSpec | BalanceSpec | SizeSpec | MeetSpec;

/**
 * A player's answer: a number for most rounds (ms held, for Clock), the
 * gaps between taps (ms) for Tempo, and both ends of the cut (x, y, x, y)
 * for Slice.
 */
export type Answer = number | number[];

type Random = () => number;

const between = (random: Random, min: number, max: number) => min + random() * (max - min);
const intBetween = (random: Random, min: number, max: number) => Math.floor(between(random, min, max + 1));

export function shuffle<T>(items: T[], random: Random = Math.random): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/* ---------------- Count ---------------- */

export const COUNT_MIN = 12;
export const COUNT_MAX = 160;
/** How long Normal shows the dots, however many there are. */
export const COUNT_NORMAL_MS = 3_000;
const DOT_MARGIN = 0.04;
const DOT_GAP = 0.028;

export function makeCount(random: Random = Math.random, difficulty: Difficulty = "hardcore"): CountSpec {
  // Spread evenly in log space, so a round of 15 is as likely as one of 150.
  const n = Math.round(Math.exp(between(random, Math.log(COUNT_MIN), Math.log(COUNT_MAX))));
  // A few uneven clumps plus some strays: much harder to judge than a neat spread.
  const clumps = Array.from({ length: intBetween(random, 1, 5) }, () => ({
    x: between(random, 0.2, 0.8),
    y: between(random, 0.2, 0.8),
    spread: between(random, 0.06, 0.16),
  }));
  const gauss = () => {
    let u = 0;
    while (!u) u = random();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * random());
  };
  const dots: Point[] = [];
  for (let tries = 0; dots.length < n && tries < n * 200; tries++) {
    let x: number, y: number;
    if (random() < 0.2) {
      x = random();
      y = random();
    } else {
      const c = clumps[Math.floor(random() * clumps.length)];
      x = c.x + gauss() * c.spread;
      y = c.y + gauss() * c.spread;
    }
    if (x < DOT_MARGIN || x > 1 - DOT_MARGIN || y < DOT_MARGIN || y > 1 - DOT_MARGIN) continue;
    // Dots never touch, so every one can be seen.
    if (dots.some(([dx, dy]) => Math.hypot(dx - x, dy - y) < DOT_GAP)) continue;
    dots.push([round3(x), round3(y)]);
  }
  return { kind: "count", dots, flashMs: difficulty === "normal" ? COUNT_NORMAL_MS : 650 + Math.min(dots.length, 150) * 4 };
}

/* ---------------- Angle ---------------- */

/** The arm starts at least this far from the target, so it gives nothing away... */
export const ANGLE_START_OFF = 40;
/** ...and this far from the gray line, so both can be seen. */
export const ANGLE_START_CLEAR = 20;

export function makeAngle(random: Random = Math.random, difficulty: Difficulty = "hardcore"): AngleSpec {
  let target = 0;
  // Anywhere round the circle, but not on or right next to a quarter turn
  // (0, 90, 180, 270), which everyone knows by eye.
  do target = intBetween(random, 1, 359);
  while (target % 90 < 6 || target % 90 > 84);
  let start = 0;
  do start = intBetween(random, ANGLE_START_CLEAR, 360 - ANGLE_START_CLEAR);
  while (angleDiff(start, target) < ANGLE_START_OFF);
  return difficulty === "normal" ? { kind: "angle", target, start, guides: true } : { kind: "angle", target, start };
}

/** How far apart two directions are, in degrees (0 to 180). */
export function angleDiff(a: number, b: number): number {
  const d = Math.abs((((a - b) % 360) + 360) % 360);
  return Math.min(d, 360 - d);
}

/* ---------------- Track ---------------- */

export const TRACK_W = 1;
export const TRACK_H = 0.72;
export const BALL_R = 0.024;
export const GRAVITY = 2;
/** How high the ball is thrown from, up from the floor. */
export const LAUNCH_MIN = 0.08;
export const LAUNCH_MAX = 0.5;
const SIM_DT = 1 / 600;

export type TrackPoint = { t: number; x: number; y: number };

/**
 * The ball's whole flight, a point every 1/600 s, bouncing off both walls,
 * until it touches the floor. y is up from the floor. Exactly the same on
 * the server and every phone, so the replay matches the score.
 */
export function simulateTrack(spec: Pick<TrackSpec, "x0" | "y0" | "vx" | "vy">): { points: TrackPoint[]; bounces: number } {
  let { x0: x, y0: y, vx, vy } = spec;
  let bounces = 0;
  const points: TrackPoint[] = [{ t: 0, x, y }];
  for (let i = 1; i < 6_000; i++) {
    x += vx * SIM_DT;
    vy -= GRAVITY * SIM_DT;
    y += vy * SIM_DT;
    if (x > TRACK_W - BALL_R) {
      x = 2 * (TRACK_W - BALL_R) - x;
      vx = -vx;
      bounces++;
    } else if (x < BALL_R) {
      x = 2 * BALL_R - x;
      vx = -vx;
      bounces++;
    }
    if (y <= BALL_R) {
      points.push({ t: i * SIM_DT, x, y: BALL_R });
      break;
    }
    points.push({ t: i * SIM_DT, x, y });
  }
  return { points, bounces };
}

/**
 * Hardcore bounces off a wall once, or twice when it's the game's last
 * round. Normal never touches a wall, and shows about twice as much of the
 * flight.
 */
export function makeTrack(random: Random = Math.random, last = false, difficulty: Difficulty = "hardcore"): TrackSpec {
  const normal = difficulty === "normal";
  const wanted = normal ? 0 : last ? 2 : 1;
  // Picked before the throw, not with it: more low throws than high ones
  // fit under the ceiling, so retrying the height would favor low ones.
  const y0 = round3(between(random, LAUNCH_MIN, LAUNCH_MAX));
  for (let attempt = 0; ; attempt++) {
    const throwSpec = {
      x0: round3(between(random, 0.08, 0.16)),
      y0,
      vx: round3(between(random, 0.35, 1.9)),
      vy: round3(between(random, 0.3, 1.25)),
    };
    const { points, bounces } = simulateTrack(throwSpec);
    const end = points[points.length - 1];
    const top = Math.max(...points.map((p) => p.y));
    const fits = top < TRACK_H - BALL_R && end.x > 0.1 && end.x < 0.9 && end.t > 0.9 && end.t < 3.2;
    // Give up on the exact bounce count only if the dice really won't play along.
    if (fits && (bounces === wanted || attempt > 5_000)) {
      return {
        kind: "track",
        ...throwSpec,
        bounces,
        showFraction: round3(normal ? between(random, 0.6, 0.7) : between(random, 0.28, 0.38)),
        landX: round3(end.x),
        flightMs: Math.round(end.t * 1000),
      };
    }
  }
}

/** The track room is this many meters wide, for "0.3 m off". */
export const TRACK_METERS = 5;

/* ---------------- Tempo ---------------- */

/** Odd tempos, so nobody can lean on a song they know. */
export const TEMPOS = [73, 79, 86, 94, 103, 109, 118, 127, 134];

export function makeTempo(random: Random = Math.random, difficulty: Difficulty = "hardcore"): TempoSpec {
  const bpm = TEMPOS[Math.floor(random() * TEMPOS.length)];
  const spec: TempoSpec = { kind: "tempo", bpm, beats: 8, taps: 4 };
  return difficulty === "normal" ? { ...spec, guided: 2 } : spec;
}

export const beatMs = (bpm: number) => 60_000 / bpm;

/** The tempo a player kept, from the gaps between their taps. */
export function tappedBpm(gaps: number[]): number {
  const mean = gaps.reduce((a, b) => a + b, 0) / gaps.length;
  return Math.round(60_000 / mean);
}

/* ---------------- Split ---------------- */

const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);

export function makeSplit(random: Random = Math.random, difficulty: Difficulty = "hardcore"): SplitSpec {
  // Any direction: up-and-down and slanted lines are harder than flat ones.
  const theta = random() * Math.PI;
  // At most 0.82 long, so even a flat line fits inside the 0.06 margins.
  const length = between(random, 0.5, 0.82);
  const dx = (Math.cos(theta) * length) / 2;
  const dy = (Math.sin(theta) * length) / 2;
  const cx = between(random, 0.06 + Math.abs(dx), 0.94 - Math.abs(dx));
  const cy = between(random, 0.06 + Math.abs(dy), 0.94 - Math.abs(dy));
  const [start, end]: [Point, Point] = random() < 0.5
    ? [[round3(cx - dx), round3(cy - dy)], [round3(cx + dx), round3(cy + dy)]]
    : [[round3(cx + dx), round3(cy + dy)], [round3(cx - dx), round3(cy - dy)]];

  const normal = difficulty === "normal";
  const guide = normal ? { guide: true } : {};

  // Sometimes a ratio instead of a percentage, for variety.
  if (random() < 0.3) {
    let a = 1, b = 1;
    do {
      a = intBetween(random, 1, normal ? 4 : 7);
      b = intBetween(random, 1, normal ? 4 : 7);
    } while (a === b || gcd(a, b) !== 1);
    return { kind: "split", start, end, ask: { mode: "ratio", a, b }, ...guide };
  }
  let percent = 50;
  if (normal) {
    // Round numbers, but not the halfway mark itself.
    do percent = 10 * intBetween(random, 1, 9);
    while (percent === 50);
    return { kind: "split", start, end, ask: { mode: "percent", percent }, ...guide };
  }
  // Awkward numbers only: 37% is a skill test, 50% is a gimme.
  do percent = intBetween(random, 8, 92);
  while (percent % 5 === 0);
  return { kind: "split", start, end, ask: { mode: "percent", percent } };
}

/** Where the split should go, 0 to 1 from the start of the line. */
export function splitTarget(spec: SplitSpec): number {
  return spec.ask.mode === "percent" ? spec.ask.percent / 100 : spec.ask.a / (spec.ask.a + spec.ask.b);
}

/* ---------------- Clock ---------------- */

export const CLOCK_MIN_S = 3;
export const CLOCK_MAX_S = 12;

/** Normal's timer shows this long, so it's always gone well before the end. */
export const CLOCK_SHOW_MS = 2_000;
const CLOCK_NORMAL_MIN_S = 5;
const CLOCK_NORMAL_MAX_S = 9;

export function makeClock(random: Random = Math.random, difficulty: Difficulty = "hardcore"): ClockSpec {
  if (difficulty === "normal") {
    return { kind: "clock", seconds: intBetween(random, CLOCK_NORMAL_MIN_S, CLOCK_NORMAL_MAX_S), showMs: CLOCK_SHOW_MS };
  }
  return { kind: "clock", seconds: intBetween(random, CLOCK_MIN_S, CLOCK_MAX_S) };
}

/* ---------------- Making and scoring rounds ---------------- */

export function makeRound(kind: Kind, difficulty: Difficulty, random: Random = Math.random, last = false): Spec {
  switch (kind) {
    case "count":
      return makeCount(random, difficulty);
    case "angle":
      return makeAngle(random, difficulty);
    case "track":
      return makeTrack(random, last, difficulty);
    case "tempo":
      return makeTempo(random, difficulty);
    case "split":
      return makeSplit(random, difficulty);
    case "clock":
      return makeClock(random, difficulty);
    case "slice":
      return makeSlice(random, difficulty);
    case "pour":
      return makePour(random, difficulty);
    case "balance":
      return makeBalance(random, difficulty);
    case "size":
      return makeSize(random, difficulty);
    case "meet":
      return makeMeet(random, difficulty);
  }
}

/** Checks an answer from a page and returns it tidied, or null if it isn't one. */
export function cleanAnswer(spec: Spec, value: unknown): Answer | null {
  if (spec.kind === "tempo") {
    if (!Array.isArray(value) || value.length !== spec.taps - 1) return null;
    if (!value.every((g) => typeof g === "number" && Number.isFinite(g) && g > 30 && g < 5_000)) return null;
    return value.map((g) => Math.round(g));
  }
  if (spec.kind === "slice") return cleanCut(spec.shape, value);
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  switch (spec.kind) {
    case "count":
      return Math.max(0, Math.min(9_999, Math.round(value)));
    case "angle":
      return ((Math.round(value) % 360) + 360) % 360;
    case "track":
      return round3(Math.max(0, Math.min(TRACK_W, value)));
    case "split":
      return round3(Math.max(0, Math.min(1, value)));
    case "clock":
    case "meet":
      return Math.round(Math.max(0, Math.min(60_000, value)));
    case "pour":
      return Math.round(Math.max(0, Math.min(100, value)) * 10) / 10;
    case "balance":
      return Math.round(Math.max(BALANCE_LEFT, Math.min(BALANCE_LEFT + BALANCE_W, value)));
    case "size":
      return Math.round(Math.max(SQUARE_MIN, Math.min(SQUARE_MAX, value)));
  }
}

/**
 * How far off an answer is, in the round's own unit; smaller is better.
 * Count and Tempo are by percentage, so being 10 off on 140 costs less
 * than 10 off on 12, and Tempo only looks at the gaps between taps, so
 * a phone's touch delay doesn't count against anyone.
 */
export function answerError(spec: Spec, answer: Answer): number {
  switch (spec.kind) {
    case "count":
      return Math.abs((answer as number) - spec.dots.length) / spec.dots.length;
    case "angle":
      return angleDiff(answer as number, spec.target);
    case "track":
      return Math.abs((answer as number) - spec.landX);
    case "tempo": {
      const beat = beatMs(spec.bpm);
      const gaps = answer as number[];
      return gaps.reduce((sum, g) => sum + Math.abs(g - beat) / beat, 0) / gaps.length;
    }
    case "split":
      return Math.abs((answer as number) - splitTarget(spec));
    case "clock":
      return Math.abs((answer as number) - spec.seconds * 1000) / (spec.seconds * 1000);
    case "slice":
      return Math.abs(biggerPiece(spec.shape, answer as number[]) - spec.big) / 100;
    case "pour":
      return Math.abs((answer as number) - spec.target) / 100;
    case "balance":
      return Math.abs((answer as number) - balancePoint(spec.shape)) / BALANCE_W;
    case "size":
      return Math.abs(((answer as number) / squareSide(spec)) ** 2 - 1);
    case "meet":
      return Math.abs((answer as number) - spec.meetMs) / 1000;
  }
}

/**
 * A round's score out of 100 for an error from answerError. Clock is by
 * percentage too, so being half a second out on 12 seconds costs less
 * than on 3.
 */
export function scoreFromError(kind: Kind, error: number): number {
  return Math.round(100 * Math.max(0, 1 - error / ZERO_SCORE_AT[kind]));
}

function round3(n: number) {
  return Math.round(n * 1000) / 1000;
}
