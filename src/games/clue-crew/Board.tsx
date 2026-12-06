import type { BoardCard } from "./types";

// Words this long get a smaller font so they fit a phone-width card.
const LONG_WORD = 8;

type Props = {
  cards: BoardCard[];
  /** Tint face-down cards by their secret kind (the clue-givers' key). */
  showKey?: boolean;
  /** The card just turned over, outlined so everyone spots it. */
  recent?: number | null;
};

/** The 5x5 board. Found cards show their kind in solid color. */
export function Board({ cards, showKey = false, recent = null }: Props) {
  return (
    <div className={"cc-board" + (showKey ? " is-key" : "")}>
      {cards.map((card, i) => {
        let className = "cc-card";
        if (card.found && card.kind) className += ` is-found is-${card.kind}`;
        else if (showKey && card.kind) className += ` is-secret is-${card.kind}`;
        if (card.word.length >= LONG_WORD) className += " is-long";
        if (i === recent) className += " is-recent";
        return (
          <span key={i} className={className}>
            {card.word}
          </span>
        );
      })}
    </div>
  );
}

/** What the key's tints mean, under the clue-givers' board. */
export function KeyLegend() {
  return (
    <ul className="cc-legend" aria-label="Key">
      <li>
        <span className="cc-swatch is-secret is-blue" />
        Blue
      </li>
      <li>
        <span className="cc-swatch is-secret is-orange" />
        Orange
      </li>
      <li>
        <span className="cc-swatch is-secret is-neutral" />
        Neutral
      </li>
      <li>
        <span className="cc-swatch is-secret is-trap" />
        Trap
      </li>
      <li>
        <span className="cc-swatch is-found is-blue" />
        Solid = found
      </li>
    </ul>
  );
}
