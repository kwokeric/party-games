import { ChangeGame } from "../../shared/ChangeGame";
import { useState } from "react";
import { RoleCard, Screen } from "./Screen";
import type { Player, RoleDeal } from "./types";

export function RoleView({
  room,
  deal,
  players,
  myId,
  send,
}: {
  room: string | null;
  deal: RoleDeal | null;
  players: Player[];
  myId: string | null;
  send: (message: object) => void;
}) {
  const [flipped, setFlipped] = useState(false);
  const [seen, setSeen] = useState(false);
  const iAmReady = players.find((p) => p.id === myId)?.ready ?? false;

  return (
    <Screen room={room}>
      {/* Tapping just flips the card; it doesn't ready up on its own. If it
          did, the last player to look would get yanked straight to the
          table the instant they tapped, before they'd read the card. */}
      <RoleCard
        deal={deal}
        revealed={flipped}
        onClick={() => {
          setFlipped(!flipped);
          if (!flipped) setSeen(true);
        }}
      />

      <div className="sh-card-actions">
        <button className="lobby-action-btn" type="button" disabled={!seen || iAmReady} onClick={() => send({ type: "ready" })}>
          {iAmReady ? "Waiting…" : "Ready"}
        </button>
      </div>

      <div className="sh-ready-strip">
        {players.map((p) => (
          <div key={p.id} className={"sh-ready-item" + (p.ready ? " is-ready" : "") + (p.id === myId ? " is-me" : "")}>
            <div className="sh-ready-avatar">
              {p.name.trim().charAt(0) || "?"}
              {p.ready && (
                <span className="sh-ready-badge">
                  <svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round">
                    <polyline points="20 6 9 17 4 12" />
                  </svg>
                </span>
              )}
            </div>
            <span className="sh-ready-name">{p.name}</span>
          </div>
        ))}
      </div>
    </Screen>
  );
}

export function TableView({
  room,
  amHost,
  players,
  onSeeBoard,
  send,
}: {
  room: string | null;
  amHost: boolean;
  players: Player[];
  onSeeBoard: () => void;
  send: (message: object) => void;
}) {
  return (
    <Screen room={room}>
      <div className="sh-table-message">
        <p>Everyone's seen their role. Nominate a Chancellor and vote it in below.</p>
      </div>
      <div className="sh-card-actions">
        <button className="lobby-action-btn" type="button" onClick={onSeeBoard}>
          See the board
        </button>
        {amHost ? (
          <>
            <button className="lobby-action-btn" type="button" onClick={() => send({ type: "reset" })}>
              Deal again
            </button>
            <ChangeGame gameId="secret-hitler" players={players} className="lobby-action-btn sh-change-btn" />
          </>
        ) : (
          <p className="lobby-waiting">Waiting for the host to deal a new round…</p>
        )}
      </div>
    </Screen>
  );
}
