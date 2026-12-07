import { describe, expect, it } from "vitest";
import { seeded } from "../../shared/testing";
import { MAX_PLAYERS, MIN_PLAYERS, ROLE_TABLE, dealRoles, type Role } from "./rules";

const tableSizes = Array.from({ length: MAX_PLAYERS - MIN_PLAYERS + 1 }, (_, i) => MIN_PLAYERS + i);
const ids = (n: number) => Array.from({ length: n }, (_, i) => `p${i}`);
const countOf = (roles: Map<string, Role>, role: Role) => [...roles.values()].filter((r) => r === role).length;

describe("ROLE_TABLE", () => {
  it("covers every allowed headcount and no others", () => {
    expect(Object.keys(ROLE_TABLE).map(Number)).toEqual(tableSizes);
  });

  it.each(tableSizes)("gives %i players a role each, with liberals in the majority", (n) => {
    const { liberal, fascist } = ROLE_TABLE[n];
    expect(liberal + fascist + 1).toBe(n);
    expect(liberal).toBeGreaterThan(fascist + 1);
  });

  it("tells Hitler the team only in 5 and 6 player games", () => {
    expect(tableSizes.filter((n) => ROLE_TABLE[n].hitlerKnowsTeam)).toEqual([5, 6]);
  });
});

describe("dealRoles", () => {
  it.each(tableSizes)("deals %i players one Hitler and the right fascists and liberals", (n) => {
    const random = seeded(n);
    for (let deal = 0; deal < 100; deal++) {
      const roles = dealRoles(ids(n), random)!;
      expect([...roles.keys()].sort()).toEqual(ids(n).sort());
      expect(countOf(roles, "hitler")).toBe(1);
      expect(countOf(roles, "fascist")).toBe(ROLE_TABLE[n].fascist);
      expect(countOf(roles, "liberal")).toBe(ROLE_TABLE[n].liberal);
    }
  });

  it("can make anyone Hitler", () => {
    const random = seeded(9);
    const hitlers = new Set<string>();
    for (let deal = 0; deal < 300; deal++) {
      const roles = dealRoles(ids(7), random)!;
      hitlers.add([...roles].find(([, r]) => r === "hitler")![0]);
    }
    expect(hitlers.size).toBe(7);
  });

  it("refuses too few or too many players", () => {
    expect(dealRoles(ids(MIN_PLAYERS - 1))).toBeNull();
    expect(dealRoles(ids(MAX_PLAYERS + 1))).toBeNull();
  });
});
