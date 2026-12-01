import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { connectGame } from "../../public/shared/connection.js";
import { isHostUrl, pid, playerName, room } from "./room";

export type ConnectionStatus = "connecting" | "connected" | "reconnecting";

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

/**
 * Connects this page to its game room (`/parties/<party>/<room>`) for as
 * long as the component is mounted, using the same self-healing connection
 * as the vanilla pages: automatic reconnects, heartbeat, the reconnecting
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
  const connRef = useRef<ReturnType<typeof connectGame> | null>(null);

  useEffect(() => {
    if (!room) {
      console.warn(`${party} loaded without a room code.`);
      return;
    }
    const conn = connectGame({
      party,
      room,
      params: { host: isHostUrl ? "1" : "", name: playerName, pid: pid ?? "" },
      onMessage: (data: M) => handlerRef.current(data),
      onStatus: setStatus,
    });
    connRef.current = conn;
    return () => {
      conn.close();
      if (connRef.current === conn) connRef.current = null;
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
