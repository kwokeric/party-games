import type { BoardCard } from "./types";

// Words this long get a smaller font so they fit a phone-width card.
const LONG_WORD = 8;

/** A teammate's mark on a card they've suggested. */
export type SuggestionTag = { id: string; name: string; color: string };

type Props = {
  cards: BoardCard[];
  /** Tint face-down cards by their secret kind (the clue-givers' key). */
  showKey?: boolean;
  /** The card just turned over, outlined so everyone spots it. */
  recent?: number | null;
  /** Who's suggesting each card, by card index. */
  tags?: Record<number, SuggestionTag[]>;
  /** Makes face-down cards tappable (the guessing team). */
  onPick?: (index: number) => void;
  /** This player's own suggestion, outlined. */
  selected?: number | null;
};

/** The 5x5 board. Found cards show their kind in solid color. */
export function Board({ cards, showKey = false, recent = null, tags = {}, onPick, selected = null }: Props) {
  return (
    <div className={"cc-board" + (showKey ? " is-key" : "")}>
      {cards.map((card, i) => {
        let className = "cc-card";
        if (card.found && card.kind) className += ` is-found is-${card.kind}`;
        else if (showKey && card.kind) className += ` is-secret is-${card.kind}`;
        if (card.word.length >= LONG_WORD) className += " is-long";
        if (i === recent) className += " is-recent";
        if (i === selected) className += " is-selected";
        const cardTags = tags[i] ?? [];
        const marks = cardTags.length > 0 && (
          <span className="cc-tags" aria-hidden="true">
            {cardTags.map((tag) => (
              <span key={tag.id} className="cc-tag" style={{ background: tag.color }}>
                {tag.name.trim().charAt(0) || "?"}
              </span>
            ))}
          </span>
        );
        if (onPick && !card.found) {
          const label = card.word + (cardTags.length ? `, suggested by ${cardTags.map((t) => t.name).join(" and ")}` : "");
          return (
            <button key={i} type="button" className={className + " is-pickable"} aria-label={label} aria-pressed={i === selected} onClick={() => onPick(i)}>
              {card.word}
              {marks}
            </button>
          );
        }
        return (
          <span key={i} className={className}>
            {card.word}
            {marks}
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
