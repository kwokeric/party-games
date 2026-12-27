import { Lobby } from "../../shared/Lobby";
import { StableText } from "../../shared/StableText";
import { DIFFICULTIES, DIFFICULTY_TITLES, KINDS, KIND_TITLES, MAX_ROUNDS, MIN_ROUNDS, type Difficulty, type Kind, type Settings } from "./rules";
import type { Player } from "./types";

type Props = {
  room: string | null;
  players: Player[];
  myId: string | null;
  settings: Settings;
  send: (message: object) => void;
  changeSettings: (next: Settings) => void;
};

// A few dots, an angle and a split line: a taste of the rounds.
const PREVIEW_DOTS = [
  [34, 40], [48, 30], [40, 58], [58, 48], [28, 70], [66, 66], [52, 78], [72, 36], [24, 50], [62, 90],
  [80, 54], [44, 96], [86, 80], [36, 116], [70, 112], [92, 104], [54, 126], [20, 98], [82, 130], [30, 136],
];

export function LobbyView({ room, players, myId, settings, send, changeSettings }: Props) {
  const me = players.find((p) => p.id === myId);
  const amHost = me?.isHost ?? false;
  const host = players.find((p) => p.isHost);
  const noKinds = settings.kinds.length === 0;

  let hint: string | undefined;
  if (!amHost) hint = noKinds ? "Waiting for the host to pick a minigame…" : `Waiting for ${host?.name ?? "the host"} to start the game`;
  else if (noKinds) hint = "Pick at least one minigame.";

  return (
    <Lobby
      gameId="eyeball"
      title="Eyeball"
      room={room}
      preview={
        <svg className="eb-preview" viewBox="0 0 360 170" aria-hidden="true">
          {PREVIEW_DOTS.map(([x, y], i) => (
            <circle key={i} cx={x + 6} cy={y + 6} r="5" fill="#1f1d1a" />
          ))}
          <line x1="150" y1="130" x2="250" y2="130" stroke="#b9b4aa" strokeWidth="7" strokeLinecap="round" />
          <line x1="150" y1="130" x2="214" y2="48" stroke="#1f6feb" strokeWidth="7" strokeLinecap="round" />
          <path d="M 190 130 A 40 40 0 0 0 175 98" fill="none" stroke="#1f6feb" strokeWidth="3" />
          <circle cx="150" cy="130" r="7" fill="#1f1d1a" />
          <line x1="282" y1="150" x2="330" y2="24" stroke="#1f1d1a" strokeWidth="6" strokeLinecap="round" />
          <circle cx="282" cy="150" r="9" fill="#1f6feb" />
          <circle cx="300" cy="103" r="11" fill="#ffffff" stroke="#1f6feb" strokeWidth="4" />
        </svg>
      }
      howTo={
        <>
          <li>Quick tests of your eye, picked at random: count dots, slice shapes, fill glasses, keep a beat and more.</li>
          <li>Watch closely, then give your best guess before the timer runs out.</li>
          <li>Each round is scored out of 100 for how close you get. Best average at the end wins.</li>
        </>
      }
      settings={
        amHost ? (
          <SettingsPanel settings={settings} changeSettings={changeSettings} />
        ) : (
          <p id="lobby-settings-summary" className="lobby-settings-summary">
            {settingsChips(settings).join(" · ")}
          </p>
        )
      }
      players={players}
      myId={myId}
      hint={hint}
      action={
        amHost
          ? { label: "Start game", onClick: () => send({ type: "start" }), disabled: noKinds }
          : { label: me?.ready ? "Not ready" : "Ready up", onClick: () => send({ type: "ready" }), active: me?.ready }
      }
    />
  );
}

const DIFFICULTY_SUBS: Record<Difficulty, string> = {
  normal: "More to go on in every minigame",
  hardcore: "Quick flashes and no help",
};

function SettingsPanel({ settings, changeSettings }: Pick<Props, "settings" | "changeSettings">) {
  const { kinds, rounds, difficulty } = settings;
  const allOn = kinds.length === KINDS.length;
  const setRounds = (n: number) => changeSettings({ ...settings, rounds: Math.min(MAX_ROUNDS, Math.max(MIN_ROUNDS, n)) });
  // Kept in the lobby's order, as the server keeps them.
  const toggle = (kind: Kind) => {
    const on = (k: Kind) => (k === kind ? !kinds.includes(kind) : kinds.includes(k));
    changeSettings({ ...settings, kinds: KINDS.filter(on) });
  };

  const roundsSubs = {
    none: "Pick a minigame below",
    few: `A random ${rounds} of ${kinds.length} minigames`,
    each: "One of each minigame",
    lone: "The same minigame every round",
    repeats: "Some come up more than once",
  };
  let roundsSub: keyof typeof roundsSubs = "each";
  if (kinds.length === 0) roundsSub = "none";
  else if (rounds < kinds.length) roundsSub = "few";
  else if (rounds > kinds.length) roundsSub = kinds.length === 1 ? "lone" : "repeats";

  return (
    <div id="lobby-settings-panel" className="lobby-panel">
      <h3>Game settings</h3>
      <div className="eb-set-row">
        <div>
          <div className="eb-set-label">Difficulty</div>
          <StableText className="eb-set-sub" options={DIFFICULTY_SUBS} current={difficulty} />
        </div>
        <div className="eb-seg" role="group" aria-label="Difficulty">
          {DIFFICULTIES.map((d) => (
            <button
              key={d}
              type="button"
              className={d === difficulty ? "is-selected" : undefined}
              aria-pressed={d === difficulty}
              onClick={() => changeSettings({ ...settings, difficulty: d })}
            >
              {DIFFICULTY_TITLES[d]}
            </button>
          ))}
        </div>
      </div>
      <div className="eb-set-row">
        <div>
          <div className="eb-set-label">Rounds</div>
          <StableText className="eb-set-sub" options={roundsSubs} current={roundsSub} />
        </div>
        <div className="lobby-stepper">
          <button className="lobby-stepper-btn" type="button" aria-label="Fewer rounds" disabled={rounds <= MIN_ROUNDS} onClick={() => setRounds(rounds - 1)}>
            −
          </button>
          <span className="lobby-stepper-val">{rounds}</span>
          <button className="lobby-stepper-btn" type="button" aria-label="More rounds" disabled={rounds >= MAX_ROUNDS} onClick={() => setRounds(rounds + 1)}>
            +
          </button>
        </div>
      </div>
      <div className="eb-set-row is-kinds">
        <div className="eb-set-label">Minigames</div>
        <span className={"eb-kinds-count" + (kinds.length === 0 ? " is-empty" : "")}>
          {kinds.length} of {KINDS.length}
        </span>
        <button className="eb-link-btn" type="button" onClick={() => changeSettings({ ...settings, kinds: allOn ? [] : [...KINDS] })}>
          {allOn ? "Clear" : "Select all"}
        </button>
      </div>
      <div className="eb-chips">
        {KINDS.map((kind) => (
          <button
            key={kind}
            className={"eb-chip" + (kinds.includes(kind) ? " is-selected" : "")}
            type="button"
            aria-pressed={kinds.includes(kind)}
            onClick={() => toggle(kind)}
          >
            {KIND_TITLES[kind]}
          </button>
        ))}
      </div>
    </div>
  );
}

/** The settings in a few words, for the guests' summary and the Next game card. */
export function settingsChips({ kinds, rounds, difficulty }: Settings): string[] {
  const which =
    kinds.length === KINDS.length ? "All minigames" : kinds.length === 0 ? "No minigames" : kinds.map((k) => KIND_TITLES[k]).join(", ");
  return [DIFFICULTY_TITLES[difficulty], `${rounds} round${rounds === 1 ? "" : "s"}`, which];
}
