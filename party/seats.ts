// How long a disconnected player keeps their seat.
//
// At a party, phones lock, switch apps and drop off wifi all the time, and
// every one of those closes the socket. Losing the seat over it is what
// "getting kicked out" looks like: the player reconnects as someone new
// and sits out the round. So a seat is only given up after SEAT_GRACE_MS
// away, long enough to cover a locked phone in the lobby or through a
// round's discussion. Anyone gone that long has most likely left.

export const SEAT_GRACE_MS = 5 * 60_000;

type Seat = { connected: boolean };
type HostSeat = Seat & { isHost: boolean };

/**
 * Hands the host role on when the host is gone: to the earliest-joined
 * player (Map order is join order) who is still connected, or failing
 * that the earliest-joined one left. `gone` are players who can't take
 * it (they left, or are about to lose their seat). Returns whether the
 * host changed.
 */
export function passHost(players: ReadonlyMap<string, HostSeat>, gone: ReadonlySet<string> = new Set()): boolean {
  const seats = [...players.entries()];
  const host = seats.find(([id, p]) => p.isHost && !gone.has(id));
  if (host) return false;
  const candidates = seats.filter(([id]) => !gone.has(id));
  const next = candidates.find(([, p]) => p.connected) ?? candidates[0];
  let changed = false;
  for (const [, p] of seats) {
    if (p.isHost) changed = true;
    p.isHost = false;
  }
  if (next) {
    next[1].isHost = true;
    changed = true;
  }
  return changed;
}

/** Remembers since when each disconnected player has been away. */
export class AwayTracker {
  #since = new Map<string, number>();

  /** Notes who just went away or came back. Call after connects and closes. */
  update(players: ReadonlyMap<string, Seat>, now: number) {
    for (const [id, p] of players) {
      if (p.connected) this.#since.delete(id);
      else if (!this.#since.has(id)) this.#since.set(id, now);
    }
    for (const id of this.#since.keys()) {
      if (!players.has(id)) this.#since.delete(id);
    }
  }

  /** Treats a player as away long enough already, e.g. one who said they left. */
  markGone(id: string) {
    this.#since.set(id, Number.NEGATIVE_INFINITY);
  }

  /** The ids of players who have been away for at least `graceMs`. */
  expired(players: ReadonlyMap<string, Seat>, now: number, graceMs = SEAT_GRACE_MS): string[] {
    this.update(players, now);
    const ids: string[] = [];
    for (const [id, since] of this.#since) {
      if (now - since >= graceMs) ids.push(id);
    }
    return ids;
  }
}
