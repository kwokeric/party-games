import type { CSSProperties, ReactNode } from "react";
import { goHome } from "./Lobby";
import { BackIcon } from "./icons";
import { useCountdown } from "./useCountdown";
import type { GameConnection } from "./useGameConnection";

// The frame every in-game screen shares (styled by /shared/play.css): a
// top bar with the game title and room code, the scrolling cards, and a
// bar pinned to the bottom for the main action.

export function PlayView({ children, cta, className }: { children: ReactNode; cta?: ReactNode; className?: string }) {
  return (
    <section className={"view play-view" + (className ? ` ${className}` : "")}>
      <div className="play-shell">{children}</div>
      {cta && (
        <div className="play-cta">
          <div className="play-cta-inner">{cta}</div>
        </div>
      )}
    </section>
  );
}

/** `extra` goes between the title and the room code (a countdown, say). */
export function PlayTopbar({ title, subtitle, room, extra }: { title: string; subtitle: string; room: string | null; extra?: ReactNode }) {
  return (
    <header className="play-topbar">
      <button className="play-back-btn" type="button" aria-label="Back to home" onClick={goHome}>
        <BackIcon size={16} />
      </button>
      <div className="play-title">
        <h1>{title}</h1>
        <p>{subtitle}</p>
      </div>
      {extra}
      <span className="play-code">{room ?? "(none)"}</span>
    </header>
  );
}

/** The pinned bar's note: a bold first line (optional) and a quieter second. */
export function CtaNote({ strong, text }: { strong?: string; text?: string }) {
  if (!strong && !text) return null;
  return (
    <p className="play-cta-note">
      {strong && <strong>{strong}</strong>}
      {text && <span>{text}</span>}
    </p>
  );
}

/**
 * The round's countdown ring (styled by /shared/play.css). Turns red for the
 * last five seconds and pulses once a second, if the game's CSS defines
 * `.countdown-ring.urgent`. `onZero` runs once when it reaches zero.
 */
export function CountdownRing({
  connection,
  endsAt,
  durationMs,
  onZero,
  className,
}: {
  connection: Pick<GameConnection, "timeUp">;
  endsAt: number;
  durationMs: number;
  onZero?: () => void;
  className?: string;
}) {
  const { remainingMs, seconds } = useCountdown(connection, endsAt, durationMs, onZero);
  const urgent = remainingMs > 0 && seconds <= 5;
  const style = {
    "--pct": String(durationMs > 0 ? Math.round((remainingMs / durationMs) * 100) : 100),
    "--ring-color": urgent ? "#c0392b" : "#1f6feb",
  } as CSSProperties;
  // A new key each urgent second remounts the ring, restarting the pulse.
  return (
    <div key={urgent ? `urgent-${seconds}` : "calm"} className={"countdown-ring" + (className ? ` ${className}` : "") + (urgent ? " urgent" : "")} style={style}>
      <div className="countdown-ring-inner">{seconds}</div>
    </div>
  );
}

/** "Connected" with a green dot, or "Disconnected" with a red one (styled by each game as .guess-dot). */
export function ConnectionStatus({ connected }: { connected: boolean }) {
  return (
    <span className="play-connection">
      <span className={"guess-dot " + (connected ? "connected" : "disconnected")} />
      <span>{connected ? "Connected" : "Disconnected"}</span>
    </span>
  );
}

/** One segment per round, filled in up to the current one. */
export function RoundTrack({ roundNumber, maxRounds }: { roundNumber: number; maxRounds: number }) {
  return (
    <div className="round-track">
      {Array.from({ length: maxRounds }, (_, i) => (
        <span key={i} className={i < roundNumber ? "done" : undefined} />
      ))}
    </div>
  );
}
