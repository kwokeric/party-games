import { describe, expect, it } from "vitest";
import { AwayTracker, passHost, SEAT_GRACE_MS } from "./seats";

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

describe("AwayTracker.markGone", () => {
  it("lets go of a player who left right away", () => {
    const tracker = new AwayTracker();
    const players = seats({ a: true, b: false });
    tracker.update(players, 1_000);
    tracker.markGone("b");
    expect(tracker.expired(players, 1_001)).toEqual(["b"]);
  });

  it("forgets it once they're back", () => {
    const tracker = new AwayTracker();
    const players = seats({ a: true, b: false });
    tracker.markGone("b");
    players.get("b")!.connected = true;
    expect(tracker.expired(players, 1_000)).toEqual([]);
  });
});

describe("passHost", () => {
  function table(entries: [string, boolean, boolean][]) {
    return new Map(entries.map(([id, connected, isHost]) => [id, { connected, isHost }]));
  }
  const hostOf = (players: Map<string, { isHost: boolean }>) => [...players].filter(([, p]) => p.isHost).map(([id]) => id);

  it("leaves a host who's still here alone", () => {
    const players = table([["a", false, true], ["b", true, false]]);
    expect(passHost(players)).toBe(false);
    expect(hostOf(players)).toEqual(["a"]);
  });

  it("goes to the second player to join when the host's seat is gone", () => {
    const players = table([["b", true, false], ["c", true, false]]);
    expect(passHost(players)).toBe(true);
    expect(hostOf(players)).toEqual(["b"]);
  });

  it("goes to the next player when the host has left but still has a seat", () => {
    const players = table([["a", false, true], ["b", true, false], ["c", true, false]]);
    expect(passHost(players, new Set(["a"]))).toBe(true);
    expect(hostOf(players)).toEqual(["b"]);
  });

  it("skips players who aren't connected", () => {
    const players = table([["a", false, true], ["b", false, false], ["c", true, false]]);
    passHost(players, new Set(["a"]));
    expect(hostOf(players)).toEqual(["c"]);
  });

  it("still picks someone when nobody is connected", () => {
    const players = table([["b", false, false], ["c", false, false]]);
    passHost(players);
    expect(hostOf(players)).toEqual(["b"]);
  });

  it("reports no change for an empty room", () => {
    expect(passHost(table([]))).toBe(false);
  });
});
