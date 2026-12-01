import type { Player, Policy } from "./types";

// The board, nomination, voting and legislative session are a mockup that
// runs on this one device only: none of it is sent over the socket yet. A
// "viewing as" picker stands in for "each player looks at their own phone",
// the same way the role reveal started out before it was wired up for real.

export type WinResult = { winner: "liberal" | "fascist"; reason: string };

export type Board = {
  liberalPolicies: number;
  fascistPolicies: number;
  /** Failed elections in a row; 3 enacts the top policy (chaos). */
  tracker: number;
  round: number;
  presidentIdx: number;
  chancellorId: string | null;
  lastPresidentId: string | null;
  lastChancellorId: string | null;
  votes: Record<string, "ja" | "nein">;
  /** Whose phone the demo is pretending to be. */
  viewerId: string | null;
  presidentCards: Policy[] | null;
  presidentSelectedIndices: number[];
  chancellorCards: Policy[] | null;
  /** Index of the card the Chancellor picked to enact. */
  chancellorPickIdx: number | null;
  enactedPolicy: Policy | null;
  isChaos: boolean;
  winResult: WinResult | null;
};

export function newBoard(players: Player[]): Board {
  return {
    liberalPolicies: 0,
    fascistPolicies: 0,
    tracker: 0,
    round: 1,
    presidentIdx: 0,
    chancellorId: null,
    lastPresidentId: null,
    lastChancellorId: null,
    votes: {},
    viewerId: players[0]?.id ?? null,
    presidentCards: null,
    presidentSelectedIndices: [],
    chancellorCards: null,
    chancellorPickIdx: null,
    enactedPolicy: null,
    isChaos: false,
    winResult: null,
  };
}

export function checkWinCondition(board: Board): WinResult | null {
  if (board.liberalPolicies >= 5) return { winner: "liberal", reason: "5 Liberal policies were enacted." };
  if (board.fascistPolicies >= 6) return { winner: "fascist", reason: "6 Fascist policies were enacted." };
  return null;
}

// A simplified policy deck: each draw is independently weighted to match
// the real deck's 6-liberal/11-fascist ratio, rather than tracking an
// actual shrinking/reshuffling deck. Good enough for reviewing the UI.
export function drawPolicies(count: number): Policy[] {
  return Array.from({ length: count }, () => (Math.random() < 11 / 17 ? "fascist" : "liberal"));
}

export function currentPresident(board: Board | null, players: Player[]): Player | null {
  if (!board || players.length === 0) return null;
  return players[board.presidentIdx % players.length];
}

// The previously elected President and Chancellor are both term-limited
// out of the next nomination.
export function isEligibleNominee(board: Board, players: Player[], id: string) {
  const president = currentPresident(board, players);
  return id !== president?.id && id !== board.lastChancellorId && id !== board.lastPresidentId;
}

/** Moves the presidency to the next player and starts a new round. */
export function nextRound(board: Board, players: Player[]): Board {
  return { ...board, presidentIdx: (board.presidentIdx + 1) % Math.max(1, players.length), round: board.round + 1 };
}

export function voteCounts(board: Board) {
  const votes = Object.values(board.votes);
  const ja = votes.filter((v) => v === "ja").length;
  const nein = votes.filter((v) => v === "nein").length;
  return { ja, nein, passed: ja > nein };
}

/** A fresh legislative session: the President draws three policies. */
export function startSession(board: Board): Board {
  return {
    ...board,
    presidentCards: drawPolicies(3),
    presidentSelectedIndices: [],
    chancellorCards: null,
    chancellorPickIdx: null,
    enactedPolicy: null,
    isChaos: false,
  };
}
