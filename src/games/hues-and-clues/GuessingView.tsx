import { useState } from "react";
import { PlayView } from "../../shared/Play";
import type { GameConnection } from "../../shared/useGameConnection";
import { useNoScroll } from "../../shared/useNoScroll";
import type { Table } from "./App";
import { Board, cellLabel, initialOf, type Marker } from "./Board";
import { Note, PlayerAvatar, Topbar } from "./parts";
import { cellColor, type Cell } from "./rules";
import type { GuessTurn } from "./types";

type Props = {
  table: Table;
  connection: GameConnection;
  /** The current guesser's turn. A new one arrives as each pin lands. */
  turn: GuessTurn;
};

// One guess round: guessers take turns placing a pin, one at a time, and
// nobody may take a cell someone else already holds.
export function GuessingView({ table, connection, turn }: Props) {
  const { myId, clueGiverId, send } = table;
  useNoScroll();
  // This player's pick, for the turn it was made on.
  const [pick, setPick] = useState<{ turnIndex: number; cell: Cell; locked: boolean } | null>(null);
  const mine = pick?.turnIndex === turn.turnIndex ? pick : null;
  const isMyTurn = turn.guesserId !== null && turn.guesserId === myId;
  const locked = mine?.locked ?? false;
  // The board re-homes each time it becomes this player's turn (and on
  // mount), but not when their turn ends, so watching keeps their view.
  const [homeTurn, setHomeTurn] = useState(-1);
  if (isMyTurn && homeTurn !== turn.turnIndex) setHomeTurn(turn.turnIndex);

  // First-round pins show solid while it's live; in the second round they
  // become faint outlines, superseded by the solid second-round pins.
  const pinMarker = (pin: GuessTurn["round1Pins"][number], type: Marker["type"]): Marker => ({
    col: pin.col,
    row: pin.row,
    type,
    label: initialOf(pin.name),
    color: table.colorOf(pin.id),
  });
  const markers: Marker[] = turn.round1Pins.map((pin) => pinMarker(pin, turn.guessRound === 2 ? "ghost" : "player"));
  if (turn.guessRound === 2) markers.push(...turn.round2Pins.map((pin) => pinMarker(pin, "player")));
  if (mine) {
    const me = table.players.find((p) => p.id === myId);
    markers.push({ ...mine.cell, type: "self", label: initialOf(me?.name), color: table.colorOf(myId) });
  }

  function tap(cell: Cell) {
    if (!isMyTurn || locked) return;
    const taken = [...turn.round1Pins, ...turn.round2Pins].some((p) => p.col === cell.col && p.row === cell.row && p.id !== myId);
    if (taken) return;
    setPick({ turnIndex: turn.turnIndex, cell, locked: false });
    // Counts as the guess if time runs out before it's locked in.
    send({ type: "draft", col: cell.col, row: cell.row });
  }

  function lock() {
    if (!mine || locked) return;
    setPick({ ...mine, locked: true });
    send({ type: "submit-guess", col: mine.cell.col, row: mine.cell.row });
  }

  const giverName = clueGiverId === myId ? "Your" : `${table.nameOf(clueGiverId)}'s`;
  const guesserName = turn.order.find((o) => o.id === turn.guesserId)?.name ?? "Someone";

  return (
    <PlayView
      className="hc-view"
      cta={
        isMyTurn ? (
          <>
            <Note swatch={mine ? cellColor(mine.cell) : undefined} kicker="Your pin" label={mine ? cellLabel(mine.cell) : "Tap the board"} />
            <button className="play-btn" type="button" disabled={!mine || locked} onClick={lock}>
              {locked ? "Locked in" : "Lock in pin"}
            </button>
          </>
        ) : (
          <Note
            swatch={table.colorOf(turn.guesserId)}
            kicker={myId === clueGiverId ? "Everyone's guessing your color" : `Guess ${turn.turnIndex + 1} of ${turn.order.length}`}
            label={`${guesserName} is placing a pin…`}
          />
        )
      }
    >
      <Topbar
        table={table}
        connection={connection}
        subtitle={`Round ${turn.round} of ${turn.totalRounds} · Guess ${turn.guessRound} of 2`}
        endsAt={turn.endsAt}
        durationMs={turn.durationMs}
      />
      <div className="hc-body">
        <div className="hc-clue-card">
          <small>{turn.guessRound === 2 ? `${giverName} clues` : `${giverName} clue`}</small>
          {turn.guessRound === 2 ? (
            <b>
              <span className="hc-clue-old">{turn.clue1} → </span>
              {turn.clue2}
            </b>
          ) : (
            <b>{turn.clue1}</b>
          )}
        </div>
        <div className="hc-tracker">
          {turn.order.map((entry, i) => (
            <div key={entry.id} className={"hc-tracker-chip" + (i < turn.turnIndex ? " done" : i === turn.turnIndex ? " active" : "")}>
              <PlayerAvatar table={table} id={entry.id} name={entry.name} />
              <span>{entry.id === myId ? "You" : entry.name}</span>
            </div>
          ))}
        </div>
        <Board markers={markers} homeKey={String(homeTurn)} tappable={isMyTurn && !locked} onTap={tap} />
        <p className="hc-map-note">{isMyTurn ? "Tap a cell to place your pin" : ""}</p>
      </div>
    </PlayView>
  );
}
