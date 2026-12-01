import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { serverNow } from "../../public/shared/connection.js";
import type { GameConnection } from "./useGameConnection";

const TICK_MS = 250;

export type Countdown = {
  /** Milliseconds left, never negative. 0 when there's no deadline. */
  remainingMs: number;
  /** Whole seconds left, rounded up, for display. */
  seconds: number;
  /** Fraction of the round left, from 1 down to 0 (1 with no duration). */
  fraction: number;
  /** True once a deadline is set and has passed. */
  done: boolean;
};

/**
 * Counts down to a deadline the server sent (`endsAt`, on the server's
 * clock), re-rendering a few times a second. Pass 0 for no deadline.
 *
 * When it reaches zero it tells the server (connection.timeUp), so the
 * round moves on even if the server's alarm is late, and then calls
 * `onZero` if given, e.g. to submit whatever the player has so far. Both
 * happen once per deadline, including when the page loads or reconnects
 * after the deadline has already passed.
 */
export function useCountdown(
  connection: Pick<GameConnection, "timeUp">,
  endsAt: number,
  durationMs = 0,
  onZero?: () => void,
): Countdown {
  const [now, setNow] = useState(serverNow);

  useEffect(() => {
    if (!endsAt) return;
    setNow(serverNow());
    const timer = setInterval(() => {
      const current = serverNow();
      setNow(current);
      if (current >= endsAt) clearInterval(timer);
    }, TICK_MS);
    return () => clearInterval(timer);
  }, [endsAt]);

  const remainingMs = endsAt ? Math.max(0, endsAt - now) : 0;
  const done = endsAt > 0 && remainingMs <= 0;

  const onZeroRef = useRef(onZero);
  useLayoutEffect(() => {
    onZeroRef.current = onZero;
  });
  const { timeUp } = connection;
  const firedFor = useRef(0);
  useEffect(() => {
    if (!done || firedFor.current === endsAt) return;
    firedFor.current = endsAt;
    timeUp(endsAt);
    onZeroRef.current?.();
  }, [done, endsAt, timeUp]);

  return {
    remainingMs,
    seconds: Math.ceil(remainingMs / 1000),
    fraction: durationMs > 0 ? Math.min(1, remainingMs / durationMs) : 1,
    done,
  };
}
