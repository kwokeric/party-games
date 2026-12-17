// Eyeball's rounds, shared by the server (which makes each round and scores
// it) and the page (which draws it). Everything here is plain data and pure
// functions, so both sides get the same answer from the same round.

export type Kind = "count" | "angle" | "track" | "tempo" | "split";

/** Every game plays each minigame once, in a new random order. */
export const KINDS: Kind[] = ["count", "angle", "track", "tempo", "split"];

export const KIND_TITLES: Record<Kind, string> = {
  count: "Count",
  angle: "Angle",
  track: "Track",
  tempo: "Tempo",
  split: "Split",
};

/** Points for 1st, 2nd, 3rd and 4th each round; everyone else gets 0. */
export const RANK_POINTS = [5, 3, 2, 1];

/**
 * How long each round lasts on the server, from the moment it starts.
 * It covers the part players watch or listen to, plus time to answer.
 */
export const ROUND_MS: Record<Kind, number> = {
  count: 25_000,
  angle: 25_000,
  track: 25_000,
  tempo: 45_000,
  split: 20_000,
};

/** The "get ready" countdown before something is shown. */
export const GET_READY_MS = 3_000;

export type Point = [number, number];

/** Dots spread over a 1 × 1 box, shown for flashMs. */
export type CountSpec = { kind: "count"; dots: Point[]; flashMs: number };

/**
 * An angle shown for showMs with one arm at shownBase, then copied from a
 * new starting line at answerBase. All in degrees, counterclockwise from
 * pointing right.
 */
export type AngleSpec = { kind: "angle"; target: number; shownBase: number; answerBase: number; showMs: number };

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

/** 8 beats to listen to, then 8 taps to keep going. */
export type TempoSpec = { kind: "tempo"; bpm: number; beats: number; taps: number };

/** A line from start to end, in a 1 × 1 box, to split at target (0 to 1 from start). */
export type SplitSpec = {
  kind: "split";
  start: Point;
  end: Point;
  ask: { mode: "percent"; percent: number } | { mode: "ratio"; a: number; b: number };
};

export type Spec = CountSpec | AngleSpec | TrackSpec | TempoSpec | SplitSpec;

/** A player's answer: a number for most rounds, the gaps between taps (ms) for Tempo. */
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
const DOT_MARGIN = 0.04;
const DOT_GAP = 0.028;

export function makeCount(random: Random = Math.random): CountSpec {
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
  return { kind: "count", dots, flashMs: 650 + Math.min(dots.length, 150) * 4 };
}

/* ---------------- Angle ---------------- */

export function makeAngle(random: Random = Math.random): AngleSpec {
  let target = 0;
  // Skip a right angle, which everyone knows by eye.
  do target = intBetween(random, 12, 168);
  while (Math.abs(target - 90) < 4);
  const shownBase = intBetween(random, 0, 359);
  // The copy starts from a clearly different direction, so nobody can trace it.
  const answerBase = (shownBase + intBetween(random, 70, 290)) % 360;
  return { kind: "angle", target, shownBase, answerBase, showMs: 2_000 };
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

/** Bounces off the walls: none, one, or two when it's the game's last round. */
export function makeTrack(random: Random = Math.random, last = false): TrackSpec {
  const wanted = last ? 2 : random() < 0.4 ? 0 : 1;
  for (let attempt = 0; ; attempt++) {
    const throwSpec = {
      x0: round3(between(random, 0.08, 0.16)),
      y0: round3(between(random, 0.12, 0.3)),
      vx: round3(between(random, 0.35, 1.9)),
      vy: round3(between(random, 0.5, 1.25)),
    };
    const { points, bounces } = simulateTrack(throwSpec);
    const end = points[points.length - 1];
    const top = Math.max(...points.map((p) => p.y));
    const fits = top < TRACK_H - BALL_R && end.x > 0.1 && end.x < 0.9 && end.t > 0.9 && end.t < 3.2;
    // Give up on the exact bounce count only if the dice really won't play along.
    if ((fits && bounces === wanted) || (fits && attempt > 5_000)) {
      return {
        kind: "track",
        ...throwSpec,
        bounces,
        showFraction: round3(between(random, 0.28, 0.38)),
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

export function makeTempo(random: Random = Math.random): TempoSpec {
  return { kind: "tempo", bpm: TEMPOS[Math.floor(random() * TEMPOS.length)], beats: 8, taps: 8 };
}

export const beatMs = (bpm: number) => 60_000 / bpm;

/** The tempo a player kept, from the gaps between their taps. */
export function tappedBpm(gaps: number[]): number {
  const mean = gaps.reduce((a, b) => a + b, 0) / gaps.length;
  return Math.round(60_000 / mean);
}

/* ---------------- Split ---------------- */

const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);

export function makeSplit(random: Random = Math.random): SplitSpec {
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

  // Sometimes a ratio instead of a percentage, for variety.
  if (random() < 0.3) {
    let a = 1, b = 1;
    do {
      a = intBetween(random, 1, 7);
      b = intBetween(random, 1, 7);
    } while (a === b || gcd(a, b) !== 1);
    return { kind: "split", start, end, ask: { mode: "ratio", a, b } };
  }
  let percent = 50;
  // Awkward numbers only: 37% is a skill test, 50% is a gimme.
  do percent = intBetween(random, 8, 92);
  while (percent % 5 === 0);
  return { kind: "split", start, end, ask: { mode: "percent", percent } };
}

/** Where the split should go, 0 to 1 from the start of the line. */
export function splitTarget(spec: SplitSpec): number {
  return spec.ask.mode === "percent" ? spec.ask.percent / 100 : spec.ask.a / (spec.ask.a + spec.ask.b);
}

/* ---------------- Making and scoring rounds ---------------- */

export function makeRound(kind: Kind, random: Random = Math.random, last = false): Spec {
  switch (kind) {
    case "count":
      return makeCount(random);
    case "angle":
      return makeAngle(random);
    case "track":
      return makeTrack(random, last);
    case "tempo":
      return makeTempo(random);
    case "split":
      return makeSplit(random);
  }
}

/** Checks an answer from a page and returns it tidied, or null if it isn't one. */
export function cleanAnswer(spec: Spec, value: unknown): Answer | null {
  if (spec.kind === "tempo") {
    if (!Array.isArray(value) || value.length !== spec.taps - 1) return null;
    if (!value.every((g) => typeof g === "number" && Number.isFinite(g) && g > 30 && g < 5_000)) return null;
    return value.map((g) => Math.round(g));
  }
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
  }
}

export type Ranked = { id: string; error: number | null; points: number };

/**
 * Ranks a round by error: 5, 3, 2 and 1 points down the order. Ties share
 * the better place's points, and anyone who didn't answer gets nothing.
 */
export function rankRound(entries: { id: string; error: number | null }[]): Ranked[] {
  const answered = entries.filter((e) => e.error !== null).sort((a, b) => (a.error as number) - (b.error as number));
  const out: Ranked[] = [];
  answered.forEach((e, i) => {
    const place = i > 0 && same(e.error as number, answered[i - 1].error as number) ? out[i - 1] : null;
    out.push({ ...e, points: place ? place.points : (RANK_POINTS[i] ?? 0) });
  });
  for (const e of entries) if (e.error === null) out.push({ ...e, points: 0 });
  return out;
}

const same = (a: number, b: number) => Math.abs(a - b) < 1e-9;

function round3(n: number) {
  return Math.round(n * 1000) / 1000;
}
