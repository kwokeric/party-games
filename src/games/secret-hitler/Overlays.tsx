import { useState } from "react";
import { ChangeGame } from "../../shared/ChangeGame";
import type { WinResult } from "./board";
import { RoleCard } from "./Screen";
import type { Player, RoleDeal } from "./types";

function CloseIcon({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="#ffffff" strokeWidth="2.5" strokeLinecap="round">
      <line x1="5" y1="5" x2="19" y2="19" />
      <line x1="19" y1="5" x2="5" y2="19" />
    </svg>
  );
}

/**
 * The win announcement sits on top of the board rather than replacing it,
 * so the board stays visible underneath. Minimizing collapses it to a pill
 * instead of dismissing it, since the game really is over.
 */
export function WinOverlay({
  result,
  minimized,
  setMinimized,
  amHost,
  players,
  send,
}: {
  result: WinResult;
  minimized: boolean;
  setMinimized: (minimized: boolean) => void;
  amHost: boolean;
  players: Player[];
  send: (message: object) => void;
}) {
  const liberalWin = result.winner === "liberal";
  return (
    <div className="sh-win-overlay">
      {minimized ? (
        <button className="sh-win-overlay-pill" type="button" onClick={() => setMinimized(false)}>
          {liberalWin ? "🏆 Liberals win — tap to view" : "🏆 Fascists win — tap to view"}
        </button>
      ) : (
        <div className="sh-win-overlay-panel">
          <button className="sh-win-overlay-minimize" type="button" aria-label="Minimize" onClick={() => setMinimized(true)}>
            <CloseIcon size={14} />
          </button>
          <div className={"sh-win-overlay-title " + (liberalWin ? "is-liberal" : "is-fascist")}>{liberalWin ? "Liberals win!" : "Fascists win!"}</div>
          <p className="sh-win-overlay-reason">{result.reason}</p>
          <div className="sh-card-actions">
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
        </div>
      )}
    </div>
  );
}

/** A peek at your own role from the board. Starts face-down each time. */
export function MyCardOverlay({ deal, onClose }: { deal: RoleDeal | null; onClose: () => void }) {
  const [revealed, setRevealed] = useState(false);
  return (
    <div
      className="sh-modal-overlay"
      onClick={(event) => {
        // Tapping the dark backdrop (not the card or the close button) closes it.
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="sh-modal-panel">
        <button className="sh-modal-close" type="button" aria-label="Close" onClick={onClose}>
          <CloseIcon size={16} />
        </button>
        <RoleCard deal={deal} revealed={revealed} onClick={() => setRevealed(!revealed)} />
      </div>
    </div>
  );
}
