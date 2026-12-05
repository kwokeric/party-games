import { useCallback, useEffect, useRef, useState } from "react";

// How long to wait for the server to confirm the host's latest change
// before going back to what the server says (in case it adjusted a value).
const SETTLE_MS = 3000;

/** Compares two settings objects by value, ignoring key order. */
function sameSettings(a: unknown, b: unknown) {
  const stable = (value: unknown): string =>
    value && typeof value === "object" && !Array.isArray(value)
      ? `{${Object.keys(value)
          .sort()
          .map((k) => `${JSON.stringify(k)}:${stable((value as Record<string, unknown>)[k])}`)
          .join(",")}}`
      : JSON.stringify(value);
  return stable(a) === stable(b);
}

type Pending<S> = {
  /** The settings the host last sent. */
  sent: S;
  /** The server's latest settings, held back while waiting. */
  latest: S | null;
  timer: ReturnType<typeof setTimeout>;
};

/**
 * The lobby's game settings. The host's changes show right away (`change`)
 * instead of waiting for the server; the server sends the settings back
 * after every change (`fromServer`).
 *
 * Without care, two quick changes flicker: the server's answer to the
 * first arrives after the second is already on screen and briefly undoes
 * it. So while a change of the host's is waiting to be confirmed, server
 * settings that don't match it are held back. If the server never confirms
 * (it adjusted a value), its latest settings win after a few seconds.
 */
export function useHostSettings<S>(initial: S) {
  const [settings, setSettings] = useState(initial);
  const pending = useRef<Pending<S> | null>(null);

  useEffect(
    () => () => {
      if (pending.current) clearTimeout(pending.current.timer);
    },
    [],
  );

  const fromServer = useCallback((server: S) => {
    const waiting = pending.current;
    if (waiting) {
      if (!sameSettings(server, waiting.sent)) {
        waiting.latest = server;
        return;
      }
      clearTimeout(waiting.timer);
      pending.current = null;
    }
    setSettings(server);
  }, []);

  const change = useCallback((next: S) => {
    const previous = pending.current;
    if (previous) clearTimeout(previous.timer);
    const entry: Pending<S> = {
      sent: next,
      latest: previous?.latest ?? null,
      timer: setTimeout(() => {
        if (pending.current !== entry) return;
        pending.current = null;
        if (entry.latest) setSettings(entry.latest);
      }, SETTLE_MS),
    };
    pending.current = entry;
    setSettings(next);
  }, []);

  return { settings, fromServer, change };
}
