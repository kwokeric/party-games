// Rules shared by the Clue Crew page and its server
// (party/games/clue-crew.ts), so the two can't disagree.
//
// Two teams race to find their own words on a 5x5 grid of word cards. Each
// team has a clue-giver who sees which card belongs to whom and gives
// one-word clues; the rest of the team guesses. Finding all of your team's
// words wins; picking the trap word loses on the spot.

export const MIN_PLAYERS = 4;
export const MAX_PLAYERS = 10;
/** Each team needs a clue-giver and at least one guesser. */
export const MIN_TEAM_SIZE = 2;

export const TEAMS = ["blue", "orange"] as const;
export type Team = (typeof TEAMS)[number];
export type CardKind = Team | "neutral" | "trap";

export const BOARD_COLUMNS = 5;
export const BOARD_SIZE = 25;
/** The team that goes first has one more word to find. */
export const FIRST_TEAM_CARDS = 9;
export const SECOND_TEAM_CARDS = 8;
export const TRAP_CARDS = 1;
export const NEUTRAL_CARDS = BOARD_SIZE - FIRST_TEAM_CARDS - SECOND_TEAM_CARDS - TRAP_CARDS;

// Host-configurable time limit for each step of a turn (giving the clue,
// then guessing); null means no limit (the default).
export const MIN_TURN_DURATION_MS = 30_000;
export const MAX_TURN_DURATION_MS = 180_000;
export const TURN_DURATION_STEP_MS = 30_000;
export const DEFAULT_TURN_DURATION_MS: number | null = null;

export const MAX_CLUE_LENGTH = 24;
/** How many words a clue can point at: 1 up to every word a team can have. */
export const MIN_CLUE_COUNT = 1;
export const MAX_CLUE_COUNT = FIRST_TEAM_CARDS;

export type Card = { word: string; kind: CardKind };

export function otherTeam(team: Team): Team {
  return team === "blue" ? "orange" : "blue";
}

/** A team gets one guess more than the number its clue-giver gave. */
export function guessesAllowed(clueCount: number) {
  return clueCount + 1;
}

/** A shuffled copy (Fisher-Yates). `random` is swappable for tests. */
export function shuffle<T>(items: readonly T[], random = Math.random): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/**
 * A new board: BOARD_SIZE different words from `words`, with the first
 * team's, the second team's, the neutral and the trap cards spread at random.
 */
export function dealBoard(words: readonly string[], firstTeam: Team, random = Math.random): Card[] {
  const unique = [...new Set(words.map((w) => w.trim().toUpperCase()).filter(Boolean))];
  if (unique.length < BOARD_SIZE) throw new Error(`A word list needs at least ${BOARD_SIZE} different words.`);
  const kinds: CardKind[] = [
    ...Array<CardKind>(FIRST_TEAM_CARDS).fill(firstTeam),
    ...Array<CardKind>(SECOND_TEAM_CARDS).fill(otherTeam(firstTeam)),
    ...Array<CardKind>(NEUTRAL_CARDS).fill("neutral"),
    ...Array<CardKind>(TRAP_CARDS).fill("trap"),
  ];
  const picked = shuffle(unique, random).slice(0, BOARD_SIZE);
  const spread = shuffle(kinds, random);
  return picked.map((word, i) => ({ word, kind: spread[i] }));
}

/** How many of `team`'s cards are still face down. */
export function wordsLeft(board: readonly Card[], found: ReadonlySet<number>, team: Team) {
  return board.filter((card, i) => card.kind === team && !found.has(i)).length;
}

/**
 * What happens when `team` picks a card:
 * - "correct": one of theirs; they may keep guessing.
 * - "neutral" or "opponent": their turn ends.
 * - "trap": they lose.
 */
export function guessOutcome(kind: CardKind, team: Team): "correct" | "neutral" | "opponent" | "trap" {
  if (kind === "trap") return "trap";
  if (kind === "neutral") return "neutral";
  return kind === team ? "correct" : "opponent";
}

/**
 * The winning team once the board looks like this, or null if the game
 * goes on. Picking the trap hands the win to the other team; otherwise a
 * team wins as soon as all its words are found (even if the other team
 * found the last one for them).
 */
export function winner(board: readonly Card[], found: ReadonlySet<number>, pickedTrapBy: Team | null): Team | null {
  if (pickedTrapBy) return otherTeam(pickedTrapBy);
  for (const team of TEAMS) {
    if (board.some((card) => card.kind === team) && wordsLeft(board, found, team) === 0) return team;
  }
  return null;
}

// A word as written and with a plural ending taken off, so SHARKS, SHOES
// and BOXES meet SHARK, SHOE and BOX.
function forms(word: string) {
  const out = [word];
  if (word.length > 2 && word.endsWith("S")) out.push(word.slice(0, -1));
  if (word.length > 3 && word.endsWith("ES")) out.push(word.slice(0, -2));
  return out;
}

/**
 * Why a clue can't be given, or null if it's fine. A clue is one word
 * (letters, with ' or - inside), and can't be a word still face down on
 * the board, singular or plural (SHARKS for SHARK). Words that only share
 * letters are fine (AIR with CHAIR on the board).
 */
export function clueProblem(clue: string, board: readonly { word: string }[], found: ReadonlySet<number>): string | null {
  const word = clue.trim().toUpperCase();
  if (!word) return "Type a clue.";
  if (word.length > MAX_CLUE_LENGTH) return `Keep it under ${MAX_CLUE_LENGTH + 1} letters.`;
  if (/\s/.test(word)) return "Just one word.";
  if (!/^\p{L}+(?:['’-]\p{L}+)*$/u.test(word)) return "Letters only.";
  const clueForms = new Set(forms(word));
  const clash = board.find((card, i) => !found.has(i) && forms(card.word).some((f) => clueForms.has(f)));
  if (clash) return `${clash.word} is on the board.`;
  return null;
}
