import { describe, expect, it } from "vitest";
import { seeded } from "../../shared/testing";
import prompts from "./prompts.json";
import {
  DEFAULT_ROUND_DURATION_MS,
  DURATION_STEP_MS,
  MAX_PLAYERS,
  MAX_POINTS_PER_STROKE,
  MAX_ROUND_DURATION_MS,
  MAX_STROKES,
  MAX_TOTAL_POINTS,
  MIN_PLAYERS,
  MIN_ROUND_DURATION_MS,
  NORM_HEIGHT,
  NORM_WIDTH,
  authorSeat,
  chainForSeat,
  pickPrompt,
  sanitizeStrokes,
} from "./rules";

const tableSizes = Array.from({ length: MAX_PLAYERS - MIN_PLAYERS + 1 }, (_, i) => MIN_PLAYERS + i);
const range = (n: number) => Array.from({ length: n }, (_, i) => i);

describe("settings", () => {
  it("has a default timer inside the lobby's limits, on a step", () => {
    expect(DEFAULT_ROUND_DURATION_MS).toBeGreaterThanOrEqual(MIN_ROUND_DURATION_MS);
    expect(DEFAULT_ROUND_DURATION_MS).toBeLessThanOrEqual(MAX_ROUND_DURATION_MS);
    expect((DEFAULT_ROUND_DURATION_MS - MIN_ROUND_DURATION_MS) % DURATION_STEP_MS).toBe(0);
    expect((MAX_ROUND_DURATION_MS - MIN_ROUND_DURATION_MS) % DURATION_STEP_MS).toBe(0);
  });
});

// A game of N players has rounds 1..N-1; chain c starts with seat c's prompt.
describe.each(tableSizes)("passing chains around %i players", (seats) => {
  const rounds = range(seats - 1).map((r) => r + 1);

  it("gives every player a different chain each round", () => {
    for (const round of rounds) {
      const chains = range(seats).map((seat) => chainForSeat(seat, round, seats));
      expect(new Set(chains).size).toBe(seats);
      expect(chains.every((c) => c >= 0 && c < seats)).toBe(true);
    }
  });

  it("never hands players their own chain back", () => {
    for (const round of rounds) {
      expect(range(seats).filter((seat) => chainForSeat(seat, round, seats) === seat)).toEqual([]);
    }
  });

  it("credits each entry to the player who wrote it", () => {
    for (const round of rounds) {
      for (const seat of range(seats)) {
        expect(authorSeat(chainForSeat(seat, round, seats), round, seats)).toBe(seat);
      }
    }
  });

  it("has every player add exactly one entry to every chain", () => {
    for (const chain of range(seats)) {
      const authors = range(seats).map((entry) => authorSeat(chain, entry, seats));
      expect([...authors].sort((a, b) => a - b)).toEqual(range(seats));
      expect(authors[0]).toBe(chain);
    }
  });
});

describe("prompts", () => {
  it("are unique and not blank", () => {
    const lower = prompts.map((p) => p.trim().toLowerCase());
    expect(lower.filter((p, i) => !p || lower.indexOf(p) !== i)).toEqual([]);
  });

  it("has enough for a full table to never share one", () => {
    expect(prompts.length).toBeGreaterThanOrEqual(MAX_PLAYERS * 4);
  });
});

describe("pickPrompt", () => {
  it("picks one prompt on easy", () => {
    const random = seeded(1);
    for (let n = 0; n < 100; n++) expect(prompts).toContain(pickPrompt(prompts, "easy", random));
  });

  it("keeps re-rolling the second prompt until it differs from the first", () => {
    const rolls = [0, 0, 0, 0, 0.6];
    expect(pickPrompt(["Cat", "Moon"], "hard", () => rolls.shift()!)).toBe("Cat Moon");
  });

  it("joins two different prompts on hard", () => {
    expect(pickPrompt(["Cat", "Moon"], "hard", seeded(1)).split(" ").sort()).toEqual(["Cat", "Moon"]);
    const random = seeded(2);
    for (let n = 0; n < 100; n++) {
      const prompt = pickPrompt(prompts, "hard", random);
      const first = prompts.find((p) => prompt.startsWith(p + " "));
      expect(first).toBeDefined();
      expect(prompts).toContain(prompt.slice(first!.length + 1));
      expect(prompt.slice(first!.length + 1)).not.toBe(first);
    }
  });
});

describe("sanitizeStrokes", () => {
  it("keeps a clean drawing as it is", () => {
    const strokes = [
      [{ x: 10, y: 20 }, { x: 30, y: 40 }],
      [{ x: 500, y: 375 }],
    ];
    expect(sanitizeStrokes(strokes)).toEqual(strokes);
  });

  it.each([[null], ["strokes"], [{ length: 2 }], [42]])("treats %j as an empty drawing", (input) => {
    expect(sanitizeStrokes(input)).toEqual([]);
  });

  it("drops points that aren't finite numbers", () => {
    const input = [[{ x: 1, y: 2 }, { x: "3", y: 4 }, { x: NaN, y: 1 }, { x: Infinity, y: 1 }, null, { x: 5 }, { x: 6, y: 7 }]];
    expect(sanitizeStrokes(input)).toEqual([[{ x: 1, y: 2 }, { x: 6, y: 7 }]]);
  });

  it("drops strokes that end up empty", () => {
    expect(sanitizeStrokes([[], "line", [{ x: "a", y: 1 }], [{ x: 1, y: 1 }]])).toEqual([[{ x: 1, y: 1 }]]);
  });

  it("pulls points back onto the canvas", () => {
    expect(sanitizeStrokes([[{ x: -50, y: 9999 }, { x: 5000, y: -1 }]])).toEqual([
      [{ x: 0, y: NORM_HEIGHT }, { x: NORM_WIDTH, y: 0 }],
    ]);
  });

  it("caps the number of strokes", () => {
    const many = Array.from({ length: MAX_STROKES + 50 }, () => [{ x: 1, y: 1 }]);
    expect(sanitizeStrokes(many)).toHaveLength(MAX_STROKES);
  });

  it("caps the points in one stroke", () => {
    const long = [Array.from({ length: MAX_POINTS_PER_STROKE + 50 }, (_, i) => ({ x: i % 900, y: 1 }))];
    expect(sanitizeStrokes(long)[0]).toHaveLength(MAX_POINTS_PER_STROKE);
  });

  it("caps the points in the whole drawing", () => {
    const strokes = Array.from({ length: 20 }, () => Array.from({ length: 700 }, () => ({ x: 1, y: 1 })));
    const total = sanitizeStrokes(strokes).reduce((sum, s) => sum + s.length, 0);
    expect(total).toBe(MAX_TOTAL_POINTS);
  });
});
