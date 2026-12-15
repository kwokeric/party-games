// Limits the lobby settings and the server share.

export const DEFAULT_MAX_ROUNDS = 5;
export const MIN_ROUNDS = 3;
export const MAX_ROUNDS_LIMIT = 20;

// Timed by default (unlike Guess the Size) since blending into a color
// against a clock is the whole game here, but the host can still turn the
// timer off. `null` means "no timer, wait for everyone to lock in."
export const DEFAULT_ROUND_DURATION_MS: number | null = 15_000;
export const MIN_ROUND_DURATION_MS = 5_000;
export const MAX_ROUND_DURATION_MS = 30_000;
export const DURATION_STEP_MS = 5_000;

export type Hsb = { h: number; s: number; b: number };

// Each player starts each round from their own random color. Starts stay
// clear of very dark or washed-out colors, where the hue slider barely
// shows, and can't be close to the target (a free round) or to another
// player's start.
export const START_SATURATION = { min: 25, max: 95 };
export const START_BRIGHTNESS = { min: 30, max: 95 };
/** The most a start may already score against the target. */
export const MAX_START_SCORE = 75;
/** The most two players' starts may score against each other. */
export const MAX_START_SIMILARITY = 85;

export function randomStartColors(count: number, target: Hsb, random: () => number = Math.random): Hsb[] {
  const between = ({ min, max }: { min: number; max: number }) => min + Math.floor(random() * (max - min + 1));
  const starts: Hsb[] = [];
  for (let i = 0; i < count; i++) {
    let pick: Hsb = { h: 0, s: 0, b: 0 };
    // Only a full table with an unlucky draw runs out of tries; then the
    // last pick is used even if it's a little close to someone else's.
    for (let attempt = 0; attempt < 200; attempt++) {
      pick = { h: Math.floor(random() * 360), s: between(START_SATURATION), b: between(START_BRIGHTNESS) };
      if (scoreColor(pick, target) > MAX_START_SCORE) continue;
      if (starts.some((other) => scoreColor(pick, other) > MAX_START_SIMILARITY)) continue;
      break;
    }
    starts.push(pick);
  }
  return starts;
}

export function hsbToRgb({ h, s, b }: Hsb): [number, number, number] {
  const sat = s / 100;
  const bri = b / 100;
  const k = (n: number) => (n + h / 60) % 6;
  const f = (n: number) => bri - bri * sat * Math.max(0, Math.min(k(n), 4 - k(n), 1));
  return [Math.round(f(5) * 255), Math.round(f(3) * 255), Math.round(f(1) * 255)];
}

export function rgbCss(color: Hsb) {
  const [r, g, b] = hsbToRgb(color);
  return `rgb(${r}, ${g}, ${b})`;
}

// Euclidean distance in RGB space, normalized against the largest possible
// distance (pure black to pure white) and expressed as a 0-100 match — this
// percentage doubles as the round score, same number the results page shows.
const MAX_RGB_DISTANCE = Math.sqrt(3 * 255 * 255);

export function scoreColor(color: Hsb, target: Hsb): number {
  const [r1, g1, b1] = hsbToRgb(color);
  const [r2, g2, b2] = hsbToRgb(target);
  const dist = Math.sqrt((r1 - r2) ** 2 + (g1 - g2) ** 2 + (b1 - b2) ** 2);
  return Math.round(100 * Math.max(0, 1 - dist / MAX_RGB_DISTANCE));
}
