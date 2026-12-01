// Game rules shared by the Imposter page and its server
// (party/games/imposter.ts), so the two can't disagree.

export const MIN_PLAYERS = 3;
export const MAX_PLAYERS = 12;

/** Roughly one imposter per 3-4 players: 1 for 3-6, 2 for 7-9, 3 for 10-12. */
export function maxImposters(playerCount: number): number {
  return Math.max(1, Math.floor((playerCount - 1) / 3));
}
