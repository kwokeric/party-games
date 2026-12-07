// Helpers for the unit tests (*.test.ts). Not used by the app itself.

/** A repeatable stand-in for Math.random. */
export function seeded(seed: number) {
  return () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
}
