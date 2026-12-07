// Rules shared by the page and the server (party/games/hues-and-clues.ts).
// Colors are never sent over the wire, only {col, row}: every client and
// the server derive the same color from the same cell.

export const MIN_PLAYERS = 3;
export const MAX_PLAYERS = 8;

export const COLS = 26;
export const ROWS = 16;

// Per-guesser turn timer, host-configurable; null means no limit (the default).
export const MIN_GUESS_DURATION_MS = 15_000;
export const MAX_GUESS_DURATION_MS = 60_000;
export const GUESS_DURATION_STEP_MS = 15_000;
export const DEFAULT_GUESS_DURATION_MS: number | null = null;

export const MAX_CLUE_LENGTH = 24;

export type Cell = { col: number; row: number };

export function chebyshevDistance(a: Cell, b: Cell) {
  return Math.max(Math.abs(a.col - b.col), Math.abs(a.row - b.row));
}

// Coordinates normalized per axis to -1..1 around the board's center.
function normalized({ col, row }: Cell) {
  return { nx: (col - (COLS - 1) / 2) / ((COLS - 1) / 2), ny: (row - (ROWS - 1) / 2) / ((ROWS - 1) / 2) };
}

/** The angle around the board's center: 0° = red at the top, increasing clockwise. */
export function hueOf(cell: Cell) {
  const { nx, ny } = normalized(cell);
  return ((Math.atan2(ny, nx) * 180) / Math.PI + 90 + 360) % 360;
}

// A color wheel stretched over the rectangle: hue goes around the center
// (red at the top, then clockwise through the rainbow), and lightness falls
// off with distance from the center — pale in the middle, deep at the edges.
// Saturation is kept moderate so the board reads as natural, real-world
// colors (leaves, brick, sky) rather than neon.
export function cellColor(cell: Cell) {
  const { nx, ny } = normalized(cell);
  const dist = Math.min(1, Math.hypot(nx, ny) / Math.SQRT2);
  const light = 86 - dist * 60;
  return `hsl(${hueOf(cell).toFixed(0)}, 58%, ${light.toFixed(0)}%)`;
}

// ---- Shared with the server ------------------------------------------------

/** Points for a final guess this many cells (Chebyshev) from the target. */
export function pointsForDistance(distance: number): number {
  if (distance === 0) return 3;
  if (distance === 1) return 2;
  if (distance === 2) return 1;
  return 0;
}

export function randomCell(random = Math.random): Cell {
  return { col: Math.floor(random() * COLS), row: Math.floor(random() * ROWS) };
}

export const CARD_OPTIONS_COUNT = 4;

// One card per equal slice of the color wheel (starting at a random
// angle), keeping clear of each slice's edges, so the clue-giver never
// gets two cards from the same color family (e.g. two reds).
export const CARD_HUE_MARGIN = 15;

/** The clue-giver's cards to choose a target from. `random` is swappable for tests. */
export function pickCardOptions(random = Math.random): Cell[] {
  const sliceSize = 360 / CARD_OPTIONS_COUNT;
  const offset = random() * 360;
  const options: Cell[] = [];
  for (let i = 0; i < CARD_OPTIONS_COUNT; i++) {
    const start = offset + i * sliceSize + CARD_HUE_MARGIN;
    const width = sliceSize - 2 * CARD_HUE_MARGIN;
    let candidate = randomCell(random);
    for (let attempt = 0; attempt < 500; attempt++) {
      const intoSlice = (hueOf(candidate) - start + 720) % 360;
      if (intoSlice <= width) break;
      candidate = randomCell(random);
    }
    options.push(candidate);
  }
  // Shuffle so the cards don't always run around the wheel in order.
  for (let i = options.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [options[i], options[j]] = [options[j], options[i]];
  }
  return options;
}

// Takes the first `maxWords` whitespace-separated tokens rather than
// rejecting the submission outright — same philosophy as Telestrations'
// text sanitizing, never block the game over a formatting slip.
export function sanitizeClue(input: unknown, maxWords: number): string {
  const text = typeof input === "string" ? input.trim() : "";
  const words = text.split(/\s+/).filter(Boolean).slice(0, maxWords);
  return words.join(" ").slice(0, MAX_CLUE_LENGTH) || "(no clue)";
}

export function isValidCell(value: unknown): value is Cell {
  if (!value || typeof value !== "object") return false;
  const c = value as { col?: unknown; row?: unknown };
  return (
    typeof c.col === "number" &&
    typeof c.row === "number" &&
    Number.isInteger(c.col) &&
    Number.isInteger(c.row) &&
    c.col >= 0 &&
    c.col < COLS &&
    c.row >= 0 &&
    c.row < ROWS
  );
}
