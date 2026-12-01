// What the Secret Hitler server (party/games/secret-hitler.ts) sends.

export type Phase = "lobby" | "reveal" | "table";
export type Role = "liberal" | "fascist" | "hitler";
export type Policy = "liberal" | "fascist";

export type Player = {
  id: string;
  name: string;
  isHost: boolean;
  connected: boolean;
  ready: boolean;
};

/** This player's secret role, sent only over their own socket. */
export type RoleDeal = {
  role: Role;
  /** The fascists this player gets to know about (empty for liberals). */
  teammates: { name: string; role: Role }[];
  /** Hitler in a big game: told nothing about their team. */
  hidden: boolean;
};

export type ServerMessage =
  | { type: "you"; id: string }
  | { type: "players"; phase: Phase; players: Player[] }
  | ({ type: "role" } & RoleDeal)
  | { type: "table" }
  | { type: "lobby" }
  | { type: "hitler-check-result"; chancellorId: string; isHitler: boolean };

export type View =
  | "lobby"
  | "role"
  | "table"
  | "board"
  | "nominate"
  | "vote"
  | "vote-status"
  | "vote-reveal"
  | "president-cards"
  | "chancellor-cards"
  | "policy-reveal";
