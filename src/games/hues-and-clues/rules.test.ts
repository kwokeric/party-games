import { describe, expect, it } from "vitest";
import { seeded } from "../../shared/testing";
import {
  CARD_HUE_MARGIN,
  CARD_OPTIONS_COUNT,
  COLS,
  DEFAULT_GUESS_DURATION_MS,
  GUESS_DURATION_STEP_MS,
  MAX_CLUE_LENGTH,
  MAX_GUESS_DURATION_MS,
  MIN_GUESS_DURATION_MS,
  ROWS,
  cellColor,
  chebyshevDistance,
  hueOf,
  isValidCell,
  pickCardOptions,
  pointsForDistance,
  randomCell,
  sanitizeClue,
} from "./rules";

/** How far apart two hues are around the wheel, 0-180. */
const hueGap = (a: number, b: number) => Math.min(Math.abs(a - b), 360 - Math.abs(a - b));

describe("settings", () => {
  it("has no guess timer by default", () => {
    expect(DEFAULT_GUESS_DURATION_MS).toBeNull();
  });

  it("steps evenly from the shortest timer to the longest", () => {
    expect((MAX_GUESS_DURATION_MS - MIN_GUESS_DURATION_MS) % GUESS_DURATION_STEP_MS).toBe(0);
  });
});

describe("the board", () => {
  it("measures distance in king moves", () => {
    expect(chebyshevDistance({ col: 3, row: 3 }, { col: 3, row: 3 })).toBe(0);
    expect(chebyshevDistance({ col: 3, row: 3 }, { col: 4, row: 4 })).toBe(1);
    expect(chebyshevDistance({ col: 3, row: 3 }, { col: 1, row: 4 })).toBe(2);
    expect(chebyshevDistance({ col: 0, row: 0 }, { col: COLS - 1, row: ROWS - 1 })).toBe(COLS - 1);
  });

  it("runs red at the top, clockwise through the rainbow", () => {
    const midCol = (COLS - 1) / 2;
    const midRow = (ROWS - 1) / 2;
    expect(hueOf({ col: Math.round(midCol), row: 0 })).toBeCloseTo(0, -1);
    expect(hueOf({ col: COLS - 1, row: Math.round(midRow) })).toBeCloseTo(90, -1);
    expect(hueOf({ col: Math.round(midCol), row: ROWS - 1 })).toBeCloseTo(180, -1);
    expect(hueOf({ col: 0, row: Math.round(midRow) })).toBeCloseTo(270, -1);
  });

  it("keeps every hue between 0 and 360", () => {
    for (let col = 0; col < COLS; col++) {
      for (let row = 0; row < ROWS; row++) {
        const hue = hueOf({ col, row });
        expect(hue).toBeGreaterThanOrEqual(0);
        expect(hue).toBeLessThan(360);
      }
    }
  });

  it("is pale in the middle and deep at the corners", () => {
    const lightness = (css: string) => Number(/(\d+)%\)$/.exec(css)?.[1]);
    const middle = lightness(cellColor({ col: COLS / 2, row: ROWS / 2 }));
    const corner = lightness(cellColor({ col: 0, row: 0 }));
    expect(cellColor({ col: 0, row: 0 })).toMatch(/^hsl\(\d+, 58%, \d+%\)$/);
    expect(middle).toBeGreaterThan(80);
    expect(corner).toBeLessThan(30);
  });

  it("gives every cell its own color", () => {
    const all = new Set<string>();
    for (let col = 0; col < COLS; col++) for (let row = 0; row < ROWS; row++) all.add(cellColor({ col, row }));
    expect(all.size).toBeGreaterThan(COLS * ROWS * 0.9);
  });
});

describe("pointsForDistance", () => {
  it("gives 3, 2, 1 points for 0, 1, 2 cells away, then nothing", () => {
    expect([0, 1, 2, 3, 10].map(pointsForDistance)).toEqual([3, 2, 1, 0, 0]);
  });
});

describe("randomCell", () => {
  it("lands anywhere on the board, corners included", () => {
    expect(randomCell(() => 0)).toEqual({ col: 0, row: 0 });
    expect(randomCell(() => 0.9999)).toEqual({ col: COLS - 1, row: ROWS - 1 });
  });
});

describe("pickCardOptions", () => {
  const random = seeded(4);
  const hands = Array.from({ length: 300 }, () => pickCardOptions(random));

  it("deals the right number of cards, all on the board", () => {
    expect(hands.every((hand) => hand.length === CARD_OPTIONS_COUNT && hand.every(isValidCell))).toBe(true);
  });

  // One card per slice of the wheel, kept clear of the slice edges.
  it("never deals two cards from the same color family", () => {
    const tooClose = hands.filter((hand) =>
      hand.some((a, i) => hand.some((b, j) => i < j && hueGap(hueOf(a), hueOf(b)) < 2 * CARD_HUE_MARGIN))
    );
    expect(tooClose).toEqual([]);
  });

  it("doesn't always deal the cards in wheel order", () => {
    const inOrder = hands.filter((hand) => {
      const hues = hand.map(hueOf);
      const start = hues.indexOf(Math.min(...hues));
      const turned = [...hues.slice(start), ...hues.slice(0, start)];
      return turned.every((h, i) => i === 0 || h > turned[i - 1]);
    });
    expect(inOrder.length).toBeLessThan(hands.length / 2);
  });
});

describe("sanitizeClue", () => {
  it.each([
    ["  Ocean ", 1, "Ocean"],
    ["deep  ocean blue", 1, "deep"],
    ["deep  ocean blue", 2, "deep ocean"],
    ["tab\tseparated", 2, "tab separated"],
    ["", 1, "(no clue)"],
    ["   ", 2, "(no clue)"],
    [42, 1, "(no clue)"],
    [null, 1, "(no clue)"],
  ])("turns %j (up to %i words) into %j", (input, maxWords, clue) => {
    expect(sanitizeClue(input, maxWords)).toBe(clue);
  });

  it(`cuts clues off at ${MAX_CLUE_LENGTH} characters`, () => {
    expect(sanitizeClue("x".repeat(40), 1)).toHaveLength(MAX_CLUE_LENGTH);
    expect(sanitizeClue("abcdefghijklm nopqrstuvwxyz", 2)).toHaveLength(MAX_CLUE_LENGTH);
  });
});

describe("isValidCell", () => {
  it("accepts any cell on the board", () => {
    expect(isValidCell({ col: 0, row: 0 })).toBe(true);
    expect(isValidCell({ col: COLS - 1, row: ROWS - 1 })).toBe(true);
  });

  it.each([
    [{ col: COLS, row: 0 }],
    [{ col: 0, row: ROWS }],
    [{ col: -1, row: 0 }],
    [{ col: 1.5, row: 2 }],
    [{ col: "1", row: 2 }],
    [{ col: 1 }],
    [null],
    ["1,2"],
  ])("rejects %j", (value) => {
    expect(isValidCell(value)).toBe(false);
  });
});
