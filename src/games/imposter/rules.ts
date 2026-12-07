// Game rules shared by the Imposter page and its server
// (party/games/imposter.ts), so the two can't disagree.

export const MIN_PLAYERS = 3;
export const MAX_PLAYERS = 12;

/** Roughly one imposter per 3-4 players: 1 for 3-6, 2 for 7-9, 3 for 10-12. */
export function maxImposters(playerCount: number): number {
  return Math.max(1, Math.floor((playerCount - 1) / 3));
}

/** A shuffled copy (Fisher-Yates). `random` is swappable for tests. */
export function shuffle<T>(items: readonly T[], random = Math.random): T[] {
  const arr = items.slice();
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/**
 * A word from the pool that hasn't come up yet, marking it used in `used`.
 * Once every word in the pool has come up, they're all fair game again.
 */
export function pickFreshWord<T extends { word: string }>(pool: readonly T[], used: Set<string>, random = Math.random): T {
  let fresh = pool.filter((w) => !used.has(w.word));
  if (fresh.length === 0) {
    for (const w of pool) used.delete(w.word);
    fresh = pool.slice();
  }
  const pick = fresh[Math.floor(random() * fresh.length)];
  used.add(pick.word);
  return pick;
}

/**
 * Counts the votes for everyone on the roster, most votes first. A tie for
 * the most votes means nobody is voted out — the imposter slips away.
 */
export function tallyVotes(roster: readonly string[], votes: Iterable<string | null | undefined>) {
  const counts = new Map<string, number>(roster.map((id) => [id, 0]));
  for (const vote of votes) {
    if (vote) counts.set(vote, (counts.get(vote) ?? 0) + 1);
  }
  const tally = [...counts].map(([id, votes]) => ({ id, votes })).sort((a, b) => b.votes - a.votes);
  const top = tally[0]?.votes ?? 0;
  const leaders = tally.filter((t) => t.votes === top);
  const votedOutId = top > 0 && leaders.length === 1 ? leaders[0].id : null;
  return { tally, votedOutId };
}
