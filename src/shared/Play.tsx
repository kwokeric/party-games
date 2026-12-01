import type { ReactNode } from "react";
import { goHome } from "./Lobby";
import { BackIcon } from "./icons";

// The frame every in-game screen shares (styled by /shared/play.css): a
// top bar with the game title and room code, the scrolling cards, and a
// bar pinned to the bottom for the main action.

export function PlayView({ children, cta }: { children: ReactNode; cta?: ReactNode }) {
  return (
    <section className="view play-view">
      <div className="play-shell">{children}</div>
      {cta && (
        <div className="play-cta">
          <div className="play-cta-inner">{cta}</div>
        </div>
      )}
    </section>
  );
}

export function PlayTopbar({ title, subtitle, room }: { title: string; subtitle: string; room: string | null }) {
  return (
    <header className="play-topbar">
      <button className="play-back-btn" type="button" aria-label="Back to home" onClick={goHome}>
        <BackIcon size={16} />
      </button>
      <div className="play-title">
        <h1>{title}</h1>
        <p>{subtitle}</p>
      </div>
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
