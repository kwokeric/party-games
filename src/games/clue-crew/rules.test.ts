import { describe, expect, it } from "vitest";
import {
  BOARD_SIZE,
  FIRST_TEAM_CARDS,
  NEUTRAL_CARDS,
  SECOND_TEAM_CARDS,
  TEAMS,
  TRAP_CARDS,
  clueProblem,
  dealBoard,
  guessOutcome,
  guessesAllowed,
  otherTeam,
  winner,
  wordsLeft,
  type Card,
  type CardKind,
} from "./rules";
import words from "./words.json";

/** A repeatable stand-in for Math.random. */
function seeded(seed: number) {
  return () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
}

const indexesOf = (board: Card[], kind: CardKind) => board.flatMap((card, i) => (card.kind === kind ? [i] : []));
const count = (board: Card[], kind: CardKind) => indexesOf(board, kind).length;

describe("word lists", () => {
  it("have unique ids", () => {
    const ids = words.lists.map((l) => l.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  describe.each(words.lists)("$name", (list) => {
    const upper = list.words.map((w) => w.toUpperCase());

    it("has no duplicates", () => {
      expect(upper.filter((w, i) => upper.indexOf(w) !== i)).toEqual([]);
    });

    // Longer words don't fit a phone-width card.
    it("has only letters, at most 9 of them", () => {
      expect(upper.filter((w) => !/^[A-Z]{1,9}$/.test(w))).toEqual([]);
    });

    it("has enough words for several different boards", () => {
      expect(upper.length).toBeGreaterThanOrEqual(BOARD_SIZE * 4);
    });
  });
});

describe("dealBoard", () => {
  it("uses every card on the board", () => {
    expect(FIRST_TEAM_CARDS + SECOND_TEAM_CARDS + NEUTRAL_CARDS + TRAP_CARDS).toBe(BOARD_SIZE);
  });

  it.each(TEAMS)("gives %s, going first, the extra card", (first) => {
    const random = seeded(1);
    for (let n = 0; n < 200; n++) {
      const board = dealBoard(words.lists[n % words.lists.length].words, first, random);
      expect(board).toHaveLength(BOARD_SIZE);
      expect(count(board, first)).toBe(FIRST_TEAM_CARDS);
      expect(count(board, otherTeam(first))).toBe(SECOND_TEAM_CARDS);
      expect(count(board, "neutral")).toBe(NEUTRAL_CARDS);
      expect(count(board, "trap")).toBe(TRAP_CARDS);
    }
  });

  it("deals different, uppercase words", () => {
    const board = dealBoard(words.lists[0].words, "blue", seeded(2));
    const dealt = board.map((c) => c.word);
    expect(new Set(dealt).size).toBe(BOARD_SIZE);
    expect(dealt.every((w) => w === w.toUpperCase())).toBe(true);
  });

  it("can put any kind of card anywhere", () => {
    const seen = Array.from({ length: BOARD_SIZE }, () => new Set<CardKind>());
    const random = seeded(3);
    for (let n = 0; n < 500; n++) {
      dealBoard(words.lists[0].words, "blue", random).forEach((card, i) => seen[i].add(card.kind));
    }
    expect(seen.every((kinds) => kinds.size === 4)).toBe(true);
  });

  it("deals the same board from the same random numbers", () => {
    expect(dealBoard(words.lists[0].words, "blue", seeded(7))).toEqual(dealBoard(words.lists[0].words, "blue", seeded(7)));
  });

  it("refuses a list too short for a board", () => {
    expect(() => dealBoard(["a", "b", "A"], "blue")).toThrow();
  });
});

describe("guessing", () => {
  it("names what a guess turned up", () => {
    expect(guessOutcome("blue", "blue")).toBe("correct");
    expect(guessOutcome("orange", "blue")).toBe("opponent");
    expect(guessOutcome("neutral", "orange")).toBe("neutral");
    expect(guessOutcome("trap", "orange")).toBe("trap");
  });

  it("allows one guess more than the clue's number", () => {
    expect(guessesAllowed(1)).toBe(2);
    expect(guessesAllowed(2)).toBe(3);
  });

  it("knows the other team", () => {
    expect(otherTeam("blue")).toBe("orange");
    expect(otherTeam("orange")).toBe("blue");
  });
});

describe("winner and wordsLeft", () => {
  const board = dealBoard(words.lists[0].words, "blue", seeded(3));

  it("has no winner on a fresh board", () => {
    expect(winner(board, new Set(), null)).toBeNull();
  });

  it("gives the win to the team that didn't pick the trap", () => {
    expect(winner(board, new Set(), "blue")).toBe("orange");
    expect(winner(board, new Set(), "orange")).toBe("blue");
  });

  it("gives the win to a team once all its words are found", () => {
    expect(winner(board, new Set(indexesOf(board, "blue")), null)).toBe("blue");
    expect(winner(board, new Set(indexesOf(board, "orange")), null)).toBe("orange");
  });

  it("isn't won with one word still face down", () => {
    expect(winner(board, new Set(indexesOf(board, "blue").slice(1)), null)).toBeNull();
  });

  it("counts each team's face-down words", () => {
    const found = new Set(indexesOf(board, "blue").slice(0, 4));
    expect(wordsLeft(board, found, "blue")).toBe(FIRST_TEAM_CARDS - 4);
    expect(wordsLeft(board, found, "orange")).toBe(SECOND_TEAM_CARDS);
  });
});

describe("clueProblem", () => {
  const board: Card[] = [
    { word: "SHARK", kind: "blue" },
    { word: "KEY", kind: "trap" },
    { word: "MOON", kind: "orange" },
    { word: "CHAIR", kind: "neutral" },
    { word: "SHOE", kind: "blue" },
    { word: "BOX", kind: "orange" },
    { word: "GLASS", kind: "neutral" },
  ];
  const none = new Set<number>();

  it.each([
    ["sailor"],
    ["  Sailor "],
    ["rock'n"],
    ["café"],
    ["monkey"],
    // Sharing letters with a board word is fine.
    ["moo"],
    ["air"],
    ["bus"],
  ])("accepts %j", (clue) => {
    expect(clueProblem(clue, board, none)).toBeNull();
  });

  it.each([
    ["", "Type a clue."],
    ["two words", "Just one word."],
    ["r2d2", "Letters only."],
    ["x".repeat(25), "Keep it under 25 letters."],
  ])("rejects %j: %s", (clue, problem) => {
    expect(clueProblem(clue, board, none)).toBe(problem);
  });

  it.each([
    ["shark", "SHARK"],
    ["key", "KEY"],
    ["glass", "GLASS"],
    // Plurals of board words count as the word.
    ["sharks", "SHARK"],
    ["moons", "MOON"],
    ["shoes", "SHOE"],
    ["boxes", "BOX"],
    ["glasses", "GLASS"],
  ])("rejects %j, since %s is on the board", (clue, word) => {
    expect(clueProblem(clue, board, none)).toBe(`${word} is on the board.`);
  });

  it("allows a board word once it's been found", () => {
    expect(clueProblem("shark", board, new Set([0]))).toBeNull();
  });
});
