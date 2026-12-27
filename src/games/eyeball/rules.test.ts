import { describe, expect, it } from "vitest";
import {
  BALL_R,
  COUNT_MAX,
  COUNT_MIN,
  COUNT_NORMAL_MS,
  CLOCK_MAX_S,
  CLOCK_MIN_S,
  DEFAULT_ROUNDS,
  DEFAULT_SETTINGS,
  KINDS,
  LAUNCH_MAX,
  LAUNCH_MIN,
  MAX_ROUNDS,
  TRACK_H,
  ANGLE_START_CLEAR,
  ANGLE_START_OFF,
  angleDiff,
  answerError,
  cleanAnswer,
  cleanSettings,
  makeAngle,
  makeClock,
  makeOrder,
  makeCount,
  makeRound,
  makeSplit,
  makeTempo,
  makeTrack,
  scoreFromError,
  shuffle,
  simulateTrack,
  splitTarget,
  tappedBpm,
  type Kind,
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
  it("starts the arm somewhere random, clear of the target and the gray line", () => {
    const rounds = Array.from({ length: 300 }, (_, i) => makeAngle(seeded(i + 1)));
    for (const { target, start } of rounds) {
      expect(angleDiff(start, target)).toBeGreaterThanOrEqual(ANGLE_START_OFF);
      expect(angleDiff(start, 0)).toBeGreaterThanOrEqual(ANGLE_START_CLEAR);
    }
    expect(new Set(rounds.map((r) => r.start)).size).toBeGreaterThan(100);
  });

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
      expect(spec.bounces).toBe(1);
      expect(points[points.length - 1].x).toBeCloseTo(spec.landX, 2);
      expect(Math.max(...points.map((p) => p.y))).toBeLessThan(TRACK_H - BALL_R);
    }
  });

  it("bounces twice in the game's last round", () => {
    for (let seed = 1; seed < 10; seed++) expect(makeTrack(seeded(seed), true).bounces).toBe(2);
  });

  it("throws from low, middle and high about equally often", () => {
    for (const difficulty of ["normal", "hardcore"] as const) {
      const random = seeded(11);
      const thirds = [0, 0, 0];
      for (let i = 0; i < 300; i++) {
        const { y0 } = makeTrack(random, i % 6 === 0, difficulty);
        thirds[Math.min(2, Math.floor((3 * (y0 - LAUNCH_MIN)) / (LAUNCH_MAX - LAUNCH_MIN)))]++;
      }
      for (const n of thirds) expect(n).toBeGreaterThan(70);
    }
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
      expect(cleanAnswer(makeRound(kind, "hardcore", seeded(1)), "12")).toBeNull();
      expect(cleanAnswer(makeRound(kind, "hardcore", seeded(1)), Number.NaN)).toBeNull();
    }
  });

  it("are kept in range", () => {
    expect(cleanAnswer(makeRound("angle", "hardcore", seeded(1)), -10)).toBe(350);
    expect(cleanAnswer(makeRound("split", "hardcore", seeded(1)), 1.4)).toBe(1);
  });
});

describe("scoreFromError", () => {
  it("gives 100 for spot on and never less than 0", () => {
    for (const kind of KINDS) {
      expect(scoreFromError(kind, 0)).toBe(100);
      expect(scoreFromError(kind, 1_000)).toBe(0);
    }
  });

  it("falls evenly as the answer gets further off", () => {
    expect(scoreFromError("angle", 9)).toBe(90);
    expect(scoreFromError("angle", 45)).toBe(50);
    expect(scoreFromError("count", 0.06)).toBe(90);
    expect(scoreFromError("split", 0.03)).toBe(90);
    expect(scoreFromError("tempo", 0.03)).toBe(90);
    expect(scoreFromError("track", 0.05)).toBe(90);
  });
});

describe("settings", () => {
  it("starts with every minigame in the pool, six of them a game", () => {
    expect(DEFAULT_SETTINGS.kinds).toEqual(KINDS);
    expect(DEFAULT_SETTINGS.rounds).toBe(DEFAULT_ROUNDS);
    expect(new Set(makeOrder(DEFAULT_SETTINGS.kinds, DEFAULT_ROUNDS, seeded(4))).size).toBe(6);
  });

  it("allows enough rounds to play every minigame", () => {
    expect(MAX_ROUNDS).toBeGreaterThanOrEqual(KINDS.length);
  });

  it("keeps only known minigames, in the lobby's order", () => {
    const out = cleanSettings({ kinds: ["split", "nope", "count", "count"] }, DEFAULT_SETTINGS);
    expect(out.kinds).toEqual(["count", "split"]);
    expect(out.rounds).toBe(DEFAULT_SETTINGS.rounds);
  });

  it("keeps rounds between 1 and the most allowed", () => {
    expect(cleanSettings({ rounds: 0 }, DEFAULT_SETTINGS).rounds).toBe(1);
    expect(cleanSettings({ rounds: 99 }, DEFAULT_SETTINGS).rounds).toBe(MAX_ROUNDS);
    expect(cleanSettings({ rounds: "7" }, DEFAULT_SETTINGS).rounds).toBe(DEFAULT_SETTINGS.rounds);
  });

  it("ignores something that isn't settings", () => {
    expect(cleanSettings(null, DEFAULT_SETTINGS)).toEqual(DEFAULT_SETTINGS);
  });
});

describe("round order", () => {
  it("plays each chosen minigame once when rounds match", () => {
    for (let seed = 1; seed < 40; seed++) {
      expect([...makeOrder(KINDS, KINDS.length, seeded(seed))].sort()).toEqual([...KINDS].sort());
    }
  });

  it("plays only the chosen minigames", () => {
    const kinds: Kind[] = ["count", "clock"];
    for (let seed = 1; seed < 40; seed++) {
      for (const k of makeOrder(kinds, 7, seeded(seed))) expect(kinds).toContain(k);
    }
  });

  it("plays a random few when there are fewer rounds than minigames", () => {
    const picks = new Set<string>();
    for (let seed = 1; seed < 40; seed++) {
      const order = makeOrder(KINDS, 3, seeded(seed));
      expect(order).toHaveLength(3);
      expect(new Set(order).size).toBe(3);
      picks.add([...order].sort().join());
    }
    expect(picks.size).toBeGreaterThan(5);
  });

  it("spreads repeats evenly and never plays the same one twice in a row", () => {
    for (let seed = 1; seed < 60; seed++) {
      const order = makeOrder(["count", "angle", "split"], 12, seeded(seed));
      expect(order).toHaveLength(12);
      for (let i = 1; i < order.length; i++) expect(order[i]).not.toBe(order[i - 1]);
      for (const k of ["count", "angle", "split"]) expect(order.filter((o) => o === k)).toHaveLength(4);
    }
  });

  it("repeats a lone minigame every round", () => {
    expect(makeOrder(["tempo"], 4, seeded(3))).toEqual(["tempo", "tempo", "tempo", "tempo"]);
  });

  it("is empty with no minigames", () => {
    expect(makeOrder([], 5)).toEqual([]);
  });
});

describe("clock", () => {
  it("asks for 3 to 12 whole seconds", () => {
    const seen = new Set<number>();
    const random = seeded(7);
    for (let i = 0; i < 300; i++) {
      const { seconds } = makeClock(random);
      expect(Number.isInteger(seconds)).toBe(true);
      expect(seconds).toBeGreaterThanOrEqual(CLOCK_MIN_S);
      expect(seconds).toBeLessThanOrEqual(CLOCK_MAX_S);
      seen.add(seconds);
    }
    expect(seen.size).toBe(CLOCK_MAX_S - CLOCK_MIN_S + 1);
  });

  it("scores by percent off, long or short", () => {
    const spec = { kind: "clock" as const, seconds: 10 };
    expect(answerError(spec, 11_000)).toBeCloseTo(0.1);
    expect(answerError(spec, 9_000)).toBeCloseTo(0.1);
    expect(scoreFromError("clock", answerError(spec, 10_000))).toBe(100);
    expect(scoreFromError("clock", answerError(spec, 11_000))).toBe(75);
    expect(scoreFromError("clock", answerError(spec, 20_000))).toBe(0);
  });

  it("takes a held time in whole milliseconds", () => {
    const spec = { kind: "clock" as const, seconds: 7 };
    expect(cleanAnswer(spec, 7012.6)).toBe(7013);
    expect(cleanAnswer(spec, -5)).toBe(0);
    expect(cleanAnswer(spec, [1, 2])).toBeNull();
  });
});

describe("difficulty", () => {
  const each = (check: (seed: number) => void) => {
    for (let seed = 1; seed < 60; seed++) check(seed);
  };

  it("is Normal unless the host picks Hardcore", () => {
    expect(DEFAULT_SETTINGS.difficulty).toBe("normal");
    expect(cleanSettings({ difficulty: "hardcore" }, DEFAULT_SETTINGS).difficulty).toBe("hardcore");
    expect(cleanSettings({ difficulty: "nope" }, DEFAULT_SETTINGS).difficulty).toBe("normal");
  });

  it("shows Normal's dots for 3 seconds", () => {
    each((seed) => expect(makeCount(seeded(seed), "normal").flashMs).toBe(COUNT_NORMAL_MS));
  });

  it("shows most of a Normal throw, which never bounces, even in the last round", () => {
    each((seed) => {
      const spec = makeTrack(seeded(seed), true, "normal");
      expect(spec.showFraction).toBeGreaterThanOrEqual(0.6);
      expect(spec.showFraction).toBeLessThanOrEqual(0.7);
      expect(spec.bounces).toBe(0);
    });
  });

  it("asks Normal for round splits, never halfway", () => {
    each((seed) => {
      const spec = makeSplit(seeded(seed), "normal");
      expect(spec.guide).toBe(true);
      expect(splitTarget(spec)).not.toBe(0.5);
      if (spec.ask.mode === "percent") expect(spec.ask.percent % 10).toBe(0);
      else expect(Math.max(spec.ask.a, spec.ask.b)).toBeLessThanOrEqual(4);
    });
  });

  it("hides Normal's timer well before the target", () => {
    each((seed) => {
      const spec = makeClock(seeded(seed), "normal");
      expect(spec.seconds * 1000 - (spec.showMs ?? 0)).toBeGreaterThanOrEqual(3_000);
    });
  });

  it("leaves some Normal taps with no beat to follow", () => {
    const { guided, taps } = makeTempo(seeded(1), "normal");
    expect(guided).toBeGreaterThan(0);
    expect(guided).toBeLessThan(taps);
  });

  it("gives Hardcore no help", () => {
    each((seed) => {
      expect(makeAngle(seeded(seed))).not.toHaveProperty("guides");
      expect(makeTempo(seeded(seed))).not.toHaveProperty("guided");
      expect(makeSplit(seeded(seed))).not.toHaveProperty("guide");
      expect(makeClock(seeded(seed))).not.toHaveProperty("showMs");
    });
  });
});
