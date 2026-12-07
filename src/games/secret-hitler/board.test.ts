import { afterEach, describe, expect, it, vi } from "vitest";
import { seeded } from "../../shared/testing";
import {
  checkWinCondition,
  currentPresident,
  drawPolicies,
  isEligibleNominee,
  newBoard,
  nextRound,
  startSession,
  voteCounts,
  type Board,
} from "./board";
import type { Player } from "./types";

// The board screens are a one-device mockup for now (see board.ts), but
// their rules should still match the real game's.

const players: Player[] = ["Ana", "Ben", "Cy", "Dee", "Eve"].map((name) => ({
  id: name.toLowerCase(),
  name,
  isHost: name === "Ana",
  connected: true,
  ready: true,
}));
const fresh = () => newBoard(players);

afterEach(() => {
  vi.restoreAllMocks();
});

describe("newBoard", () => {
  it("starts with empty tracks and the first player as President", () => {
    const board = fresh();
    expect([board.liberalPolicies, board.fascistPolicies, board.tracker, board.round]).toEqual([0, 0, 0, 1]);
    expect(currentPresident(board, players)?.name).toBe("Ana");
    expect(checkWinCondition(board)).toBeNull();
  });
});

describe("checkWinCondition", () => {
  const withPolicies = (liberalPolicies: number, fascistPolicies: number): Board => ({ ...fresh(), liberalPolicies, fascistPolicies });

  it("is won by 5 liberal or 6 fascist policies", () => {
    expect(checkWinCondition(withPolicies(5, 0))?.winner).toBe("liberal");
    expect(checkWinCondition(withPolicies(0, 6))?.winner).toBe("fascist");
  });

  it("isn't won one policy short", () => {
    expect(checkWinCondition(withPolicies(4, 5))).toBeNull();
  });
});

describe("presidency and nominations", () => {
  it("passes the presidency around the table and back to the start", () => {
    let board = fresh();
    const order = [];
    for (let i = 0; i < 6; i++) {
      order.push(currentPresident(board, players)?.name);
      board = nextRound(board, players);
    }
    expect(order).toEqual(["Ana", "Ben", "Cy", "Dee", "Eve", "Ana"]);
    expect(board.round).toBe(7);
  });

  it("has no President without a board or players", () => {
    expect(currentPresident(null, players)).toBeNull();
    expect(currentPresident(fresh(), [])).toBeNull();
  });

  it("term-limits the President and the last elected pair", () => {
    const board = { ...fresh(), presidentIdx: 2, lastPresidentId: "ana", lastChancellorId: "ben" };
    const eligible = players.filter((p) => isEligibleNominee(board, players, p.id)).map((p) => p.name);
    expect(eligible).toEqual(["Dee", "Eve"]);
  });
});

describe("voteCounts", () => {
  const withVotes = (votes: Board["votes"]) => ({ ...fresh(), votes });

  it("passes with more Ja than Nein", () => {
    expect(voteCounts(withVotes({ ana: "ja", ben: "ja", cy: "nein" }))).toEqual({ ja: 2, nein: 1, passed: true });
  });

  it("fails on a tie", () => {
    expect(voteCounts(withVotes({ ana: "ja", ben: "nein" })).passed).toBe(false);
  });

  it("fails with no votes", () => {
    expect(voteCounts(withVotes({})).passed).toBe(false);
  });
});

describe("policies", () => {
  it("are fascist about 11 times in 17, like the real deck", () => {
    vi.spyOn(Math, "random").mockImplementation(seeded(5));
    const draws = drawPolicies(17_000);
    const fascist = draws.filter((p) => p === "fascist").length;
    expect(fascist / draws.length).toBeCloseTo(11 / 17, 1);
  });

  it("starts a session with the President holding three cards", () => {
    const board = startSession({ ...fresh(), enactedPolicy: "liberal", isChaos: true, presidentSelectedIndices: [1] });
    expect(board.presidentCards).toHaveLength(3);
    expect(board.presidentSelectedIndices).toEqual([]);
    expect([board.chancellorCards, board.enactedPolicy, board.isChaos]).toEqual([null, null, false]);
  });
});
