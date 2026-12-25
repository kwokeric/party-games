import { useState, type ReactNode } from "react";
import { Avatar } from "../../shared/Avatar";
import { CountdownRing, PlayTopbar } from "../../shared/Play";
import type { GameConnection } from "../../shared/useGameConnection";
import type { Table } from "./App";

/** A player's avatar tile in their game-long color, matching their pins. */
export function PlayerAvatar({ table, id, name }: { table: Table; id: string | null; name?: string }) {
  return <Avatar name={name ?? table.nameOf(id)} index={table.indexOf(id)} color={table.colorOf(id)} />;
}

/** The top bar, with the countdown (if this step has one) beside the room code. */
export function Topbar({
  table,
  connection,
  subtitle,
  endsAt,
  durationMs,
}: {
  table: Table;
  connection?: GameConnection;
  subtitle: string;
  endsAt?: number | null;
  durationMs?: number | null;
}) {
  const timer =
    connection && endsAt && durationMs ? (
      <CountdownRing connection={connection} endsAt={endsAt} durationMs={durationMs} className="hc-timer" />
    ) : null;
  return <PlayTopbar title="Hues and Clues" subtitle={subtitle} room={table.room} extra={timer} />;
}

/** The pinned bar's swatch and two lines ("Selected", "Column U · Row 12"). */
export function Note({ swatch, kicker, label }: { swatch?: string; kicker: ReactNode; label: ReactNode }) {
  return (
    <div className="hc-note">
      <span className="hc-swatch" style={{ background: swatch ?? "" }} />
      <div>
        <small>{kicker}</small>
        <b>{label}</b>
      </div>
    </div>
  );
}

/** The clue box and its send button, which locks both once the clue is sent. */
export function useClue(send: (message: object) => void, type: "submit-clue" | "submit-clue2") {
  const [text, setText] = useState("");
  const [sent, setSent] = useState(false);
  function submit() {
    const clue = text.trim();
    if (!clue || sent) return;
    send({ type, text: clue });
    setSent(true);
  }
  const input = (ariaLabel: string, hint: string) => (
    <label className="hc-input-wrap">
      <input
        className="hc-input"
        type="text"
        maxLength={24}
        placeholder="Your clue"
        aria-label={ariaLabel}
        value={text}
        disabled={sent}
        onChange={(e) => {
          setText(e.target.value);
          // Used as the clue if time runs out before it's sent.
          send({ type: "draft", text: e.target.value });
        }}
      />
      <span>{hint}</span>
    </label>
  );
  const button = (
    <button className="play-btn" type="button" disabled={sent || !text.trim()} onClick={submit}>
      {sent ? "Waiting…" : "Send clue"}
    </button>
  );
  return { input, button };
}
