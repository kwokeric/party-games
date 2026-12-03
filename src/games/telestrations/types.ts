import type { Difficulty, Entry } from "./rules";

export type Player = {
  id: string;
  name: string;
  isHost: boolean;
  connected: boolean;
  ready: boolean;
  submitted: boolean;
};

export type Phase = "lobby" | "playing" | "results";

export type Settings = { roundDurationMs: number; difficulty: Difficulty };

/** This player's turn: what they respond to, and how. */
export type Round = {
  round: number;
  totalRounds: number;
  kind: "draw" | "guess";
  prevEntry: Entry;
  /** Who made prevEntry (the chain's owner for the starting prompt). */
  prevAuthorId: string;
  durationMs: number;
  endsAt: number;
};

/** One step of a finished chain, with who made it. */
export type ChainEntry = Entry & { authorId: string; authorName: string };

export type ServerMessage =
  | { type: "you"; id: string }
  | { type: "players"; phase: Phase; minPlayers: number; maxPlayers: number; settings?: Settings; players: Player[] }
  | ({ type: "round-start" } & Round)
  | { type: "results"; chains: ChainEntry[][] }
  | { type: "lobby" };
