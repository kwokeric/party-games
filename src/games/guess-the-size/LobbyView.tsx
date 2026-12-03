import { useRef } from "react";
import { Dropdown, type DropdownOption } from "../../shared/Dropdown";
import { Lobby } from "../../shared/Lobby";
import { useSvgText } from "../../shared/useSvgText";
import { formatDuration, ObjectVisual, useFixedSize } from "./drawing";
import { DURATION_STEP_MS, MAX_ROUND_DURATION_MS, MAX_ROUNDS_LIMIT, MIN_ROUND_DURATION_MS, MIN_ROUNDS } from "./rules";
import type { Player, Settings } from "./types";

type Props = {
  room: string | null;
  players: Player[];
  myId: string | null;
  settings: Settings;
  send: (message: object) => void;
  changeSettings: (next: Settings) => void;
};

export function LobbyView({ room, players, myId, settings, send, changeSettings }: Props) {
  const me = players.find((p) => p.id === myId);
  const amHost = me?.isHost ?? false;
  const host = players.find((p) => p.isHost);

  return (
    <Lobby
      gameId="guess-the-size"
      title="Guess the Size"
      room={room}
      preview={<Preview />}
      howTo={
        <>
          <li>One object is shown at its real size — that's your reference.</li>
          <li>Drag to resize the other object to what you think its real size is.</li>
          <li>Closest guess wins the round!</li>
        </>
      }
      settings={
        amHost ? (
          <SettingsPanel settings={settings} changeSettings={changeSettings} />
        ) : (
          <p id="lobby-settings-summary" className="lobby-settings-summary">
            {settings.maxRounds} rounds · {formatDuration(settings.roundDurationMs)} per round
          </p>
        )
      }
      players={players}
      myId={myId}
      hint={amHost ? undefined : `Waiting for ${host?.name ?? "the host"} to start the round`}
      action={
        amHost
          ? { label: "Start round", onClick: () => send({ type: "start" }) }
          : { label: me?.ready ? "Not ready" : "Ready up", onClick: () => send({ type: "ready" }), active: me?.ready }
      }
    />
  );
}

// A static taste of the guessing screen (desktop only, hidden via CSS on
// mobile): two real objects at their true relative scale.
const PREVIEW_PX_PER_METER = 28;

function Preview() {
  const elephantRef = useRef<HTMLSpanElement>(null);
  const beetleRef = useRef<HTMLSpanElement>(null);
  const elephant = useSvgText("objects/african-elephant.svg");
  const beetle = useSvgText("objects/vw-beetle.svg");
  useFixedSize(elephantRef, elephant, "height", PREVIEW_PX_PER_METER, 3.2);
  useFixedSize(beetleRef, beetle, "width", PREVIEW_PX_PER_METER, 4.11);

  return (
    <>
      <div className="baseline" />
      <div className="lobby-preview-obj">
        <ObjectVisual svg={elephant} spanRef={elephantRef} />
        <span className="obj-label">African Elephant</span>
      </div>
      <div className="lobby-preview-obj is-guess">
        <ObjectVisual svg={beetle} spanRef={beetleRef} />
        <span className="obj-label">VW Beetle</span>
      </div>
    </>
  );
}

// "No limit" comes first since it's this game's default.
const DURATION_OPTIONS: DropdownOption<number | null>[] = [
  { value: null, label: "No limit", className: "is-untimed" },
  "divider",
];
for (let ms = MIN_ROUND_DURATION_MS; ms <= MAX_ROUND_DURATION_MS; ms += DURATION_STEP_MS) {
  DURATION_OPTIONS.push({ value: ms, label: formatDuration(ms) });
}

function SettingsPanel({ settings, changeSettings }: Pick<Props, "settings" | "changeSettings">) {
  return (
    <div id="lobby-settings-panel" className="lobby-panel lobby-settings-panel">
      <h3>Round settings</h3>
      <div className="lobby-settings-row">
        <span className="lobby-settings-label">Rounds</span>
        <div className="lobby-stepper">
          <button
            className="lobby-stepper-btn"
            type="button"
            aria-label="Fewer rounds"
            disabled={settings.maxRounds <= MIN_ROUNDS}
            onClick={() => changeSettings({ ...settings, maxRounds: Math.max(MIN_ROUNDS, settings.maxRounds - 1) })}
          >
            −
          </button>
          <span className="lobby-stepper-val">{settings.maxRounds}</span>
          <button
            className="lobby-stepper-btn"
            type="button"
            aria-label="More rounds"
            disabled={settings.maxRounds >= MAX_ROUNDS_LIMIT}
            onClick={() => changeSettings({ ...settings, maxRounds: Math.min(MAX_ROUNDS_LIMIT, settings.maxRounds + 1) })}
          >
            +
          </button>
        </div>
      </div>
      <div className="lobby-settings-row">
        <span className="lobby-settings-label">Time per round</span>
        <Dropdown
          value={settings.roundDurationMs}
          options={DURATION_OPTIONS}
          onChange={(roundDurationMs) => changeSettings({ ...settings, roundDurationMs })}
        />
      </div>
    </div>
  );
}
