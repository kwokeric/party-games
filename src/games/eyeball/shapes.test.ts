import { describe, expect, it } from "vitest";
import { seeded } from "../../shared/testing";
import { answerError, cleanAnswer, makeRound, scoreFromError, type Difficulty, type Kind, type Point } from "./rules";
import {
  SQUARE_MAX,
  SQUARE_MIN,
  area,
  balancePoint,
  biggerPiece,
  cleanCut,
  fillHeight,
  makeBalance,
  makeMeet,
  makePour,
  makeSize,
  makeSlice,
  meetDots,
  slice,
  squareSide,
} from "./shapes";

const SQUARE: Point[] = [[100, 100], [300, 100], [300, 300], [100, 300]];
const each = (check: (seed: number, difficulty: Difficulty) => void) => {
  for (let seed = 1; seed < 80; seed++) for (const d of ["normal", "hardcore"] as const) check(seed, d);
};

describe("slice", () => {
  it("cuts a shape into two pieces that add up", () => {
    const cut = [150, 0, 150, 1000];
    const [a, b] = slice(SQUARE, cut);
    expect(area(a) + area(b)).toBeCloseTo(area(SQUARE));
    expect(biggerPiece(SQUARE, cut)).toBeCloseTo(75);
    expect(biggerPiece(SQUARE, [150, 1000, 150, 0])).toBeCloseTo(75);
  });

  it("cuts lumpy shapes without losing any", () => {
    each((seed, d) => {
      const { shape } = makeSlice(seeded(seed), d);
      const [a, b] = slice(shape, [100, 300, 900, 650]);
      expect(area(a) + area(b)).toBeCloseTo(area(shape), 3);
      for (const [x, y] of shape) expect(Math.hypot(x - 500, y - 500)).toBeLessThanOrEqual(401);
    });
  });

  it("scores either piece being the big one", () => {
    const spec = { kind: "slice" as const, shape: SQUARE, big: 75 };
    expect(answerError(spec, [150, 0, 150, 1000])).toBeCloseTo(0);
    expect(answerError(spec, [250, 0, 250, 1000])).toBeCloseTo(0);
    expect(scoreFromError("slice", answerError(spec, [200, 0, 200, 1000]))).toBe(0);
  });

  it("only takes a cut that goes through the shape", () => {
    expect(cleanCut(SQUARE, [150, 0, 150, 1000])).toEqual([150, 0, 150, 1000]);
    expect(cleanCut(SQUARE, [600, 0, 600, 1000])).toBeNull();
    expect(cleanCut(SQUARE, [150, 100, 150, 120])).toBeNull();
    expect(cleanCut(SQUARE, [150, 0, 150])).toBeNull();
    expect(cleanCut(SQUARE, [150, 0, Number.NaN, 10])).toBeNull();
    expect(cleanCut(SQUARE, 7)).toBeNull();
  });
});

describe("pour", () => {
  it("fills a straight glass evenly", () => {
    const glass = { widths: [100, 100, 100] };
    expect(fillHeight(glass, 0)).toBe(0);
    expect(fillHeight(glass, 30)).toBeCloseTo(0.3);
    expect(fillHeight(glass, 100)).toBeCloseTo(1);
  });

  it("rises further for the same water where the glass is narrow", () => {
    expect(fillHeight({ widths: [50, 100, 150, 200] }, 50)).toBeGreaterThan(0.5);
  });

  it("makes glasses that fit, and never asks for half", () => {
    each((seed, d) => {
      const { widths, target } = makePour(seeded(seed), d);
      expect(Math.min(...widths)).toBeGreaterThan(40);
      expect(Math.max(...widths)).toBeLessThan(290);
      expect(target).not.toBe(50);
    });
  });
});

describe("balance", () => {
  it("finds the middle of an even shape", () => {
    expect(balancePoint(SQUARE)).toBeCloseTo(200);
  });

  it("is always lopsided", () => {
    each((seed, d) => expect(Math.abs(balancePoint(makeBalance(seeded(seed), d).shape) - 500)).toBeGreaterThan(45));
  });
});

describe("same size", () => {
  it("can be matched, and starts clearly wrong", () => {
    each((seed, d) => {
      const spec = makeSize(seeded(seed), d);
      const right = squareSide(spec);
      expect(right).toBeGreaterThan(SQUARE_MIN);
      expect(right).toBeLessThan(SQUARE_MAX);
      expect(answerError(spec, right)).toBeCloseTo(0);
      expect(answerError(spec, spec.start)).toBeGreaterThan(0.4);
    });
  });
});

describe("meet", () => {
  it("brings both dots to the middle together, out of sight", () => {
    each((seed, d) => {
      const spec = makeMeet(seeded(seed), d);
      for (const [x, y] of meetDots(spec, spec.meetMs)) {
        expect(x).toBeCloseTo(500);
        expect(y).toBeCloseTo(500);
      }
      for (const from of spec.from) expect(from).toBeGreaterThan(spec.hide + 60);
    });
  });

  it("scores by how early or late the tap is", () => {
    const spec = makeMeet(seeded(1), "normal");
    expect(scoreFromError("meet", answerError(spec, spec.meetMs))).toBe(100);
    expect(scoreFromError("meet", answerError(spec, spec.meetMs - 300))).toBe(50);
    expect(scoreFromError("meet", answerError(spec, spec.meetMs + 600))).toBe(0);
  });
});

describe("answers", () => {
  it("are kept in range", () => {
    const clean = (kind: Kind, value: unknown) => cleanAnswer(makeRound(kind, "normal", seeded(2)), value);
    expect(clean("pour", 140)).toBe(100);
    expect(clean("balance", -5)).toBe(120);
    expect(clean("size", 9_999)).toBe(SQUARE_MAX);
    expect(clean("meet", 2_800.4)).toBe(2_800);
  });
});
