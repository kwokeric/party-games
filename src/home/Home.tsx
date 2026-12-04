import { useEffect, useState, type FormEvent } from "react";
import { GAMES } from "../../public/shared/games.js";
import { useCodeBoxes } from "./CodeBoxes";

// The landing page: join a room by its code, or host a new one of any game.

// The name is remembered in this browser, so coming back from a game (or
// opening the site later) doesn't mean typing it again. Storage can be
// unavailable (private mode, blocked site data), so every access is guarded.
const NAME_KEY = "party-games:name";

function loadName() {
  try {
    return localStorage.getItem(NAME_KEY) ?? "";
  } catch {
    return "";
  }
}

function saveName(name: string) {
  try {
    localStorage.setItem(NAME_KEY, name.trim());
  } catch {}
}

/** The game page's URL, carrying the room and (if typed) the player's name. */
function gameUrl(path: string, code: string, name: string, host: boolean) {
  const trimmed = name.trim().toUpperCase();
  return `${path}?room=${code}${host ? "&host=1" : ""}${trimmed ? `&name=${encodeURIComponent(trimmed)}` : ""}`;
}

export function Home() {
  const [name, setName] = useState(loadName);
  const code = useCodeBoxes(4);
  const [joining, setJoining] = useState(false);
  const [joinError, setJoinError] = useState("");
  // The games whose host button is waiting on a new room.
  const [hosting, setHosting] = useState<ReadonlySet<string>>(new Set());

  // Browsers restore this page from bfcache on back-navigation as it was
  // when we navigated away (e.g. mid room creation), so reset the buttons.
  useEffect(() => {
    const onPageShow = (event: PageTransitionEvent) => {
      if (!event.persisted) return;
      setHosting(new Set());
      setJoining(false);
    };
    window.addEventListener("pageshow", onPageShow);
    return () => window.removeEventListener("pageshow", onPageShow);
  }, []);

  async function host(gameId: string, path: string) {
    setHosting((prev) => new Set(prev).add(gameId));
    try {
      const res = await fetch("/parties/lobby/global/create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ gameId }),
      });
      if (!res.ok) throw new Error("failed to create room");
      const { code: room } = (await res.json()) as { code: string };
      location.href = gameUrl(path, room, name, true);
    } catch {
      setHosting((prev) => {
        const next = new Set(prev);
        next.delete(gameId);
        return next;
      });
      alert("Couldn't create a room. Please try again.");
    }
  }

  // A real <form> submit, so Enter in any field (name or a code box) joins.
  async function join(event: FormEvent) {
    event.preventDefault();
    setJoinError("");
    const missing = code.letters.indexOf("");
    if (missing !== -1) {
      setJoinError("Enter all four letters of the room code.");
      code.focusBox(missing);
      return;
    }

    setJoining(true);
    try {
      const res = await fetch(`/parties/lobby/global/lookup?code=${encodeURIComponent(code.code)}`);
      if (!res.ok) {
        setJoinError("Room not found.");
        return;
      }
      const { gameId } = (await res.json()) as { gameId: string };
      const game = GAMES.find((g) => g.id === gameId);
      if (!game) {
        setJoinError("That game no longer exists.");
        return;
      }
      location.href = gameUrl(game.path, code.code, name, false);
    } catch {
      setJoinError("Couldn't reach the server. Please try again.");
    } finally {
      setJoining(false);
    }
  }

  return (
    <div className="home-page">
      <header className="home-header">
        <a href="/" className="home-logo">
          <svg width="34" height="34" viewBox="0 0 34 34" aria-hidden="true">
            <rect x="3" y="3" width="28" height="28" rx="9" style={{ fill: "var(--accent)" }} transform="rotate(-8 17 17)" />
            <circle cx="12.5" cy="15" r="2.4" fill="#ffffff" />
            <circle cx="21.5" cy="15" r="2.4" fill="#ffffff" />
            <path d="M12 21c2.8 2.2 7.2 2.2 10 0" stroke="#ffffff" strokeWidth="2.2" fill="none" strokeLinecap="round" />
          </svg>
          <span>Party Games</span>
        </a>
        <a href="#games" className="home-browse-link">
          Browse games ↓
        </a>
      </header>

      <main>
        <section className="hero">
          <div className="hero-blob hero-blob-circle" aria-hidden="true" />
          <div className="hero-blob hero-blob-square" aria-hidden="true" />

          <div className="hero-copy">
            <h1>
              Gather the crew
              <br />
              <span className="hero-accent">It's game time!</span>
            </h1>
            <p>Enter the room code or host a room</p>
          </div>

          <form className="join-form" noValidate onSubmit={join}>
            <label className="join-field join-name-field">
              <span className="join-label">Your name</span>
              <input
                className="join-input"
                type="text"
                placeholder="Enter your name"
                autoComplete="off"
                maxLength={20}
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  saveName(e.target.value);
                }}
              />
            </label>

            <fieldset className="join-field join-code-field">
              <legend className="join-label">Room code</legend>
              {code.view}
            </fieldset>

            <button className="join-btn" type="submit" disabled={joining}>
              Join game
            </button>
          </form>
          <p className="join-error" role="alert">
            {joinError}
          </p>
        </section>

        <section id="games" className="games-section">
          <h2>Or host one</h2>
          <div className="game-grid">
            {GAMES.map((game) => {
              const loading = hosting.has(game.id);
              return (
                <article key={game.id} className="game-card">
                  <div
                    className="game-tile"
                    style={{ background: game.tile.tint, transform: `rotate(${game.tile.tilt})` }}
                    // The registry's icons are static SVG markup written in this repo.
                    dangerouslySetInnerHTML={{ __html: game.icon }}
                  />
                  <div className="game-info">
                    <h3>{game.title}</h3>
                    <span className="game-players">{game.badge.replace("Players", "players")}</span>
                    <p>{game.description}</p>
                  </div>
                  <button
                    className={"host-btn" + (loading ? " is-loading" : "")}
                    type="button"
                    aria-label={`Host ${game.title}`}
                    aria-busy={loading || undefined}
                    disabled={loading}
                    onClick={() => host(game.id, game.path)}
                  >
                    <svg
                      className="host-arrow"
                      width="20"
                      height="20"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <path d="M5 12h14M13 6l6 6-6 6" />
                    </svg>
                    <span className="host-spinner" aria-hidden="true" />
                  </button>
                </article>
              );
            })}
          </div>
        </section>
      </main>
    </div>
  );
}
