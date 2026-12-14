import { Dropdown } from "../../shared/Dropdown";
import { Lobby, type LobbyAction } from "../../shared/Lobby";
import { durationOptions, formatDuration } from "../../shared/TournamentSettings";
import type { Table } from "./App";
import { Cells, PLAYER_PALETTE, type Marker } from "./Board";
import { GUESS_DURATION_STEP_MS, MAX_GUESS_DURATION_MS, MIN_GUESS_DURATION_MS } from "./rules";
import type { Phase, Settings } from "./types";

type Props = {
  table: Table;
  phase: Phase;
  minPlayers: number;
  maxPlayers: number;
  settings: Settings;
  changeSettings: (next: Settings) => void;
};

const DURATION_OPTIONS = durationOptions(MIN_GUESS_DURATION_MS, MAX_GUESS_DURATION_MS, GUESS_DURATION_STEP_MS, "last");

// A slice of the real board showing the target star, two players' final
// pins and one ghosted first guess: what a round looks like mid-reveal.
const PREVIEW_MARKERS: Marker[] = [
  { col: 20, row: 10, type: "flag" },
  { col: 21, row: 10, type: "player", label: "A", color: PLAYER_PALETTE[0] },
  { col: 19, row: 9, type: "player", label: "B", color: PLAYER_PALETTE[1] },
  { col: 23, row: 8, type: "ghost", label: "C", color: PLAYER_PALETTE[2] },
  { col: 22, row: 11, type: "player", label: "C", color: PLAYER_PALETTE[2] },
];

export function LobbyView({ table, phase, minPlayers, maxPlayers, settings, changeSettings }: Props) {
  const { room, myId, players, send } = table;
  const me = players.find((p) => p.id === myId);
  const amHost = me?.isHost ?? false;
  const count = players.length;
  const inRange = count >= minPlayers && count <= maxPlayers;
  const everyoneElseReady = players.filter((p) => !p.isHost && p.connected).every((p) => p.ready);

  // Someone who joins mid-game waits here with no buttons until it ends.
  let hint = "";
  let action: LobbyAction | null = null;
  if (phase === "lobby") {
    if (amHost) {
      if (!inRange) hint = `Needs ${minPlayers}-${maxPlayers} players (currently ${count}).`;
      else if (!everyoneElseReady) hint = "Waiting for everyone to ready up before you can start.";
      action = { label: "Start game", onClick: () => send({ type: "start" }), disabled: !inRange || !everyoneElseReady };
    } else {
      action = { label: me?.ready ? "Not ready" : "Ready up", onClick: () => send({ type: "ready" }), active: me?.ready };
    }
  }

  return (
    <Lobby
      gameId="hues-and-clues"
      title="Hues and Clues"
      room={room}
      preview={
        <>
          <Cells cols={[15, 25]} rows={[7, 12]} markers={PREVIEW_MARKERS} className="hc-color-grid lobby-preview-grid" />
          <div className="lobby-preview-clue">
            Clue: <strong>Leaf</strong>
          </div>
        </>
      }
      howTo={
        <>
          <li>A clue-giver secretly picks a color on the grid.</li>
          <li>They give a one-word clue, then everyone guesses in turn.</li>
          <li>A second two-word clue gets a final guess.</li>
          <li>The final guess scores 3, 2 or 1 points for 0, 1 or 2 cells away.</li>
          <li>Clue-giver gets points for guesses within 1 cell away</li>
        </>
      }
      settings={
        amHost ? (
          <div id="lobby-settings-panel" className="lobby-panel lobby-settings-panel">
            <h3>Round settings</h3>
            <div className="lobby-settings-row">
              <span className="lobby-settings-label">Time per guess</span>
              <Dropdown value={settings.guessDurationMs} options={DURATION_OPTIONS} onChange={(guessDurationMs) => changeSettings({ guessDurationMs })} />
            </div>
          </div>
        ) : (
          <p id="lobby-settings-summary" className="lobby-settings-summary">
            {formatDuration(settings.guessDurationMs)} per guess
          </p>
        )
      }
      players={players}
      myId={myId}
      maxPlayers={maxPlayers}
      colorOf={(p) => table.colorOf(p.id)}
      hint={hint}
      action={action}
    />
  );
}
