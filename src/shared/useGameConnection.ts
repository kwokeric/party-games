import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { connectGame, type Connection, type ConnectionStatus } from "./connection";
import { GAMES, gameUrl } from "./games";
import { isHostUrl, pid, playerName, room } from "./room";

export type { ConnectionStatus };

export type GameConnection = {
  /** The room code from the URL, or null if there isn't one. */
  room: string | null;
  status: ConnectionStatus;
  /**
   * Sends a message to the game server. Messages sent while disconnected
   * are queued and delivered when the connection comes back.
   */
  send: (message: object) => void;
  /**
   * Tells the server a countdown to `endsAt` hit zero, in case its own
   * alarm is late. useCountdown calls this for you.
   */
  timeUp: (endsAt: number) => void;
};

// This page's connection, for requestGameChange.
let current: Connection | null = null;

/** Asks the server to move the whole room to another game (host only). */
export function requestGameChange(gameId: string) {
  current?.send(JSON.stringify({ type: "change-game", gameId }));
}

type MoveMessage = { type: "move"; gameId: string; name: string | null; host: boolean };

// The host picked another game: go to its lobby, in the same room. This
// also reaches a phone that was locked at the time, when it reconnects.
function followParty(conn: Connection, { gameId, name, host }: MoveMessage) {
  const game = GAMES.find((g) => g.id === gameId);
  if (!game || !room) return;
  // Closed first, so leaving this page doesn't count as leaving the party.
  conn.close();
  // Replaced, so the back button doesn't lead to the game we just left.
  location.replace(gameUrl(game.path, room, name ?? playerName, host));
}

/**
 * Connects this page to its game room (`/parties/<party>/<room>`) for as
 * long as the component is mounted, using the self-healing connection in
 * connection.ts: automatic reconnects, heartbeat, the reconnecting
 * banner and the server clock.
 *
 * `onMessage` gets every parsed message from the server. The server
 * replays the current state on every (re)connect, so the handler is also
 * how the page catches up after a drop. It may change between renders; the
 * latest one is always used.
 */
export function useGameConnection<M = any>(party: string, onMessage: (message: M) => void): GameConnection {
  const handlerRef = useRef(onMessage);
  useLayoutEffect(() => {
    handlerRef.current = onMessage;
  });

  const [status, setStatus] = useState<ConnectionStatus>("connecting");
  const connRef = useRef<Connection | null>(null);

  useEffect(() => {
    if (!room) {
      console.warn(`${party} loaded without a room code.`);
      return;
    }
    const conn = connectGame({
      party,
      room,
      params: { host: isHostUrl ? "1" : "", name: playerName, pid: pid ?? "" },
      onMessage: (data: M | MoveMessage) => {
        if ((data as MoveMessage).type === "move") followParty(conn, data as MoveMessage);
        else handlerRef.current(data as M);
      },
      onStatus: setStatus,
    });
    connRef.current = conn;
    current = conn;
    return () => {
      conn.close();
      if (connRef.current === conn) connRef.current = null;
      if (current === conn) current = null;
    };
  }, [party]);

  const send = useCallback((message: object) => {
    connRef.current?.send(JSON.stringify(message));
  }, []);

  const timeUp = useCallback((endsAt: number) => {
    connRef.current?.timeUp(endsAt);
  }, []);

  return { room, status, send, timeUp };
}
