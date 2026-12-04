import type { ReactNode } from "react";
import { Avatar } from "./Avatar";

// Ranked results shared by the scored games (styled by /shared/play.css):
// rank badges, a row per player, and the podium on the final screen.

export function Rank({ place }: { place: number }) {
  return <span className={`play-rank r${place}`}>{place}</span>;
}

/**
 * One ranked row: rank, avatar, name, any extra columns, the score, then a
 * dot that fills in once that player has readied up for what's next.
 */
export function ResultRow({
  place,
  name,
  avatarIndex,
  isYou,
  extra,
  score,
  ready,
}: {
  place: number;
  name: string;
  /** Their place in the player list, for the avatar color (-1 if gone). */
  avatarIndex: number;
  isYou: boolean;
  extra?: ReactNode;
  score: string;
  ready: boolean;
}) {
  return (
    <li className={"play-row" + (isYou ? " is-you" : "")}>
      <Rank place={place} />
      <Avatar name={name} index={avatarIndex} />
      <span className="play-row-name">
        {name}
        {isYou && <span className="you-tag"> (you)</span>}
      </span>
      {extra}
      <span className={place === 1 ? "play-score top" : "play-score"}>{score}</span>
      <span className={"status-dot" + (ready ? " on" : "")}>
        <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round">
          <polyline points="20 6 9 17 4 12" />
        </svg>
      </span>
    </li>
  );
}

export type PodiumEntry = { id: string; name: string; score: string };

/**
 * The top three on steps, laid out 2nd, 1st, 3rd so the winner stands in
 * the middle. With fewer than three players the missing steps are left out.
 * `entries` is best first.
 */
export function Podium({
  entries,
  avatarIndex,
  colorOf,
  className,
}: {
  entries: PodiumEntry[];
  avatarIndex: (id: string) => number;
  /** For games that give players their own colors. */
  colorOf?: (id: string) => string | undefined;
  className?: string;
}) {
  return (
    <div className={"play-podium" + (className ? ` ${className}` : "")}>
      {[2, 1, 3].map((place) => {
        const entry = entries[place - 1];
        if (!entry) return null;
        return (
          <div key={place} className={`play-podium-slot place-${place}`}>
            <Avatar name={entry.name} index={avatarIndex(entry.id)} color={colorOf?.(entry.id)} />
            <span className="play-podium-name">{entry.name}</span>
            <div className="play-podium-step">
              <b>{place}</b>
              <span>{entry.score}</span>
            </div>
          </div>
        );
      })}
    </div>
  );
}
