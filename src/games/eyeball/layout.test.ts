import { describe, expect, it } from "vitest";
import { seeded } from "../../shared/testing";
import { boxDistance, placeLabel, spread } from "./layout";
import { makeSplit, type Point } from "./rules";
import { START_HALF, startSpot } from "./splitLayout";

describe("spread", () => {
  it("leaves positions that are already apart alone", () => {
    expect(spread([0, 100, 250], 50)).toEqual([0, 100, 250]);
  });

  it("separates a pile, centered on where it was", () => {
    expect(spread([100, 100, 100], 40)).toEqual([60, 100, 140]);
  });

  it("stays between the ends", () => {
    expect(spread([0, 0, 0], 40, 0, 500)).toEqual([0, 40, 80]);
    expect(spread([500, 500, 500], 40, 0, 500)).toEqual([420, 460, 500]);
  });
});

describe("placeLabel", () => {
  it("uses the preferred direction when it's clear", () => {
    expect(placeLabel([500, 500], [50, 20], 0, [])).toEqual([560, 500]);
  });
});

describe("Split's Start label", () => {
  it("is on the stage and never touches the line or its dot, wherever the line starts", () => {
    for (let seed = 1; seed < 2_000; seed++) {
      const spec = makeSplit(seeded(seed));
      const spot = startSpot(spec);
      const from = spec.start.map((v) => v * 1000) as Point;
      const to = spec.end.map((v) => v * 1000) as Point;
      expect(boxDistance(spot, START_HALF, { from, to })).toBeGreaterThan(9);
      expect(boxDistance(spot, START_HALF, { from, to: from })).toBeGreaterThan(28);
      spot.forEach((v, i) => {
        expect(v - START_HALF[i]).toBeGreaterThanOrEqual(0);
        expect(v + START_HALF[i]).toBeLessThanOrEqual(1000);
      });
    }
  });
});
