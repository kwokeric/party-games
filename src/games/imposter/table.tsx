import { Fragment, type ReactNode } from "react";
import { Avatar } from "../../shared/Avatar";
import type { Player, RoomState } from "./types";

/** Lookups about the players that every screen needs. */
export type Table = ReturnType<typeof makeTable>;

export function makeTable(state: RoomState, myId: string | null) {
  const { players, roster } = state;
  const byId = (id: string | null | undefined) => players.find((p) => p.id === id);
  const me = byId(myId);
  return {
    players,
    myId,
    me,
    amHost: me?.isHost ?? false,
    host: players.find((p) => p.isHost),
    byId,
    nameOf: (id: string | null | undefined) => byId(id)?.name ?? "Someone",
    /** Everyone dealt into this round, in deal order. */
    rosterPlayers: roster.map(byId).filter((p): p is Player => Boolean(p)),
    /**
     * A player's avatar tile, colored by their place in the player list so
     * it matches the lobby.
     */
    avatar(id: string | null | undefined, className?: string, children?: ReactNode) {
      const index = players.findIndex((p) => p.id === id);
      return (
        <Avatar name={byId(id)?.name ?? "Someone"} index={index} className={className}>
          {children}
        </Avatar>
      );
    },
  };
}

/** "4 of 6 have seen their word": a faded avatar for everyone not done yet. */
export function Progress({ table, isDone, label }: { table: Table; isDone: (p: Player) => boolean; label: string }) {
  const list = table.rosterPlayers;
  return (
    <section className="play-card imp-progress">
      <span className="play-stack">
        {list.map((p) => (
          <Fragment key={p.id}>{table.avatar(p.id, isDone(p) ? undefined : "is-pending")}</Fragment>
        ))}
      </span>
      <span className="imp-progress-text">
        <b>
          {list.filter(isDone).length} of {list.length}
        </b>{" "}
        {label}
      </span>
    </section>
  );
}
