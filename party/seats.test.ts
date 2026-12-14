import { describe, expect, it } from "vitest";
import { AwayTracker, SEAT_GRACE_MS } from "./seats";

function seats(entries: Record<string, boolean>) {
  return new Map(Object.entries(entries).map(([id, connected]) => [id, { connected }]));
}

describe("AwayTracker", () => {
  it("keeps a seat that has only just gone away", () => {
    const tracker = new AwayTracker();
    const players = seats({ a: true, b: false });
    tracker.update(players, 0);
    expect(tracker.expired(players, 1_000)).toEqual([]);
    expect(tracker.expired(players, SEAT_GRACE_MS - 1)).toEqual([]);
  });

  it("gives up a seat after the grace period", () => {
    const tracker = new AwayTracker();
    const players = seats({ a: true, b: false });
    tracker.update(players, 0);
    expect(tracker.expired(players, SEAT_GRACE_MS)).toEqual(["b"]);
  });

  it("counts from when the player went away, not from the first check", () => {
    const tracker = new AwayTracker();
    const players = seats({ a: true });
    tracker.update(players, 0);
    players.get("a")!.connected = false;
    tracker.update(players, 60_000);
    expect(tracker.expired(players, SEAT_GRACE_MS)).toEqual([]);
    expect(tracker.expired(players, 60_000 + SEAT_GRACE_MS)).toEqual(["a"]);
  });

  it("starts over when the player comes back", () => {
    const tracker = new AwayTracker();
    const players = seats({ a: false });
    tracker.update(players, 0);
    players.get("a")!.connected = true;
    tracker.update(players, SEAT_GRACE_MS - 1_000);
    players.get("a")!.connected = false;
    tracker.update(players, SEAT_GRACE_MS);
    expect(tracker.expired(players, SEAT_GRACE_MS + 1_000)).toEqual([]);
  });

  it("forgets players who were removed", () => {
    const tracker = new AwayTracker();
    const players = seats({ a: false });
    tracker.update(players, 0);
    players.delete("a");
    tracker.update(players, 1);
    players.set("a", { connected: false });
    expect(tracker.expired(players, SEAT_GRACE_MS)).toEqual([]);
  });

  it("notices players that were never passed to update", () => {
    const tracker = new AwayTracker();
    const players = seats({ a: false });
    expect(tracker.expired(players, 0)).toEqual([]);
    expect(tracker.expired(players, SEAT_GRACE_MS)).toEqual(["a"]);
  });
});
