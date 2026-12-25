// Limits the lobby settings and the server share.

export const DEFAULT_MAX_ROUNDS = 5;
export const MIN_ROUNDS = 3;
export const MAX_ROUNDS_LIMIT = 20;

// No timer by default: dragging to resize takes real thought, so a clock
// only kicks in if the host turns it on. `null` means "no timer, wait for
// everyone to submit."
export const DEFAULT_ROUND_DURATION_MS: number | null = null;
export const MIN_ROUND_DURATION_MS = 10_000;
export const MAX_ROUND_DURATION_MS = 120_000;
export const DURATION_STEP_MS = 10_000;

// Hardcore hides every size in meters while guessing, so the reference
// object is all there is to go on. Scoring is the same for both.
export type Difficulty = "normal" | "hardcore";
export const DIFFICULTIES: Difficulty[] = ["normal", "hardcore"];
export const DIFFICULTY_TITLES: Record<Difficulty, string> = { normal: "Normal", hardcore: "Hardcore" };
export const DEFAULT_DIFFICULTY: Difficulty = "normal";

// Max/min allowed size ratio between the two objects in a round. Keeping a
// floor as well as the 5x ceiling avoids pairing two objects so close in
// size that there's nothing interesting to guess.
export const MAX_RATIO = 5;
export const MIN_RATIO = 1.3;

export type SizedObject = { id: string; category: string; length_m: number };

export function isValidPair(a: SizedObject, b: SizedObject): boolean {
  if (a.id === b.id) return false;
  const ratio = Math.max(a.length_m, b.length_m) / Math.min(a.length_m, b.length_m);
  return ratio >= MIN_RATIO && ratio <= MAX_RATIO;
}

/** Two objects for a round, in random order. `random` is swappable for tests. */
export function pickRound<T extends SizedObject>(objects: readonly T[], random = Math.random): { objectA: T; objectB: T } {
  const pick = () => objects[Math.floor(random() * objects.length)];
  const ordered = (a: T, b: T) => (random() < 0.5 ? { objectA: a, objectB: b } : { objectA: b, objectB: a });
  // With animals making up nearly a third of the library, pure random pairing
  // skews heavily toward animal-vs-animal. Biasing toward different
  // categories first (falling back to same-category if that can't be
  // satisfied) keeps rounds varied — a car next to an animal, a landmark next
  // to a snack, etc. — without ever blocking a round from starting.
  for (let attempt = 0; attempt < 150; attempt++) {
    const a = pick();
    const b = pick();
    if (a.category !== b.category && isValidPair(a, b)) return ordered(a, b);
  }
  for (let attempt = 0; attempt < 100; attempt++) {
    const a = pick();
    const b = pick();
    if (isValidPair(a, b)) return ordered(a, b);
  }
  // Extremely unlikely fallback given the current object set.
  return { objectA: objects[0], objectB: objects[1] };
}

/** 100 for the exact size, falling to 0 at MAX_RATIO times too big or too small. */
export function scoreGuess(guess: number, trueLength: number): number {
  const logRatio = Math.abs(Math.log(guess / trueLength));
  const logCap = Math.log(MAX_RATIO);
  return Math.round(100 * Math.max(0, 1 - logRatio / logCap));
}
