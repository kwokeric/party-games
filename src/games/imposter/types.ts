// What the Imposter server (party/games/imposter.ts) sends.

export type Phase = "lobby" | "reveal" | "voting" | "results";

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

export type Results = {
  tally: { id: string; votes: number }[];
  votedOutId: string | null;
  caught: boolean;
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
