import type { Cell } from "./rules";

export type Player = {
  id: string;
  name: string;
  isHost: boolean;
  connected: boolean;
  ready: boolean;
  score: number;
};

export type Phase = "lobby" | "turn" | "guessing" | "clue2" | "reveal" | "final";

export type Settings = { guessDurationMs: number | null };

export type Pin = Cell & { id: string; name: string };

/** A round's first step: the clue-giver picks a color and gives the first clue. */
export type Turn = {
  round: number;
  totalRounds: number;
  clueGiverId: string;
  clueGiverName: string;
  isClueGiver: boolean;
  /** The clue-giver's four cards (only sent to them). */
  cardOptions?: Cell[];
  /** The card the clue-giver already picked, after a refresh. */
  pickedIndex?: number;
  durationMs: number;
  endsAt: number;
};

/** The clue-giver gives a second clue, with everyone's first guesses on the board. */
export type Clue2 = {
  round: number;
  totalRounds: number;
  isClueGiver: boolean;
  clue1: string;
  /** The clue-giver's own color; only they get it. */
  target?: Cell | null;
  round1Pins: Pin[];
  durationMs: number;
  endsAt: number;
};

/** One guesser's turn. */
export type GuessTurn = {
  round: number;
  totalRounds: number;
  guessRound: 1 | 2;
  order: { id: string; name: string }[];
  turnIndex: number;
  guesserId: string | null;
  clue1: string;
  clue2: string;
  round1Pins: Pin[];
  round2Pins: Pin[];
  /** null: no limit. */
  durationMs: number | null;
  endsAt: number | null;
};

export type Result = {
  id: string;
  name: string;
  col: number | null;
  row: number | null;
  distance: number | null;
  points: number;
  isClueGiver?: boolean;
};

export type Reveal = {
  round: number;
  totalRounds: number;
  target: Cell | null;
  clue1: string;
  clue2: string;
  clueGiverName: string;
  round1Pins: Pin[];
  results: Result[];
};

export type Standing = { id: string; name: string; score: number };

export type ServerMessage =
  | { type: "you"; id: string }
  | {
      type: "players";
      phase: Phase;
      minPlayers: number;
      maxPlayers: number;
      settings?: Settings;
      clueGiverId: string | null;
      players: Player[];
    }
  | ({ type: "turn-start" } & Turn)
  | ({ type: "clue2-start" } & Clue2)
  | ({ type: "guess-turn" } & GuessTurn)
  | ({ type: "reveal" } & Reveal)
  | { type: "final"; standings: Standing[] }
  | { type: "lobby" };
