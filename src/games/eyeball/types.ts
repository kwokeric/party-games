import type { Answer, Kind, Settings, Spec } from "./rules";

export type Player = {
  id: string;
  name: string;
  isHost: boolean;
  connected: boolean;
  answered: boolean;
  ready: boolean;
};

export type Phase = "lobby" | "playing" | "reveal" | "final";

export type Round = {
  roundNumber: number;
  maxRounds: number;
  spec: Spec;
  endsAt: number;
  durationMs: number;
  /** This player already answered (they reloaded mid-round). */
  answered: boolean;
};

export type Result = { id: string; name: string; answer: Answer | null; error: number | null; score: number };

export type Reveal = { roundNumber: number; maxRounds: number; spec: Spec; results: Result[] };

export type Standing = { id: string; name: string; avgScore: number; roundScores: number[] };

export type Final = { order: Kind[]; settings?: Settings; standings: Standing[] };

export type ServerMessage =
  | { type: "you"; id: string }
  | { type: "players"; phase: Phase; settings?: Settings; players: Player[] }
  | ({ type: "round-start" } & Round)
  | ({ type: "reveal" } & Reveal)
  | ({ type: "final" } & Final);
