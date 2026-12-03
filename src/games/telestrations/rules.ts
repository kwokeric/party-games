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
