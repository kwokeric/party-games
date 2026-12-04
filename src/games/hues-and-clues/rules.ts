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
