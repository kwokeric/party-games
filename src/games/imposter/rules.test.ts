import { describe, expect, it } from "vitest";
import { seeded } from "../../shared/testing";
import {
  MAX_PLAYERS,
  MIN_PLAYERS,
  allowedMistakes,
  maxImposters,
  pickFreshWord,
  shuffle,
  standing,
  stillIn,
  tallyVotes,
  type VoteRound,
} from "./rules";
import words from "./words.json";

const tableSizes = Array.from({ length: MAX_PLAYERS - MIN_PLAYERS + 1 }, (_, i) => MIN_PLAYERS + i);

describe("maxImposters", () => {
  it("allows 1 imposter for 3-6 players, 2 for 7-9 and 3 for 10-12", () => {
    expect(tableSizes.map(maxImposters)).toEqual([1, 1, 1, 1, 2, 2, 2, 3, 3, 3]);
  });

  it("always leaves the imposters well outnumbered", () => {
    expect(tableSizes.filter((n) => maxImposters(n) * 3 > n)).toEqual([]);
  });
});

describe("word lists", () => {
  it("have unique category ids", () => {
    const ids = words.categories.map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  describe.each(words.categories)("$name", (category) => {
    it("has no duplicate words", () => {
      const lower = category.words.map((w) => w.word.toLowerCase());
      expect(lower.filter((w, i) => lower.indexOf(w) !== i)).toEqual([]);
    });

    // The hint goes to the imposter, so it can't just be the word.
    it("has a hint for every word that doesn't give it away", () => {
      const bad = category.words.filter(
        (w) => !w.word.trim() || !w.hint.trim() || w.hint.toLowerCase().includes(w.word.toLowerCase())
      );
      expect(bad).toEqual([]);
    });

    it("has enough words for a few games", () => {
      expect(category.words.length).toBeGreaterThanOrEqual(10);
    });
  });
});

describe("shuffle", () => {
  it("keeps every item and leaves the original alone", () => {
    const items = ["a", "b", "c", "d", "e"];
    const shuffled = shuffle(items, seeded(1));
    expect([...shuffled].sort()).toEqual(items);
    expect(items).toEqual(["a", "b", "c", "d", "e"]);
  });

  it("can put any item first", () => {
    const random = seeded(2);
    const firsts = new Set(Array.from({ length: 200 }, () => shuffle(["a", "b", "c", "d"], random)[0]));
    expect(firsts.size).toBe(4);
  });
});

describe("pickFreshWord", () => {
  const pool = ["Pizza", "Sushi", "Tacos", "Curry"].map((word) => ({ word, hint: "food" }));

  it("doesn't repeat a word until the whole pool has come up", () => {
    const used = new Set<string>();
    const random = seeded(3);
    const firstLap = pool.map(() => pickFreshWord(pool, used, random).word);
    expect([...firstLap].sort()).toEqual(["Curry", "Pizza", "Sushi", "Tacos"]);
  });

  it("starts over once every word has come up", () => {
    const used = new Set(pool.map((w) => w.word));
    const pick = pickFreshWord(pool, used, seeded(4));
    expect(pool).toContainEqual(pick);
    expect([...used]).toEqual([pick.word]);
  });

  it("skips words used in another pool", () => {
    const used = new Set(["Pizza", "Sushi", "Tacos", "Bagel"]);
    expect(pickFreshWord(pool, used, seeded(5)).word).toBe("Curry");
    expect(used.has("Bagel")).toBe(true);
  });
});

describe("tallyVotes", () => {
  const roster = ["ana", "ben", "cy", "dee"];

  it("votes out the player with the most votes", () => {
    const { tally, votedOutId } = tallyVotes(roster, ["ben", "ben", "cy", "ben"]);
    expect(votedOutId).toBe("ben");
    expect(tally[0]).toEqual({ id: "ben", votes: 3 });
  });

  it("lists everyone, most votes first, including players nobody picked", () => {
    const { tally } = tallyVotes(roster, ["cy", "ben", "cy", null]);
    expect(tally.map((t) => t.votes)).toEqual([2, 1, 0, 0]);
    expect(tally.map((t) => t.id).sort()).toEqual([...roster].sort());
  });

  it("votes nobody out on a tie for the most votes", () => {
    expect(tallyVotes(roster, ["ben", "ana", "ben", "ana"]).votedOutId).toBeNull();
  });

  it("votes nobody out when nobody voted", () => {
    expect(tallyVotes(roster, [null, undefined, null, null]).votedOutId).toBeNull();
  });
});

describe("standing", () => {
  const vote = (outId: string | null, wasImposter = false): VoteRound => ({ tally: [], outId, wasImposter });

  it("decides a one-imposter game on the first vote", () => {
    expect(standing([vote("ana", true)], 1)).toBe("crew-wins");
    expect(standing([vote("ana")], 1)).toBe("imposters-win");
    expect(standing([vote(null)], 1)).toBe("imposters-win");
  });

  it("needs every imposter caught", () => {
    expect(standing([vote("ana", true)], 2)).toBe("undecided");
    expect(standing([vote("ana", true), vote("ben", true)], 2)).toBe("crew-wins");
  });

  it("forgives one wrong vote or tie with several imposters, but not two", () => {
    expect(standing([vote("ana")], 2)).toBe("undecided");
    expect(standing([vote(null)], 3)).toBe("undecided");
    expect(standing([vote("ana"), vote("ben", true), vote("cy", true)], 2)).toBe("crew-wins");
    expect(standing([vote(null), vote("ben", true), vote("cy")], 2)).toBe("imposters-win");
  });

  it("ends before the imposters could match the crew in numbers", () => {
    for (const n of tableSizes) {
      const imposters = maxImposters(n);
      expect(n - imposters - allowedMistakes(imposters)).toBeGreaterThan(imposters);
    }
  });
});

describe("stillIn", () => {
  it("drops everyone voted out, and nobody on a tie", () => {
    const history = [
      { tally: [], outId: "ben", wasImposter: false },
      { tally: [], outId: null, wasImposter: false },
    ];
    expect(stillIn(["ana", "ben", "cy"], history)).toEqual(["ana", "cy"]);
  });
});
