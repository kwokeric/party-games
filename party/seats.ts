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
