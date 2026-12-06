import type { CardKind, Team } from "./rules";

// The messages party/games/clue-crew.ts sends.

export type Phase = "lobby" | "clue" | "guessing" | "over";

export type Player = {
  id: string;
  name: string;
  isHost: boolean;
  connected: boolean;
  team: Team;
};

export type Settings = {
  /** Per step of a turn (the clue, then guessing); null means no limit. */
  turnDurationMs: number | null;
  wordList: string;
};

export type WordListOption = { id: string; name: string };

/** Everyone gets the same one. */
export type Room = {
  phase: Phase;
  minPlayers: number;
  maxPlayers: number;
  settings: Settings;
  wordLists: WordListOption[];
  clueGivers: Record<Team, string | null>;
  /** Why the host can't start yet; null when the teams are ready. */
  startProblem: string | null;
  players: Player[];
};

/** A card as this player may see it: `kind` is null while it's secret to them. */
export type BoardCard = { word: string; found: boolean; kind: CardKind | null };

export type Clue = { team: Team; word: string; count: number; by: string };

export type Pick = {
  index: number;
  by: string;
  team: Team;
  outcome: "correct" | "neutral" | "opponent" | "trap";
};

/** The game, as this player may see it. */
export type Game = {
  phase: Exclude<Phase, "lobby">;
  firstTeam: Team;
  currentTeam: Team;
  board: BoardCard[];
  wordsLeft: Record<Team, number>;
  clue: Clue | null;
  clueHistory: Clue[];
  guessesLeft: number;
  guessesMade: number;
  /** Each guesser's suggested card, by player id. */
  suggestions: Record<string, number>;
  lastPick: Pick | null;
  winner: Team | null;
  endedByTrap: boolean;
  endsAt: number | null;
  durationMs: number | null;
};

export type ServerMessage =
  | { type: "you"; id: string }
  | ({ type: "players" } & Room)
  | ({ type: "game" } & Game);
