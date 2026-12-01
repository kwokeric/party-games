import { useState } from "react";
import { CtaNote, PlayTopbar, PlayView } from "../../shared/Play";
import { Progress, type Table } from "./table";
import type { Deal } from "./types";
import { useFitText } from "./useFitText";

type Props = {
  room: string | null;
  deal: Deal | null;
  table: Table;
  send: (message: object) => void;
};

export function RevealView({ room, deal, table, send }: Props) {
  const [flipped, setFlipped] = useState(false);
  const [hasLooked, setHasLooked] = useState(false);
  const iHaveSeen = table.me?.seen ?? false;
  const firstId = deal?.firstPlayerId;

  let note = { strong: "", text: "" };
  if (iHaveSeen) note = { strong: "Got it", text: "Waiting for everyone else…" };
  else if (!hasLooked) note = { strong: "", text: "Look at your word first" };

  return (
    <PlayView
      cta={
        <>
          <CtaNote {...note} />
          <button
            className="play-btn"
            type="button"
            disabled={!hasLooked || iHaveSeen}
            onClick={() => {
              setFlipped(false);
              send({ type: "seen" });
            }}
          >
            {iHaveSeen ? "Waiting…" : "Got it"}
          </button>
        </>
      }
    >
      <PlayTopbar title="Imposter" subtitle="Your word" room={room} />

      <section className="play-card imp-word-stage">
        {/* Tapping only flips the card. "Got it" is its own step, so the
            last player to look doesn't get yanked to voting before they've
            read it. */}
        <button
          className={"imp-card" + (flipped ? " is-revealed" : "")}
          type="button"
          aria-label="Show or hide your word"
          onClick={() => {
            setFlipped(!flipped);
            if (!flipped) setHasLooked(true);
          }}
        >
          <span className="imp-card-face imp-card-front">
            <span className="imp-card-lock" aria-hidden="true">
              <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <rect x="4" y="11" width="16" height="10" rx="2.5" />
                <path d="M8 11V7a4 4 0 0 1 8 0v4" />
              </svg>
            </span>
            <b>Tap to see your word</b>
            <small>Keep your screen to yourself</small>
          </span>
          <span className="imp-card-face imp-card-back">{deal && <CardBack deal={deal} />}</span>
        </button>
      </section>

      <section className="play-card imp-first-up">
        <span>{table.avatar(firstId)}</span>
        <div>
          <span className="imp-first-up-label">Who goes first</span>
          <b>{firstId === table.myId ? "You, then clockwise" : `${table.nameOf(firstId)}, then clockwise`}</b>
        </div>
      </section>

      <Progress table={table} isDone={(p) => p.seen} label="have seen their word" />
    </PlayView>
  );
}

function CardBack({ deal }: { deal: Deal }) {
  const bigWord = useFitText<HTMLSpanElement>(46);
  const category = deal.category && <span className="imp-cat-chip">Category · {deal.category}</span>;
  return deal.isImposter ? (
    <>
      <span className="imp-kicker">You're the</span>
      <span className="imp-big-word" ref={bigWord}>
        Imposter
      </span>
      {deal.hint && (
        <span className="imp-hint-box">
          <small>Your hint</small>
          <b>{deal.hint}</b>
        </span>
      )}
      {category}
      <span className="imp-card-desc">Blend in, and work out the word from everyone's clues.</span>
      <small className="imp-card-hide">Tap to hide</small>
    </>
  ) : (
    <>
      <span className="imp-kicker">Your word</span>
      <span className="imp-big-word" ref={bigWord}>
        {deal.word}
      </span>
      {category}
      <span className="imp-card-desc">Give a one-word clue that proves you know it, without making it easy for the imposter.</span>
      <small className="imp-card-hide">Tap to hide</small>
    </>
  );
}
