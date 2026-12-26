import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import "./change-game.css";
import { blockedReason, GAMES, playersLabel, type PartyMember } from "./games";
import { CheckIcon, CloseIcon, SwapIcon } from "./icons";
import { requestGameChange } from "./useGameConnection";

// The host's "Change game" button, in every lobby and on every final
// screen, and the sheet it opens. The room keeps its code: the server
// opens a fresh lobby for the new game and sends every phone there (see
// "Changing games" in party/game-server.ts).

// No answer after this long: let the host try again.
const GIVE_UP_MS = 8000;

export function ChangeGame({ gameId, players, className }: { gameId: string; players: PartyMember[]; className: string }) {
  const [open, setOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);

  function close() {
    setOpen(false);
    buttonRef.current?.focus();
  }

  return (
    <>
      <button ref={buttonRef} className={className} type="button" aria-haspopup="dialog" onClick={() => setOpen(true)}>
        <SwapIcon />
        Change game
      </button>
      {/* On <body>, because the pinned bar's blur would trap a fixed sheet inside it. */}
      {open && createPortal(<Sheet gameId={gameId} players={players} onClose={close} />, document.body)}
    </>
  );
}

function Sheet({ gameId, players, onClose }: { gameId: string; players: PartyMember[]; onClose: () => void }) {
  const [pickedId, setPickedId] = useState<string | null>(null);
  const [state, setState] = useState<"idle" | "moving" | "failed">("idle");
  const sheetRef = useRef<HTMLElement>(null);

  // Someone may have left or joined since it was picked.
  const picked = GAMES.find((g) => g.id === pickedId && !blockedReason(g, players));

  // The page behind can't scroll or be tabbed into while the sheet is up.
  useEffect(() => {
    const root = document.getElementById("root");
    root?.setAttribute("inert", "");
    document.documentElement.classList.add("cg-open");
    sheetRef.current?.focus();
    return () => {
      root?.removeAttribute("inert");
      document.documentElement.classList.remove("cg-open");
    };
  }, []);

  useEffect(() => {
    if (state !== "moving") return;
    const timer = setTimeout(() => setState("failed"), GIVE_UP_MS);
    return () => clearTimeout(timer);
  }, [state]);

  function move() {
    if (!picked) return;
    setState("moving");
    requestGameChange(picked.id);
  }

  const verb = players.length > 1 ? "Move everyone to" : "Go to";
  let label = "Pick a game";
  if (state === "moving") label = "Moving…";
  else if (picked) label = `${verb} ${picked.title}`;

  return (
    <div className="cg-overlay" onKeyDown={(e) => e.key === "Escape" && onClose()}>
      <div className="cg-scrim" onClick={onClose} />
      <section ref={sheetRef} className="cg-sheet" role="dialog" aria-modal="true" aria-labelledby="cg-title" tabIndex={-1}>
        <header className="cg-head">
          <div>
            <h2 id="cg-title">Change game</h2>
            <p>{players.length > 1 ? "Everyone comes along, same room code" : "Same room code"}</p>
          </div>
          <button className="cg-close" type="button" aria-label="Close" onClick={onClose}>
            <CloseIcon />
          </button>
        </header>
        <ul className="cg-list">
          {GAMES.map((game) => {
            const current = game.id === gameId;
            const blocked = current ? null : blockedReason(game, players);
            const selected = game === picked;
            return (
              <li key={game.id}>
                <button
                  className={"cg-game" + (selected ? " is-picked" : "") + (current || blocked ? " is-off" : "")}
                  type="button"
                  aria-pressed={selected}
                  disabled={current || Boolean(blocked) || state === "moving"}
                  onClick={() => {
                    setPickedId(game.id);
                    setState("idle");
                  }}
                >
                  <span
                    className="cg-tile"
                    aria-hidden="true"
                    style={{ background: game.tile.tint, transform: `rotate(${game.tile.tilt})` }}
                    // The registry's icons are static SVG markup written in this repo.
                    dangerouslySetInnerHTML={{ __html: game.icon }}
                  />
                  <span className="cg-name">
                    <b>{game.title}</b>
                    <small>{blocked ?? playersLabel(game)}</small>
                  </span>
                  {current && <span className="cg-playing">Playing</span>}
                  {selected && (
                    <span className="cg-check">
                      <CheckIcon size={13} />
                    </span>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
        <footer className="cg-foot">
          {state === "failed" && <p role="alert">That didn't work. Please try again.</p>}
          <button className="cg-move" type="button" disabled={!picked || state === "moving"} onClick={move}>
            {label}
          </button>
        </footer>
      </section>
    </div>
  );
}
