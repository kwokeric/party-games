import type { ReactNode } from "react";
import { Dropdown, type DropdownOption } from "./Dropdown";
import { SettingsIcon } from "./icons";

// The host's settings for the scored, fixed-length games (Guess the Size,
// Match the Color): how many rounds, and how long each one lasts. Styled
// by each game's lobby.css.

export type TournamentSettings = { maxRounds: number; roundDurationMs: number | null };

export function formatDuration(ms: number | null) {
  return ms === null ? "No limit" : `${ms / 1000}s`;
}

/**
 * The time-per-round choices from `min` to `max` in `step`s, plus "No
 * limit" either first (when it's the game's default) or last.
 */
export function durationOptions(min: number, max: number, step: number, untimed: "first" | "last") {
  const timed: DropdownOption<number | null>[] = [];
  for (let ms = min; ms <= max; ms += step) timed.push({ value: ms, label: formatDuration(ms) });
  const noLimit: DropdownOption<number | null> = { value: null, label: "No limit", className: "is-untimed" };
  return untimed === "first" ? [noLimit, "divider" as const, ...timed] : [...timed, "divider" as const, noLimit];
}

/** The host's panel: a rounds stepper and a time-per-round dropdown, under any rows of the game's own (`children`). */
export function TournamentSettingsPanel({
  settings,
  changeSettings,
  minRounds,
  maxRounds,
  durations,
  children,
}: {
  settings: TournamentSettings;
  changeSettings: (next: TournamentSettings) => void;
  minRounds: number;
  maxRounds: number;
  durations: DropdownOption<number | null>[];
  children?: ReactNode;
}) {
  const setRounds = (n: number) => changeSettings({ ...settings, maxRounds: Math.min(maxRounds, Math.max(minRounds, n)) });
  return (
    <div id="lobby-settings-panel" className="lobby-panel lobby-settings-panel">
      <h3>Round settings</h3>
      {children}
      <div className="lobby-settings-row">
        <span className="lobby-settings-label">Rounds</span>
        <div className="lobby-stepper">
          <button
            className="lobby-stepper-btn"
            type="button"
            aria-label="Fewer rounds"
            disabled={settings.maxRounds <= minRounds}
            onClick={() => setRounds(settings.maxRounds - 1)}
          >
            −
          </button>
          <span className="lobby-stepper-val">{settings.maxRounds}</span>
          <button
            className="lobby-stepper-btn"
            type="button"
            aria-label="More rounds"
            disabled={settings.maxRounds >= maxRounds}
            onClick={() => setRounds(settings.maxRounds + 1)}
          >
            +
          </button>
        </div>
      </div>
      <div className="lobby-settings-row">
        <span className="lobby-settings-label">Time per round</span>
        <Dropdown
          value={settings.roundDurationMs}
          options={durations}
          onChange={(roundDurationMs) => changeSettings({ ...settings, roundDurationMs })}
        />
      </div>
    </div>
  );
}

/**
 * The host's settings card, last on the final screen (styled by
 * shared/play.css): what "Play again" would use, and an Edit button that
 * takes everyone back to the lobby to adjust it.
 */
export function NextGameCard({ chips, onChange }: { chips: string[]; onChange: () => void }) {
  return (
    <section className="play-next-game" aria-label="Settings for the next game">
      <div className="play-next-game-info">
        <span className="play-next-game-label">Play again with</span>
        <div className="play-next-game-chips">
          {chips.map((chip) => (
            <span key={chip}>{chip}</span>
          ))}
        </div>
      </div>
      <button className="play-next-game-btn" type="button" onClick={onChange}>
        <SettingsIcon />
        Edit
      </button>
    </section>
  );
}

/** A time limit as a card chip, e.g. "30s per round" or "No time limit". */
export function timeChip(ms: number | null, per: string) {
  return ms === null ? "No time limit" : `${formatDuration(ms)} per ${per}`;
}

/** The chips for the scored, fixed-length games. */
export function tournamentChips({ maxRounds, roundDurationMs }: TournamentSettings) {
  return [`${maxRounds} round${maxRounds === 1 ? "" : "s"}`, timeChip(roundDurationMs, "round")];
}

/** What everyone but the host sees in place of the panel. */
export function TournamentSettingsSummary({ settings }: { settings: TournamentSettings }) {
  return (
    <p id="lobby-settings-summary" className="lobby-settings-summary">
      {settings.maxRounds} rounds · {formatDuration(settings.roundDurationMs)} per round
    </p>
  );
}
