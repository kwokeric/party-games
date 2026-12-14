import { Dropdown, type DropdownOption } from "../../shared/Dropdown";
import { Lobby, type LobbyAction } from "../../shared/Lobby";
import { formatDuration } from "../../shared/TournamentSettings";
import { DURATION_STEP_MS, MAX_ROUND_DURATION_MS, MIN_ROUND_DURATION_MS, type Difficulty } from "./rules";
import type { Phase, Player, Settings } from "./types";

type Props = {
  room: string | null;
  players: Player[];
  myId: string | null;
  phase: Phase;
  minPlayers: number;
  maxPlayers: number;
  settings: Settings;
  send: (message: object) => void;
  changeSettings: (next: Settings) => void;
};

const DURATION_OPTIONS: DropdownOption<number>[] = [];
for (let ms = MIN_ROUND_DURATION_MS; ms <= MAX_ROUND_DURATION_MS; ms += DURATION_STEP_MS) {
  DURATION_OPTIONS.push({ value: ms, label: formatDuration(ms) });
}

const DIFFICULTY_OPTIONS: DropdownOption<Difficulty>[] = [
  { value: "easy", label: "Easy — one word", chipLabel: "Easy" },
  { value: "hard", label: "Hard — two words", chipLabel: "Hard" },
];

const ArrowIcon = () => (
  <svg className="tele-preview-arrow" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M5 12h14M13 6l6 6-6 6" />
  </svg>
);

export function LobbyView({ room, players, myId, phase, minPlayers, maxPlayers, settings, send, changeSettings }: Props) {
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
      gameId="telestrations"
      title="Telestrations"
      room={room}
      previewClassName="tele-preview"
      preview={
        <>
          <div className="tele-preview-card is-prompt">
            <small>Prompt</small>
            <b>Astronaut Pizza</b>
          </div>
          <ArrowIcon />
          <div className="tele-preview-card is-drawing">
            <svg viewBox="0 0 100 100" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-label="A doodle of a pizza slice wearing a space helmet">
              <path d="M20 80 50 22l30 58Z" />
              <circle cx="42" cy="58" r="4" />
              <circle cx="58" cy="66" r="4" />
              <circle cx="50" cy="44" r="3.5" />
              <circle cx="50" cy="18" r="12" />
              <path d="M44 16h12" />
            </svg>
          </div>
          <ArrowIcon />
          <div className="tele-preview-card is-guess">
            <small>Guess</small>
            <b>Space pie?</b>
          </div>
        </>
      }
      howTo={
        <>
          <li>Everyone gets a secret, auto-generated prompt like "Astronaut Pizza."</li>
          <li>Take turns drawing what you're given, then guessing what the previous drawing shows — passed along a chain.</li>
          <li>At the end, browse back and forth through every chain to see how far each one drifted.</li>
        </>
      }
      settings={
        amHost ? (
          <div id="lobby-settings-panel" className="lobby-panel lobby-settings-panel">
            <h3>Round settings</h3>
            <div className="lobby-settings-row">
              <span className="lobby-settings-label">Time per round</span>
              <Dropdown
                value={settings.roundDurationMs}
                options={DURATION_OPTIONS}
                onChange={(roundDurationMs) => changeSettings({ ...settings, roundDurationMs })}
              />
            </div>
            <div className="lobby-settings-row">
              <span className="lobby-settings-label">Difficulty</span>
              <Dropdown value={settings.difficulty} options={DIFFICULTY_OPTIONS} onChange={(difficulty) => changeSettings({ ...settings, difficulty })} />
            </div>
          </div>
        ) : (
          <p id="lobby-settings-summary" className="lobby-settings-summary">
            {formatDuration(settings.roundDurationMs)} per round · {settings.difficulty === "easy" ? "Easy (one word)" : "Hard (two words)"}
          </p>
        )
      }
      players={players}
      myId={myId}
      maxPlayers={maxPlayers}
      hint={hint}
      action={action}
    />
  );
}
