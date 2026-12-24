// What the Imposter server (party/games/imposter.ts) sends.

import type { VoteRound } from "./rules";

export type Phase = "lobby" | "reveal" | "voting" | "verdict" | "results";

export type Player = {
  id: string;
  name: string;
  isHost: boolean;
  connected: boolean;
  ready: boolean;
  seen: boolean;
  voted: boolean;
};

export type Settings = {
  imposterCount: number;
  imposterHint: boolean;
  showCategory: boolean;
  categories: string[];
};

export type Category = { id: string; name: string };

/** Everything in a "players" message: the room's shared state. */
export type RoomState = {
  phase: Phase;
  minPlayers: number;
  maxPlayers: number;
  settings: Settings;
  categories: Category[];
  /** Who was dealt into the current round, in deal order. */
  roster: string[];
  /** How many imposters were dealt this round (never who). */
  imposterCount: number;
  /** The finished votes this round, oldest first. */
  history: VoteRound[];
  /** Who gives the first clue before the current vote. */
  starterId: string | null;
  /** Whose phone moves the game on from a verdict: the host, if they're playing. */
  runnerId: string | null;
  /** Who this player voted for; votes are secret until results. */
  myVote: string | null;
  players: Player[];
};

/** This player's private deal for the round. */
export type Deal = {
  isImposter: boolean;
  word: string | null;
  hint: string | null;
  category: string | null;
  firstPlayerId: string;
};

export type Outcome = "caught" | "guessed" | "escaped";

export type Results = {
  /** All caught, a caught imposter guessed the word, or the crew ran out of mistakes. */
  outcome: Outcome;
  imposterIds: string[];
  word: string;
  hint: string;
  category: string;
};

export type ServerMessage =
  | { type: "you"; id: string }
  | ({ type: "players" } & RoomState)
  | ({ type: "word" } & Deal)
  | ({ type: "results" } & Results);
