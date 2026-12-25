import { PlayView } from "../../shared/Play";
import type { GameConnection } from "../../shared/useGameConnection";
import type { Table } from "./App";
import { Board, initialOf, type Marker } from "./Board";
import { PlayerAvatar, Topbar, useClue } from "./parts";
import { cellColor, type Cell } from "./rules";
import type { Clue2 } from "./types";

type Props = {
  table: Table;
  connection: GameConnection;
  clue2: Clue2;
  pickedCard: Cell | null;
};

// Everyone sees where the first guesses landed; the clue-giver also sees
// their own color, to steer the second clue.
export function Clue2View({ table, connection, clue2, pickedCard: picked }: Props) {
  // The clue-giver's color. The server's copy covers a refresh, or a card
  // that was only chosen when time ran out.
  const pickedCard = clue2.target ?? picked;
  const clue = useClue(table.send, "submit-clue2");
  const giver = clue2.isClueGiver;
  const markers: Marker[] = clue2.round1Pins.map((pin) => ({
    col: pin.col,
    row: pin.row,
    type: "player",
    label: initialOf(pin.name),
    color: table.colorOf(pin.id),
  }));
  if (giver && pickedCard) markers.unshift({ ...pickedCard, type: "flag" });
  const giverName = table.nameOf(table.clueGiverId);

  return (
    <PlayView className="hc-view" cta={giver ? clue.button : undefined}>
      <Topbar
        table={table}
        connection={connection}
        subtitle={`Round ${clue2.round} of ${clue2.totalRounds} · Clue 2 of 2`}
        endsAt={clue2.endsAt}
        durationMs={clue2.durationMs}
      />
      <div className="hc-body">
        <Board markers={markers} homeKey="clue2" />
        <p className="hc-map-note">{giver ? "Your color is starred ★" : "Everyone's first guesses"}</p>
        {giver ? (
          <div className="hc-describe">
            <div className="hc-describe-head">
              <span className="hc-swatch" style={{ background: pickedCard ? cellColor(pickedCard) : "" }} />
              <h2>Give a second clue</h2>
            </div>
            <p className="hc-first-clue">
              First clue: <b>{clue2.clue1}</b> · you can reuse it
            </p>
            {clue.input("Your second clue", "Up to two words")}
          </div>
        ) : (
          <div className="hc-waiting is-inline">
            <PlayerAvatar table={table} id={table.clueGiverId} name={giverName} />
            <h2>{giverName} is thinking of a second clue</h2>
            <p>Everyone gets a second guess after it</p>
          </div>
        )}
      </div>
    </PlayView>
  );
}
