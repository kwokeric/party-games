import { describe, expect, it } from "vitest";
import colors from "./colors.json";
import {
  DEFAULT_MAX_ROUNDS,
  DEFAULT_ROUND_DURATION_MS,
  DURATION_STEP_MS,
  MAX_ROUND_DURATION_MS,
  MAX_ROUNDS_LIMIT,
  MIN_ROUND_DURATION_MS,
  MAX_START_SCORE,
  MAX_START_SIMILARITY,
  MIN_ROUNDS,
  randomStartColors,
  START_BRIGHTNESS,
  START_SATURATION,
  hsbToRgb,
  rgbCss,
  scoreColor,
} from "./rules";

describe("settings", () => {
  it("has defaults inside the lobby's limits", () => {
    expect(DEFAULT_MAX_ROUNDS).toBeGreaterThanOrEqual(MIN_ROUNDS);
    expect(DEFAULT_MAX_ROUNDS).toBeLessThanOrEqual(MAX_ROUNDS_LIMIT);
    expect(DEFAULT_ROUND_DURATION_MS).toBeGreaterThanOrEqual(MIN_ROUND_DURATION_MS);
    expect(DEFAULT_ROUND_DURATION_MS).toBeLessThanOrEqual(MAX_ROUND_DURATION_MS);
  });

  it("steps evenly from the shortest timer to the longest", () => {
    expect((MAX_ROUND_DURATION_MS - MIN_ROUND_DURATION_MS) % DURATION_STEP_MS).toBe(0);
    expect(((DEFAULT_ROUND_DURATION_MS ?? 0) - MIN_ROUND_DURATION_MS) % DURATION_STEP_MS).toBe(0);
  });
});

describe("colors", () => {
  it("have unique names", () => {
    const names = colors.map((c) => c.name);
    expect(names.filter((n, i) => names.indexOf(n) !== i)).toEqual([]);
  });

  it("are all reachable with the sliders", () => {
    const bad = colors.filter((c) => !(c.h >= 0 && c.h < 360 && c.s >= 0 && c.s <= 100 && c.b >= 0 && c.b <= 100));
    expect(bad.map((c) => c.name)).toEqual([]);
  });
});

describe("randomStartColors", () => {
  it("gives every player a start, in range", () => {
    for (const target of colors) {
      const starts = randomStartColors(8, target);
      expect(starts).toHaveLength(8);
      for (const { h, s, b } of starts) {
        expect(Number.isInteger(h) && h >= 0 && h < 360).toBe(true);
        expect(s >= START_SATURATION.min && s <= START_SATURATION.max).toBe(true);
        expect(b >= START_BRIGHTNESS.min && b <= START_BRIGHTNESS.max).toBe(true);
      }
    }
  });

  // A start that already matches the target would be a free round.
  it("keeps every start away from the target", () => {
    for (const target of colors) {
      for (const start of randomStartColors(8, target)) expect(scoreColor(start, target)).toBeLessThanOrEqual(MAX_START_SCORE);
    }
  });

  it("gives each player a clearly different start", () => {
    for (const target of colors) {
      const starts = randomStartColors(8, target);
      for (const [i, a] of starts.entries()) {
        for (const b of starts.slice(i + 1)) expect(scoreColor(a, b)).toBeLessThanOrEqual(MAX_START_SIMILARITY);
      }
    }
  });

  it("is random from round to round", () => {
    const target = colors[0];
    const picks = new Set(Array.from({ length: 20 }, () => JSON.stringify(randomStartColors(1, target)[0])));
    expect(picks.size).toBeGreaterThan(15);
  });
});

describe("hsbToRgb", () => {
  it.each([
    [{ h: 0, s: 100, b: 100 }, [255, 0, 0]],
    [{ h: 120, s: 100, b: 100 }, [0, 255, 0]],
    [{ h: 240, s: 100, b: 100 }, [0, 0, 255]],
    [{ h: 60, s: 100, b: 100 }, [255, 255, 0]],
    [{ h: 200, s: 0, b: 100 }, [255, 255, 255]],
    [{ h: 200, s: 100, b: 0 }, [0, 0, 0]],
    [{ h: 0, s: 0, b: 50 }, [128, 128, 128]],
  ])("turns %o into %o", (hsb, rgb) => {
    expect(hsbToRgb(hsb)).toEqual(rgb);
  });

  it("treats hue 360 like hue 0", () => {
    expect(hsbToRgb({ h: 360, s: 80, b: 90 })).toEqual(hsbToRgb({ h: 0, s: 80, b: 90 }));
  });

  it("formats as CSS", () => {
    expect(rgbCss({ h: 0, s: 100, b: 100 })).toBe("rgb(255, 0, 0)");
  });
});

describe("scoreColor", () => {
  it("gives 100 for a perfect match", () => {
    expect(scoreColor({ h: 30, s: 40, b: 50 }, { h: 30, s: 40, b: 50 })).toBe(100);
  });

  it("gives 0 for black against white", () => {
    expect(scoreColor({ h: 0, s: 0, b: 0 }, { h: 0, s: 0, b: 100 })).toBe(0);
  });

  it("ignores hue when there's no color to see", () => {
    expect(scoreColor({ h: 10, s: 0, b: 60 }, { h: 250, s: 0, b: 60 })).toBe(100);
  });

  it("scores the same either way round", () => {
    const a = { h: 200, s: 60, b: 70 };
    const b = { h: 20, s: 90, b: 40 };
    expect(scoreColor(a, b)).toBe(scoreColor(b, a));
  });

  it("scores closer colors higher", () => {
    const target = { h: 200, s: 60, b: 70 };
    const scores = [0, 5, 15, 40, 90].map((shift) => scoreColor({ ...target, h: target.h + shift }, target));
    expect(scores).toEqual([...scores].sort((a, b) => b - a));
    expect(new Set(scores).size).toBe(scores.length);
  });
});
