import { describe, expect, it } from "vitest";
import { blockedReason, GAMES, gameUrl, playerRange } from "./games";

const party = (here: number, away = 0) => [
  ...Array.from({ length: here }, () => ({ connected: true })),
  ...Array.from({ length: away }, () => ({ connected: false })),
];
const game = (id: string) => GAMES.find((g) => g.id === id)!;

describe("playerRange", () => {
  it("reads every game's badge", () => {
    for (const g of GAMES) {
      const { min, max } = playerRange(g);
      expect(min).toBeGreaterThan(0);
      expect(max).toBeGreaterThanOrEqual(min);
    }
    expect(playerRange(game("eyeball"))).toEqual({ min: 1, max: Infinity });
    expect(playerRange(game("clue-crew"))).toEqual({ min: 4, max: 10 });
  });
});

describe("blockedReason", () => {
  it("says how many more are needed", () => {
    expect(blockedReason(game("secret-hitler"), party(3))).toBe("Needs 2 more players");
    expect(blockedReason(game("telestrations"), party(3))).toBe("Needs 1 more player");
    expect(blockedReason(game("imposter"), party(3))).toBeNull();
  });
  it("counts a locked phone toward the minimum, but not against the maximum", () => {
    expect(blockedReason(game("telestrations"), party(3, 1))).toBeNull();
    expect(blockedReason(game("telestrations"), party(8, 1))).toBeNull();
    expect(blockedReason(game("telestrations"), party(9))).toBe("Up to 8 players");
  });
});

describe("gameUrl", () => {
  it("carries the room, host and name", () => {
    expect(gameUrl(game("imposter").path, "ABCD", " Zoë & Al ", true)).toBe("/games/imposter/?room=ABCD&host=1&name=ZO%C3%8B%20%26%20AL");
    expect(gameUrl("/games/eyeball/", "ABCD", "", false)).toBe("/games/eyeball/?room=ABCD");
  });
});
