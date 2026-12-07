import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { seeded } from "../../shared/testing";
import objects from "./objects.json";
import {
  DEFAULT_MAX_ROUNDS,
  DEFAULT_ROUND_DURATION_MS,
  DURATION_STEP_MS,
  MAX_RATIO,
  MAX_ROUND_DURATION_MS,
  MAX_ROUNDS_LIMIT,
  MIN_RATIO,
  MIN_ROUND_DURATION_MS,
  MIN_ROUNDS,
  isValidPair,
  pickRound,
  scoreGuess,
  type SizedObject,
} from "./rules";

const sized = (id: string, length_m: number, category = "object"): SizedObject => ({ id, length_m, category });

describe("settings", () => {
  it("has defaults inside the lobby's limits", () => {
    expect(DEFAULT_MAX_ROUNDS).toBeGreaterThanOrEqual(MIN_ROUNDS);
    expect(DEFAULT_MAX_ROUNDS).toBeLessThanOrEqual(MAX_ROUNDS_LIMIT);
    expect(DEFAULT_ROUND_DURATION_MS).toBeNull();
  });

  it("steps evenly from the shortest timer to the longest", () => {
    expect((MAX_ROUND_DURATION_MS - MIN_ROUND_DURATION_MS) % DURATION_STEP_MS).toBe(0);
  });
});

describe("objects", () => {
  it("have unique ids", () => {
    const ids = objects.map((o) => o.id);
    expect(ids.filter((id, i) => ids.indexOf(id) !== i)).toEqual([]);
  });

  it("each have a positive size, a name, a category and an axis", () => {
    const bad = objects.filter(
      (o) => !(o.length_m > 0) || !o.name.trim() || !o.category || (o.axis !== "width" && o.axis !== "height")
    );
    expect(bad.map((o) => o.id)).toEqual([]);
  });

  it("each have a picture", () => {
    const missing = objects.filter(
      (o) => !existsSync(fileURLToPath(new URL(`../../../public/games/guess-the-size/${o.svg}`, import.meta.url)))
    );
    expect(missing.map((o) => o.svg)).toEqual([]);
  });

  // An object nothing pairs with would never show up in a game.
  it("each pair with at least one other object", () => {
    const loners = objects.filter((a) => !objects.some((b) => isValidPair(a, b)));
    expect(loners.map((o) => o.id)).toEqual([]);
  });
});

describe("isValidPair", () => {
  it("never pairs an object with itself", () => {
    expect(isValidPair(sized("a", 1), sized("a", 1))).toBe(false);
  });

  it("allows size ratios from MIN_RATIO to MAX_RATIO, either way round", () => {
    expect(isValidPair(sized("a", 1), sized("b", MIN_RATIO))).toBe(true);
    expect(isValidPair(sized("a", 1), sized("b", MAX_RATIO))).toBe(true);
    expect(isValidPair(sized("a", MAX_RATIO), sized("b", 1))).toBe(true);
  });

  it("rejects objects too close in size or too far apart", () => {
    expect(isValidPair(sized("a", 1), sized("b", 1.2))).toBe(false);
    expect(isValidPair(sized("a", 1), sized("b", 5.1))).toBe(false);
    expect(isValidPair(sized("a", 5.1), sized("b", 1))).toBe(false);
  });
});

describe("pickRound", () => {
  const random = seeded(1);
  const rounds = Array.from({ length: 500 }, () => pickRound(objects, random));

  it("always picks a valid pair", () => {
    expect(rounds.every((r) => isValidPair(r.objectA, r.objectB))).toBe(true);
  });

  it("prefers objects from different categories", () => {
    expect(rounds.every((r) => r.objectA.category !== r.objectB.category)).toBe(true);
  });

  it("puts the bigger object on either side", () => {
    const biggerFirst = rounds.filter((r) => r.objectA.length_m > r.objectB.length_m).length;
    expect(biggerFirst).toBeGreaterThan(150);
    expect(biggerFirst).toBeLessThan(350);
  });

  it("falls back to the same category when it has to", () => {
    const animals = [sized("ant", 0.01, "animal"), sized("cat", 0.4, "animal")];
    const round = pickRound(animals, seeded(2));
    expect(new Set([round.objectA.id, round.objectB.id])).toEqual(new Set(["ant", "cat"]));
  });

  it("still returns a round when nothing pairs", () => {
    const twins = [sized("a", 1), sized("b", 1)];
    expect(pickRound(twins, seeded(3))).toEqual({ objectA: twins[0], objectB: twins[1] });
  });
});

describe("scoreGuess", () => {
  it("gives 100 for the exact size", () => {
    expect(scoreGuess(2.5, 2.5)).toBe(100);
  });

  it("gives 0 at MAX_RATIO times off or worse", () => {
    expect(scoreGuess(5, 1)).toBe(0);
    expect(scoreGuess(0.2, 1)).toBe(0);
    expect(scoreGuess(50, 1)).toBe(0);
  });

  it("scores too big and too small by the same factor the same", () => {
    expect(scoreGuess(2, 1)).toBe(scoreGuess(0.5, 1));
    expect(scoreGuess(2, 1)).toBe(57);
  });

  it("scores closer guesses higher", () => {
    const scores = [1, 1.1, 1.5, 2, 3, 4].map((guess) => scoreGuess(guess, 1));
    expect(scores).toEqual([...scores].sort((a, b) => b - a));
    expect(new Set(scores).size).toBe(scores.length);
  });
});
