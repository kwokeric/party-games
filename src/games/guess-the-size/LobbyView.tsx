import { useRef } from "react";
import { Lobby } from "../../shared/Lobby";
import { StableText } from "../../shared/StableText";
import { durationOptions, formatDuration, TournamentSettingsPanel } from "../../shared/TournamentSettings";
import { useSvgText } from "../../shared/useSvgText";
import { ObjectVisual, useFixedSize } from "./drawing";
import { DIFFICULTIES, DIFFICULTY_TITLES, DURATION_STEP_MS, MAX_ROUND_DURATION_MS, MAX_ROUNDS_LIMIT, MIN_ROUND_DURATION_MS, MIN_ROUNDS, type Difficulty } from "./rules";
import type { Player, Settings } from "./types";

type Props = {
  room: string | null;
  players: Player[];
  myId: string | null;
  settings: Settings;
  send: (message: object) => void;
  changeSettings: (next: Settings) => void;
};

const DIFFICULTY_SUBS: Record<Difficulty, string> = {
  normal: "Sizes are shown in meters",
  hardcore: "No meters, judge by eye",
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
          <li>On Hardcore, no sizes are shown in meters until the results.</li>
        </>
      }
      settings={
        amHost ? (
          <TournamentSettingsPanel
            settings={settings}
            changeSettings={(next) => changeSettings({ ...settings, ...next })}
            minRounds={MIN_ROUNDS}
            maxRounds={MAX_ROUNDS_LIMIT}
            durations={DURATION_OPTIONS}
          >
            <div className="lobby-settings-row">
              <div>
                <span className="lobby-settings-label">Difficulty</span>
                <StableText className="gts-set-sub" options={DIFFICULTY_SUBS} current={settings.difficulty} />
              </div>
              <div className="gts-seg" role="group" aria-label="Difficulty">
                {DIFFICULTIES.map((d) => (
                  <button
                    key={d}
                    type="button"
                    className={d === settings.difficulty ? "is-selected" : undefined}
                    aria-pressed={d === settings.difficulty}
                    onClick={() => changeSettings({ ...settings, difficulty: d })}
                  >
                    {DIFFICULTY_TITLES[d]}
                  </button>
                ))}
              </div>
            </div>
          </TournamentSettingsPanel>
        ) : (
          <p id="lobby-settings-summary" className="lobby-settings-summary">
            {DIFFICULTY_TITLES[settings.difficulty]} · {settings.maxRounds} rounds · {formatDuration(settings.roundDurationMs)} per round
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

// "No limit" comes first since it's this game's default.
const DURATION_OPTIONS = durationOptions(MIN_ROUND_DURATION_MS, MAX_ROUND_DURATION_MS, DURATION_STEP_MS, "first");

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
