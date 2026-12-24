import { Fragment, type ReactNode } from "react";
import { Avatar } from "../../shared/Avatar";
import { stillIn, type VoteRound } from "./rules";
import type { Player, RoomState } from "./types";

/** Lookups about the players that every screen needs. */
export type Table = ReturnType<typeof makeTable>;

export function makeTable(state: RoomState, myId: string | null) {
  const { players, roster, history } = state;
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
    /** The same, without anyone who has been voted out. */
    activePlayers: stillIn(roster, history).map(byId).filter((p): p is Player => Boolean(p)),
    /** The vote that put this player out, if one did. */
    outVote: (id: string | null) => (id ? history.find((v) => v.outId === id) : undefined),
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

/** "4 of 6 have seen their word": a faded avatar for everyone still in who isn't done yet. */
export function Progress({ table, isDone, label }: { table: Table; isDone: (p: Player) => boolean; label: string }) {
  const list = table.activePlayers;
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

/** Who gives the first clue, and which way it goes from there. */
export function FirstUp({ table, playerId }: { table: Table; playerId: string | null | undefined }) {
  return (
    <section className="play-card imp-first-up">
      <span>{table.avatar(playerId)}</span>
      <div>
        <span className="imp-first-up-label">Who goes first</span>
        <b>{playerId === table.myId ? "You, then clockwise" : `${table.nameOf(playerId)}, then clockwise`}</b>
      </div>
    </section>
  );
}

/** One vote's count: everyone who got a vote, plus anyone in `imposterIds`, so an imposter nobody suspected still shows at zero. */
export function VoteTally({ table, title, vote, imposterIds }: { table: Table; title: string; vote: VoteRound; imposterIds: string[] }) {
  const voters = Math.max(1, vote.tally.length);
  return (
    <section className="play-card">
      <div className="play-card-head">
        <h2>{title}</h2>
      </div>
      <ul className="imp-tally">
        {vote.tally
          .filter(({ id, votes }) => votes > 0 || imposterIds.includes(id))
          .map(({ id, votes }) => (
            <li key={id} className={imposterIds.includes(id) ? "is-imposter" : undefined}>
              {table.avatar(id)}
              <span className="imp-tally-name">{table.nameOf(id)}</span>
              <span className="imp-tally-bar">
                <i style={{ width: `${(votes / voters) * 100}%` }} />
              </span>
              <b className="imp-tally-count">
                {votes} vote{votes === 1 ? "" : "s"}
              </b>
            </li>
          ))}
      </ul>
    </section>
  );
}
