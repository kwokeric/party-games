import type { TournamentSettings } from "../../shared/TournamentSettings";
import type { Hsb } from "./rules";

export type Player = {
  id: string;
  name: string;
  isHost: boolean;
  connected: boolean;
  locked: boolean;
  ready: boolean;
};

export type Phase = "lobby" | "playing" | "reveal" | "final";

export type Target = Hsb & { name: string };

export type Round = {
  roundNumber: number;
  maxRounds: number;
  target: Target;
  durationMs: number | null;
  endsAt: number | null;
};

export type Result = Hsb & { id: string; name: string; score: number };

export type Reveal = { roundNumber: number; maxRounds: number; target: Target; results: Result[] };

export type Standing = { id: string; name: string; avgScore: number; roundScores: (number | null)[] };

export type Final = { maxRounds: number; standings: Standing[] };

export type ServerMessage =
  | { type: "you"; id: string }
  | { type: "players"; phase: Phase; settings?: TournamentSettings; players: Player[] }
  | ({ type: "round-start" } & Round)
  | ({ type: "reveal" } & Reveal)
  | ({ type: "final" } & Final);
