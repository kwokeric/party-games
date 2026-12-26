import { useEffect, useLayoutEffect, useState, type CSSProperties, type ReactNode } from "react";
import { ChangeGame } from "./ChangeGame";
import { GAMES, playersLabel } from "./games";
import { playerColor, playerTilt } from "./Avatar";
import { BackIcon, CheckIcon, CopyIcon, LogoIcon } from "./icons";

// The lobby every game shares (styled by shared/lobby.css): top bar, the
// banner with the room code, the Preview / How to play card, the game's
// own settings, and the player list with the start bar. Same markup as the
// vanilla pages, so the same CSS applies.

export type LobbyPlayer = {
  id: string;
  name: string;
  isHost?: boolean;
  ready?: boolean;
  /** false shows them as "(away)": their seat is kept for a while. */
  connected?: boolean;
};

export type LobbyAction = {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  /** Shows the button in its "ready" state (the ready toggle when on). */
  active?: boolean;
};

export type LobbyProps = {
  /** The game's id in the games registry (for its tile and player range). */
  gameId: string;
  title: string;
  room: string | null;
  /** Under the title. Defaults to "Waiting for players to join". */
  subtitle?: ReactNode;
  /** Contents of the Preview pane's stage. */
  preview: ReactNode;
  previewClassName?: string;
  /** The How to play steps, as <li> elements. */
  howTo: ReactNode;
  /**
   * Below the intro card: the host's settings panel, or the summary
   * everyone else sees. The game decides which.
   */
  settings?: ReactNode;
  players: LobbyPlayer[];
  myId: string | null;
  maxPlayers?: number;
  /** Shows ready checks and the "N of M ready" count. Default true. */
  showReady?: boolean;
  /** Avatar color for games that assign players their own colors. */
  colorOf?: (player: LobbyPlayer) => string | undefined;
  /**
   * Replaces the player list (its heading and rows), for games that show
   * players their own way, such as in teams. The start bar stays.
   */
  roster?: ReactNode;
  /** The line in the start bar ("Need at least 3 players"...). */
  hint?: string;
  /** The start bar's button: Start for the host, Ready up for everyone else. */
  action?: LobbyAction | null;
};

export function Lobby(props: LobbyProps) {
  const { gameId, title, room, subtitle = "Waiting for players to join" } = props;
  const game = GAMES.find((g) => g.id === gameId);

  // The lobby goes away when a game starts, and the game's first screen
  // takes its place in the same window. A long lobby may be scrolled all
  // the way down, so start the game at the top instead. (A layout effect,
  // so it happens before the new screen is painted.)
  useLayoutEffect(() => () => window.scrollTo(0, 0), []);

  return (
    <section className="view lobby-view">
      <div className="lobby-shell">
        <header className="lobby-topbar">
          <button className="lobby-back-btn" type="button" aria-label="Back to home" onClick={goHome}>
            <BackIcon size={18} />
          </button>
          <a className="lobby-logo" href="/">
            <LogoIcon />
            Party Games
          </a>
        </header>

        <section className="lobby-banner">
          <div className="lobby-banner-game">
            <div
              className="lobby-game-tile"
              aria-hidden="true"
              style={game ? { background: game.tile.tint, transform: `rotate(${game.tile.tilt})` } : undefined}
              // The registry's icons are static SVG markup written in this repo.
              dangerouslySetInnerHTML={game ? { __html: game.icon } : undefined}
            />
            <div>
              <h1>{title}</h1>
              <p>
                <span>{subtitle}</span>
                {game && (
                  <>
                    {" · "}
                    <span className="lobby-game-range">{playersLabel(game)}</span>
                  </>
                )}
              </p>
            </div>
          </div>
          <div className="lobby-code">
            <span className="lobby-code-label">Room code</span>
            <div className="lobby-code-row">
              <span className="lobby-code-box">{room ?? "(none)"}</span>
              <CopyCodeButton room={room} />
            </div>
          </div>
        </section>

        <div className="lobby-columns">
          <div className="lobby-main">
            <IntroCard preview={props.preview} previewClassName={props.previewClassName} howTo={props.howTo} />
            {props.settings}
          </div>

          <aside className="lobby-panel lobby-players-panel">
            <PlayerList {...props} />
          </aside>
        </div>
      </div>
    </section>
  );
}

export function goHome() {
  location.href = "/";
}

function IntroCard({
  preview,
  previewClassName,
  howTo,
}: {
  preview: ReactNode;
  previewClassName?: string;
  howTo: ReactNode;
}) {
  const [pane, setPane] = useState<"preview" | "howto">("preview");
  const tab = (id: typeof pane, label: string) => (
    <button type="button" className={pane === id ? "is-active" : undefined} aria-selected={pane === id} onClick={() => setPane(id)}>
      {label}
    </button>
  );
  return (
    <div className="lobby-panel lobby-intro-card">
      <div className="lobby-intro-tabs">
        {tab("preview", "Preview")}
        {tab("howto", "How to play")}
      </div>
      <div className="lobby-intro-panes">
        <div className={"lobby-intro-pane" + (pane === "preview" ? " is-active" : "")}>
          <h3>Preview</h3>
          <div className={"lobby-preview-stage" + (previewClassName ? ` ${previewClassName}` : "")}>{preview}</div>
        </div>
        <div className={"lobby-intro-pane" + (pane === "howto" ? " is-active" : "")}>
          <h3>How to play</h3>
          <ol className="lobby-howto-list">{howTo}</ol>
        </div>
      </div>
    </div>
  );
}

// The host counts as ready, since they're the one who starts the game.
function PlayerList(props: LobbyProps) {
  const { gameId, players, myId, showReady = true, roster, hint, action } = props;
  const amHost = players.find((p) => p.id === myId)?.isHost ?? false;
  const readyCount = players.filter((p) => p.isHost || p.ready).length;
  return (
    <>
      {roster ?? <PlayerRows {...props} />}
      <div className={"lobby-start-bar" + (amHost ? " has-change" : "")}>
        <div className="lobby-start-status">
          <strong className="lobby-ready-count" hidden={!showReady || players.length === 0}>
            {readyCount} of {players.length} ready
          </strong>
          <p className="lobby-hint" hidden={!hint}>
            {hint}
          </p>
        </div>
        {amHost && <ChangeGame gameId={gameId} players={players} className="lobby-change-btn" />}
        {action && (
          <button
            className={"lobby-action-btn" + (action.active ? " is-ready" : "")}
            type="button"
            disabled={action.disabled}
            onClick={action.onClick}
          >
            {action.label}
          </button>
        )}
      </div>
    </>
  );
}

function PlayerRows({ players, myId, maxPlayers, showReady = true, colorOf }: LobbyProps) {
  return (
    <>
      <div className="lobby-players-head">
        <h3>Players</h3>
        <span className="lobby-player-count">{maxPlayers ? `${players.length} / ${maxPlayers}` : `${players.length} joined`}</span>
      </div>
      <ul className="lobby-player-list">
        {players.map((p, i) => {
          const isReady = showReady && (p.isHost || p.ready);
          const left = p.connected === false;
          const avatarStyle: CSSProperties & Record<"--tilt", string> = {
            background: colorOf?.(p) ?? playerColor(i),
            "--tilt": playerTilt(i),
          };
          return (
            <li key={p.id} className={"lobby-player-row" + (isReady ? " is-ready" : "") + (left ? " is-left" : "")}>
              <span className="lobby-avatar" style={avatarStyle}>
                {p.name.trim().charAt(0) || "?"}
              </span>
              <span className="lobby-player-name">
                {p.name}
                {(left || p.id === myId) && <span className="lobby-player-note">{left ? " (away)" : " (you)"}</span>}
              </span>
              {p.isHost && <span className="lobby-host-badge">HOST</span>}
              {showReady && (
                <span className="lobby-player-status">
                  {isReady ? (
                    <>
                      <CheckIcon size={12} strokeWidth={3.5} />
                      Ready
                    </>
                  ) : (
                    "Waiting"
                  )}
                </span>
              )}
            </li>
          );
        })}
      </ul>
    </>
  );
}

function CopyCodeButton({ room }: { room: string | null }) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 1200);
    return () => clearTimeout(timer);
  }, [copied]);

  async function copy() {
    if (!room) return;
    try {
      await navigator.clipboard.writeText(room);
      setCopied(true);
    } catch {
      // Clipboard access can fail (permissions, insecure context); the code
      // is already on screen, so this is a nice-to-have only.
    }
  }

  return (
    <button className="lobby-copy-btn" type="button" aria-label="Copy room code" onClick={copy}>
      {copied ? (
        <>
          <CheckIcon size={16} strokeWidth={2.5} />
          Copied
        </>
      ) : (
        <>
          <CopyIcon />
          Copy
        </>
      )}
    </button>
  );
}
