// Rules shared by the page and the server (party/games/telestrations.ts).

export const MIN_PLAYERS = 4;
export const MAX_PLAYERS = 8;

export const MIN_ROUND_DURATION_MS = 20_000;
export const MAX_ROUND_DURATION_MS = 120_000;
export const DURATION_STEP_MS = 10_000;
export const DEFAULT_ROUND_DURATION_MS = 60_000;

export type Difficulty = "easy" | "hard";
export const DEFAULT_DIFFICULTY: Difficulty = "easy";

// The fixed space every stroke point is normalized into (4:3), so a drawing
// replays at the same proportions on any viewer's screen.
export const NORM_WIDTH = 1000;
export const NORM_HEIGHT = 750;

export type Point = { x: number; y: number };
export type Entry = { type: "text"; text: string } | { type: "drawing"; strokes: Point[][] };

// ---- Shared with the server ------------------------------------------------

// Round r asks the player in seat i to respond to chain (i - r) mod N's
// entry at index r-1, and their response becomes that chain's entry r. This
// is a bijection every round: every chain gets exactly one player, every
// player gets exactly one chain. Chain c starts with seat c's prompt.
export function chainForSeat(seat: number, round: number, seats: number): number {
  return (((seat - round) % seats) + seats) % seats;
}

/** The seat that made entry `entryIndex` of chain `chain` (entry 0 is the chain owner's prompt). */
export function authorSeat(chain: number, entryIndex: number, seats: number): number {
  return (chain + entryIndex) % seats;
}

// Easy: one plain word. Hard: the original "weird two-noun mashup" prompt.
export function pickPrompt(prompts: readonly string[], difficulty: Difficulty, random = Math.random): string {
  const i = Math.floor(random() * prompts.length);
  if (difficulty === "easy") return prompts[i];
  let j = Math.floor(random() * prompts.length);
  while (j === i) j = Math.floor(random() * prompts.length);
  return `${prompts[i]} ${prompts[j]}`;
}

// Generous but bounded, so a malformed or hostile client can't balloon a
// drawing's payload before it gets relayed on to every other player.
export const MAX_STROKES = 500;
export const MAX_POINTS_PER_STROKE = 800;
export const MAX_TOTAL_POINTS = 6000;

const clampTo = (value: number, max: number) => Math.min(max, Math.max(0, value));

// Never trusts the shape of client input: drops anything that isn't a
// finite {x, y} pair, clamps coordinates into the normalized space (so an
// out-of-range point can't break another viewer's render), and caps both
// stroke count and points per stroke.
export function sanitizeStrokes(input: unknown): Point[][] {
  if (!Array.isArray(input)) return [];
  const strokes: Point[][] = [];
  let totalPoints = 0;

  for (const rawStroke of input.slice(0, MAX_STROKES)) {
    if (!Array.isArray(rawStroke)) continue;
    const cleaned: Point[] = [];
    for (const rawPoint of rawStroke.slice(0, MAX_POINTS_PER_STROKE)) {
      if (totalPoints >= MAX_TOTAL_POINTS) break;
      const point = rawPoint as { x?: unknown; y?: unknown } | null;
      if (!point || typeof point.x !== "number" || typeof point.y !== "number") continue;
      if (!Number.isFinite(point.x) || !Number.isFinite(point.y)) continue;
      cleaned.push({ x: clampTo(point.x, NORM_WIDTH), y: clampTo(point.y, NORM_HEIGHT) });
      totalPoints++;
    }
    if (cleaned.length > 0) strokes.push(cleaned);
    if (totalPoints >= MAX_TOTAL_POINTS) break;
  }
  return strokes;
}
