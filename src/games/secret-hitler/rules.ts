// Shared by the Secret Hitler page and its server
// (party/games/secret-hitler.ts), so the two can't disagree.

export const MIN_PLAYERS = 5;
export const MAX_PLAYERS = 10;

export type Role = "liberal" | "fascist" | "hitler";

// Fascist count here excludes Hitler. hitlerKnowsTeam mirrors the real
// game's rule: in a 5-6 player game there's only one other fascist to hide,
// so Hitler is told the team; in 7+ player games Hitler stays in the dark,
// same as the liberals.
export const ROLE_TABLE: Record<number, { liberal: number; fascist: number; hitlerKnowsTeam: boolean }> = {
  5: { liberal: 3, fascist: 1, hitlerKnowsTeam: true },
  6: { liberal: 4, fascist: 1, hitlerKnowsTeam: true },
  7: { liberal: 4, fascist: 2, hitlerKnowsTeam: false },
  8: { liberal: 5, fascist: 2, hitlerKnowsTeam: false },
  9: { liberal: 5, fascist: 3, hitlerKnowsTeam: false },
  10: { liberal: 6, fascist: 3, hitlerKnowsTeam: false },
};

/** A shuffled copy (Fisher-Yates). `random` is swappable for tests. */
export function shuffle<T>(items: readonly T[], random = Math.random): T[] {
  const arr = items.slice();
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/** Each player's secret role, or null for an unsupported headcount. */
export function dealRoles(playerIds: readonly string[], random = Math.random): Map<string, Role> | null {
  const table = ROLE_TABLE[playerIds.length];
  if (!table) return null;
  const order = shuffle(playerIds, random);
  const roles: Role[] = ["hitler", ...Array<Role>(table.fascist).fill("fascist"), ...Array<Role>(table.liberal).fill("liberal")];
  return new Map(order.map((id, i) => [id, roles[i]]));
}
