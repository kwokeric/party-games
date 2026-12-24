import { useState } from "react";
import { Lobby, type LobbyAction } from "../../shared/Lobby";
import { maxImposters } from "./rules";
import type { Table } from "./table";
import type { RoomState, Settings } from "./types";

type Props = {
  room: string | null;
  state: RoomState;
  table: Table;
  send: (message: object) => void;
  changeSettings: (patch: Partial<Settings>) => void;
};

export function LobbyView({ room, state, table, send, changeSettings }: Props) {
  const { players, settings, minPlayers, maxPlayers } = state;
  const { amHost, me, host } = table;
  const spectating = state.phase !== "lobby";
  const count = players.length;

  const inRange = count >= minPlayers && count <= maxPlayers;
  const hasCategories = settings.categories.length > 0;
  const allReady = players.filter((p) => !p.isHost && p.connected).every((p) => p.ready);
  const iAmReady = me?.ready ?? false;

  let hint = "";
  if (spectating) {
    hint = "You'll be dealt in when the next round starts.";
  } else if (count < minPlayers) {
    hint = `Need at least ${minPlayers} players (${count} so far).`;
  } else if (count > maxPlayers) {
    hint = `Too many players for one game, ${maxPlayers} max (${count} joined).`;
  } else if (!hasCategories) {
    hint = amHost ? "Pick at least one category." : "Waiting for the host to pick a category…";
  } else if (amHost && !allReady) {
    hint = "Waiting for everyone to ready up.";
  } else if (!amHost && iAmReady) {
    hint = `Waiting for ${host?.name ?? "the host"} to start the round…`;
  }

  let action: LobbyAction | null = null;
  if (!spectating && amHost) {
    action = { label: "Start round", onClick: () => send({ type: "start" }), disabled: !inRange || !hasCategories || !allReady };
  } else if (!spectating) {
    action = { label: iAmReady ? "Not ready" : "Ready up", onClick: () => send({ type: "ready" }), active: iAmReady };
  }

  const showPanel = amHost && !spectating;

  return (
    <Lobby
      gameId="imposter"
      title="Imposter"
      room={room}
      subtitle={spectating ? "A round is in progress" : "Waiting for players to join"}
      preview={
        <>
          <div className="imp-preview-card is-word is-left">
            <small>The word</small>
            <b>PIZZA</b>
          </div>
          <div className="imp-preview-card is-word is-imposter">
            <small>You're the</small>
            <b>IMPOSTER</b>
          </div>
          <div className="imp-preview-card is-word is-right">
            <small>The word</small>
            <b>PIZZA</b>
          </div>
        </>
      }
      howTo={
        <>
          <li>Everyone gets the same secret word except the imposter, who only gets a loosely related hint.</li>
          <li>Go around the circle in person. Each player says one word related to the secret word.</li>
          <li>Then everyone votes on who the imposter is. The imposter wins by staying hidden, or by guessing the word once caught.</li>
          <li>
            With 2 or 3 imposters, not even they know who the others are. Whoever is voted out is revealed, then everyone left gives a new clue and
            votes again. The crew has to catch them all, and loses on its second wrong vote. A tie counts as wrong.
          </li>
        </>
      }
      settings={
        showPanel ? (
          <SettingsPanel state={state} changeSettings={changeSettings} />
        ) : (
          <p id="lobby-settings-summary" className="lobby-settings-summary">
            {settingsSummary(state)}
          </p>
        )
      }
      players={players}
      myId={table.myId}
      maxPlayers={maxPlayers}
      showReady={!spectating}
      hint={hint}
      action={action}
    />
  );
}

function SettingsPanel({ state, changeSettings }: Pick<Props, "state" | "changeSettings">) {
  const { settings, categories } = state;
  const count = state.players.length;
  const max = maxImposters(count);
  const imposters = effectiveImposterCount(state.settings, count);
  const allSelected = categories.length > 0 && categories.every((c) => settings.categories.includes(c.id));
  // The category pills fold away behind one row, so they don't push the
  // player list down the page.
  const [catsOpen, setCatsOpen] = useState(false);
  const onNames = categories.filter((c) => settings.categories.includes(c.id)).map((c) => c.name);
  const offNames = categories.filter((c) => !settings.categories.includes(c.id)).map((c) => c.name);
  let catsSummary: string;
  if (allSelected) catsSummary = "All categories on";
  else if (onNames.length === 0) catsSummary = "None on yet. Pick at least one";
  else if (offNames.length <= onNames.length) catsSummary = `Off: ${offNames.join(", ")}`;
  else catsSummary = `On: ${onNames.join(", ")}`;

  // Kept in the list's order, as the server keeps them, so the server's
  // copy matches what's on screen.
  function toggleCategory(id: string) {
    const on = (c: string) => (c === id ? !settings.categories.includes(id) : settings.categories.includes(c));
    changeSettings({ categories: categories.map((c) => c.id).filter(on) });
  }

  return (
    <div id="lobby-settings-panel" className="lobby-panel">
      <h3>Round settings</h3>
      <div className="imp-set-row">
        <div>
          <div className="imp-set-label">Imposters</div>
          <div className="imp-set-sub">
            Up to {max} with {count} player{count === 1 ? "" : "s"}
          </div>
        </div>
        <div className="lobby-stepper">
          <button
            className="lobby-stepper-btn"
            type="button"
            aria-label="Fewer imposters"
            disabled={imposters <= 1}
            onClick={() => changeSettings({ imposterCount: imposters - 1 })}
          >
            −
          </button>
          <span className="lobby-stepper-val">{imposters}</span>
          <button
            className="lobby-stepper-btn"
            type="button"
            aria-label="More imposters"
            disabled={imposters >= max}
            onClick={() => changeSettings({ imposterCount: imposters + 1 })}
          >
            +
          </button>
        </div>
      </div>
      <div className="imp-set-row">
        <div>
          <div className="imp-set-label">Imposter gets a hint</div>
          <div className="imp-set-sub">A loosely related word, like "Italy" for Pizza</div>
        </div>
        <Toggle label="Imposter gets a hint" on={settings.imposterHint} onClick={() => changeSettings({ imposterHint: !settings.imposterHint })} />
      </div>
      <div className="imp-set-row">
        <div>
          <div className="imp-set-label">Show category</div>
          <div className="imp-set-sub">Everyone, imposter included, sees the category</div>
        </div>
        <Toggle label="Show category" on={settings.showCategory} onClick={() => changeSettings({ showCategory: !settings.showCategory })} />
      </div>
      <button
        className={"imp-cats-head" + (catsOpen ? " is-open" : "")}
        type="button"
        aria-expanded={catsOpen}
        aria-controls="imp-cats-body"
        onClick={() => setCatsOpen(!catsOpen)}
      >
        <span className="imp-set-label">Categories</span>
        <span className={"imp-cats-count" + (onNames.length === 0 ? " is-empty" : "")}>
          {onNames.length} of {categories.length}
        </span>
        <svg className="imp-cats-chevron" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <polyline points="6 9 12 15 18 9" />
        </svg>
      </button>
      {catsOpen ? (
        <div id="imp-cats-body">
          <div className="imp-cats-tools">
            <button
              className="imp-link-btn"
              type="button"
              onClick={() => changeSettings({ categories: allSelected ? [] : categories.map((c) => c.id) })}
            >
              {allSelected ? "Clear" : "Select all"}
            </button>
          </div>
          <div className="imp-chips">
            {categories.map((cat) => (
              <button
                key={cat.id}
                className={"imp-chip" + (settings.categories.includes(cat.id) ? " is-selected" : "")}
                type="button"
                aria-pressed={settings.categories.includes(cat.id)}
                onClick={() => toggleCategory(cat.id)}
              >
                {cat.name}
              </button>
            ))}
          </div>
        </div>
      ) : (
        <p id="imp-cats-body" className={"imp-cats-summary" + (onNames.length === 0 ? " is-empty" : "")}>
          {catsSummary}
        </p>
      )}
    </div>
  );
}

function Toggle({ label, on, onClick }: { label: string; on: boolean; onClick: () => void }) {
  return <button className="imp-toggle" type="button" role="switch" aria-label={label} aria-checked={on} onClick={onClick} />;
}

// The host's stored count can be higher than this headcount allows (it's
// clamped at deal time), so the lobby always shows what would actually be
// dealt right now.
function effectiveImposterCount(settings: Settings, count: number) {
  return Math.min(settings.imposterCount, maxImposters(count));
}

function settingsSummary({ settings, categories, players }: RoomState) {
  const imposters = effectiveImposterCount(settings, players.length);
  const allSelected = categories.length > 0 && categories.every((c) => settings.categories.includes(c.id));
  const catNames = categories.filter((c) => settings.categories.includes(c.id)).map((c) => c.name);
  return [
    `${imposters} imposter${imposters === 1 ? "" : "s"}`,
    `hint ${settings.imposterHint ? "on" : "off"}`,
    allSelected ? "all categories" : catNames.join(", ") || "no categories",
  ].join(" · ");
}
