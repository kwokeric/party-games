import { describe, expect, it } from "vitest";
import {
  BALL_R,
  COUNT_MAX,
  COUNT_MIN,
  KINDS,
  TRACK_H,
  angleDiff,
  answerError,
  cleanAnswer,
  makeAngle,
  makeCount,
  makeRound,
  makeSplit,
  makeTempo,
  makeTrack,
  rankRound,
  shuffle,
  simulateTrack,
  splitTarget,
  tappedBpm,
  type TempoSpec,
} from "./rules";

// A repeatable random source, so a failure can be replayed.
function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

describe("shuffle", () => {
  it("keeps every minigame exactly once", () => {
    for (let seed = 1; seed < 50; seed++) expect([...shuffle(KINDS, seeded(seed))].sort()).toEqual([...KINDS].sort());
  });

  it("doesn't always give the same order", () => {
    const orders = new Set(Array.from({ length: 30 }, (_, i) => shuffle(KINDS, seeded(i + 1)).join()));
    expect(orders.size).toBeGreaterThan(10);
  });
});

describe("count", () => {
  it("makes between 12 and 160 dots that don't touch", () => {
    for (let seed = 1; seed < 40; seed++) {
      const { dots } = makeCount(seeded(seed));
      expect(dots.length).toBeGreaterThanOrEqual(COUNT_MIN);
      expect(dots.length).toBeLessThanOrEqual(COUNT_MAX);
      for (let i = 0; i < dots.length; i++)
        for (let j = i + 1; j < dots.length; j++)
          expect(Math.hypot(dots[i][0] - dots[j][0], dots[i][1] - dots[j][1])).toBeGreaterThan(0.02);
    }
  });

  it("flashes for half a second to a second and a half", () => {
    for (let seed = 1; seed < 40; seed++) {
      const { flashMs } = makeCount(seeded(seed));
      expect(flashMs).toBeGreaterThanOrEqual(500);
      expect(flashMs).toBeLessThanOrEqual(1500);
    }
  });

  it("scores by percent off", () => {
    const spec = { kind: "count" as const, dots: Array.from({ length: 100 }, () => [0.5, 0.5] as [number, number]), flashMs: 1000 };
    expect(answerError(spec, 110)).toBeCloseTo(0.1);
    expect(answerError(spec, 90)).toBeCloseTo(0.1);
  });
});

describe("angle", () => {
  it("asks for any angle round the circle except near a quarter turn", () => {
    const targets = Array.from({ length: 300 }, (_, i) => makeAngle(seeded(i + 1)).target);
    for (const t of targets) {
      expect(t).toBeGreaterThan(0);
      expect(t).toBeLessThan(360);
      expect(t % 90).toBeGreaterThanOrEqual(6);
      expect(t % 90).toBeLessThanOrEqual(84);
    }
    expect(targets.some((t) => t > 180)).toBe(true);
  });

  it("measures the shorter way round", () => {
    expect(angleDiff(10, 350)).toBe(20);
    expect(angleDiff(64, 80)).toBe(16);
    expect(angleDiff(0, 180)).toBe(180);
  });
});

describe("track", () => {
  it("lands on the floor inside the room with the bounces asked for", () => {
    for (let seed = 1; seed < 30; seed++) {
      const spec = makeTrack(seeded(seed));
      const { points, bounces } = simulateTrack(spec);
      expect(bounces).toBe(spec.bounces);
      expect(spec.bounces).toBeLessThanOrEqual(1);
      expect(points[points.length - 1].x).toBeCloseTo(spec.landX, 2);
      expect(Math.max(...points.map((p) => p.y))).toBeLessThan(TRACK_H - BALL_R);
    }
  });

  it("bounces twice in the game's last round", () => {
    for (let seed = 1; seed < 10; seed++) expect(makeTrack(seeded(seed), true).bounces).toBe(2);
  });

  it("replays exactly the same every time", () => {
    const spec = makeTrack(seeded(3));
    expect(simulateTrack(spec)).toEqual(simulateTrack(spec));
  });
});

describe("tempo", () => {
  const spec: TempoSpec = { kind: "tempo", bpm: 120, beats: 8, taps: 8 };

  it("uses odd tempos and asks for 4 taps", () => {
    for (let seed = 1; seed < 20; seed++) {
      expect(makeTempo(seeded(seed)).bpm % 10).not.toBe(0);
      expect(makeTempo(seeded(seed)).taps).toBe(4);
    }
  });

  it("scores only the gaps between taps", () => {
    expect(answerError(spec, [500, 500, 500, 500, 500, 500, 500])).toBe(0);
    expect(answerError(spec, [550, 550, 550, 550, 550, 550, 550])).toBeCloseTo(0.1);
    expect(tappedBpm([500, 500, 500])).toBe(120);
  });

  it("only takes one gap per pair of taps, each a sensible length", () => {
    expect(cleanAnswer(spec, [500, 500, 500, 500, 500, 500])).toBeNull();
    expect(cleanAnswer(spec, [500, 500, 500, 500, 500, 500, 10])).toBeNull();
    expect(cleanAnswer(spec, [500.4, 500, 500, 500, 500, 500, 500])).toEqual([500, 500, 500, 500, 500, 500, 500]);
  });
});

describe("split", () => {
  it("keeps the line in the box and avoids easy targets", () => {
    for (let seed = 1; seed < 200; seed++) {
      const spec = makeSplit(seeded(seed));
      for (const v of [...spec.start, ...spec.end]) {
        expect(v).toBeGreaterThanOrEqual(0.05);
        expect(v).toBeLessThanOrEqual(0.95);
      }
      if (spec.ask.mode === "percent") expect(spec.ask.percent % 5).not.toBe(0);
      else expect(spec.ask.a).not.toBe(spec.ask.b);
    }
  });

  it("turns a ratio into a point along the line", () => {
    expect(splitTarget({ kind: "split", start: [0, 0], end: [1, 1], ask: { mode: "ratio", a: 3, b: 5 } })).toBeCloseTo(0.375);
    expect(splitTarget({ kind: "split", start: [0, 0], end: [1, 1], ask: { mode: "percent", percent: 37 } })).toBeCloseTo(0.37);
  });
});

describe("answers", () => {
  it("are rejected when they aren't numbers", () => {
    for (const kind of KINDS) {
      if (kind === "tempo") continue;
      expect(cleanAnswer(makeRound(kind, seeded(1)), "12")).toBeNull();
      expect(cleanAnswer(makeRound(kind, seeded(1)), Number.NaN)).toBeNull();
    }
  });

  it("are kept in range", () => {
    expect(cleanAnswer(makeRound("angle", seeded(1)), -10)).toBe(350);
    expect(cleanAnswer(makeRound("split", seeded(1)), 1.4)).toBe(1);
  });
});

describe("rankRound", () => {
  it("gives 5, 3, 2, 1 and then nothing", () => {
    const ranked = rankRound(["a", "b", "c", "d", "e"].map((id, i) => ({ id, error: i })));
    expect(ranked.map((r) => r.points)).toEqual([5, 3, 2, 1, 0]);
  });

  it("lets ties share the better place", () => {
    const ranked = rankRound([
      { id: "a", error: 1 },
      { id: "b", error: 1 },
      { id: "c", error: 2 },
    ]);
    expect(ranked.map((r) => r.points)).toEqual([5, 5, 2]);
  });

  it("puts players who didn't answer last with no points", () => {
    const ranked = rankRound([
      { id: "a", error: null },
      { id: "b", error: 3 },
    ]);
    expect(ranked).toEqual([
      { id: "b", error: 3, points: 5 },
      { id: "a", error: null, points: 0 },
    ]);
  });
});
