import { useState, type ReactNode } from "react";
import { PlayView } from "../../shared/Play";
import type { GameConnection } from "../../shared/useGameConnection";
import type { Table } from "./App";
import { Board, cellLabel } from "./Board";
import { Note, PlayerAvatar, Topbar, useClue } from "./parts";
import { cellColor, type Cell } from "./rules";
import type { Turn } from "./types";

type Props = {
  table: Table;
  connection: GameConnection;
  turn: Turn;
  /** The card the clue-giver locked in, once they have. */
  pickedCard: Cell | null;
  pickCard: (index: number) => void;
};

// A round's first step. The clue-giver picks one of four secret colors,
// then describes it in one word; everyone else waits.
export function TurnView({ table, connection, turn, pickedCard, pickCard }: Props) {
  const subtitle = `Round ${turn.round} of ${turn.totalRounds}` + (turn.isClueGiver ? " · Clue-giver" : "");
  const topbar = <Topbar table={table} connection={connection} subtitle={subtitle} endsAt={turn.endsAt} durationMs={turn.durationMs} />;

  if (!turn.isClueGiver) {
    return (
      <PlayView className="hc-view">
        {topbar}
        <div className="hc-body hc-waiting">
          <PlayerAvatar table={table} id={turn.clueGiverId} name={turn.clueGiverName} />
          <h2>{turn.clueGiverName} is picking a color</h2>
          <p>They'll give a one-word clue, then everyone takes a turn guessing</p>
        </div>
      </PlayView>
    );
  }
  if (pickedCard) return <GiveClue table={table} topbar={topbar} card={pickedCard} />;
  return <PickCard table={table} topbar={topbar} cards={turn.cardOptions ?? []} pickCard={pickCard} />;
}

function PickCard({ table, topbar, cards, pickCard }: { table: Table; topbar: ReactNode; cards: Cell[]; pickCard: (index: number) => void }) {
  const [selected, setSelected] = useState<number | null>(null);
  const cell = selected === null ? null : cards[selected];
  return (
    <PlayView
      className="hc-view"
      cta={
        <>
          <Note swatch={cell ? cellColor(cell) : undefined} kicker="Selected" label={cell ? cellLabel(cell) : "Tap a card"} />
          <button className="play-btn" type="button" disabled={!cell} onClick={() => selected !== null && pickCard(selected)}>
            Use this color
          </button>
        </>
      }
    >
      {topbar}
      <div className="hc-body">
        <div className="hc-heading">
          <h2>Pick your secret color</h2>
          <p>Only you can see these four</p>
        </div>
        <div className="hc-fan">
          {cards.map((card, i) => (
            <button
              key={i}
              type="button"
              className={"hc-card" + (i === selected ? " selected" : "")}
              aria-label={cellLabel(card)}
              style={{ background: cellColor(card) }}
              onClick={() => {
                setSelected(i);
                // Used if time runs out before they confirm it.
                table.send({ type: "draft", index: i });
              }}
            >
              <span className="check">✓</span>
            </button>
          ))}
        </div>
      </div>
    </PlayView>
  );
}

function GiveClue({ table, topbar, card }: { table: Table; topbar: ReactNode; card: Cell }) {
  const clue = useClue(table.send, "submit-clue");
  return (
    <PlayView className="hc-view" cta={clue.button}>
      {topbar}
      <div className="hc-body">
        <Board markers={[{ ...card, type: "flag" }]} homeKey="mine" />
        <p className="hc-map-note">Your color is starred ★</p>
        <div className="hc-describe">
          <div className="hc-describe-head">
            <span className="hc-swatch" style={{ background: cellColor(card) }} />
            <h2>Describe it</h2>
          </div>
          {clue.input("Your clue", "One word")}
        </div>
      </div>
    </PlayView>
  );
}
