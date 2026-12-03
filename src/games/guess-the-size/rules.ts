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
