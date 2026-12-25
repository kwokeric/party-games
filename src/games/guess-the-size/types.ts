import type { Difficulty } from "./rules";

export type Axis = "width" | "height";

/** An object as the client sees it. The true size of object B is withheld until the reveal. */
export type GameObject = {
  id: string;
  name: string;
  svg: string;
  axis: Axis;
  length_m?: number;
};

export type Player = {
  id: string;
  name: string;
  isHost: boolean;
  connected: boolean;
  hasGuessed: boolean;
  ready: boolean;
};

export type Settings = { maxRounds: number; roundDurationMs: number | null; difficulty: Difficulty };

export type Phase = "lobby" | "guessing" | "reveal" | "final";

export type Round = {
  roundNumber: number;
  maxRounds: number;
  objectA: GameObject & { length_m: number };
  objectB: GameObject;
  durationMs: number | null;
  endsAt: number | null;
  difficulty: Difficulty;
  /** This player's own slider and lock, sent when they reconnect mid-round. */
  myGuess?: number | null;
  locked?: boolean;
};

export type Guess = { id: string; name: string; guess_m: number | null; score: number };

export type Reveal = {
  roundNumber: number;
  maxRounds: number;
  objectBTrueLength_m: number;
  guesses: Guess[];
  /**
   * Where this player left the slider when the reveal came in, shown for
   * someone the server has no guess from.
   */
  sliderGuess: number;
};

export type Standing = { id: string; name: string; avgScore: number };

export type Final = { maxRounds: number; standings: Standing[] };

export type ServerMessage =
  | { type: "you"; id: string }
  | { type: "players"; phase: Phase; settings?: Settings; players: Player[] }
  | ({ type: "round-start" } & Round)
  | { type: "reveal"; roundNumber: number; maxRounds: number; objectBTrueLength_m: number; guesses: Guess[] }
  | ({ type: "final" } & Final);
