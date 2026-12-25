import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Avatar } from "../../shared/Avatar";
import { ConnectionStatus, CtaNote, PlayTopbar, PlayView } from "../../shared/Play";
import { useCountdown } from "../../shared/useCountdown";
import type { GameConnection } from "../../shared/useGameConnection";
import { useNoScroll } from "../../shared/useNoScroll";
import { attachDrawingCanvas, type DrawingCanvas } from "./drawing";
import { StrokesCanvas } from "./StrokesCanvas";
import type { Player, Round } from "./types";

type Props = {
  connection: GameConnection;
  round: Round;
  players: Player[];
};

export function PlayingView({ connection, round, players }: Props) {
  const { room, send, status } = connection;
  const isDraw = round.kind === "draw";
  // Not while guessing: the keyboard needs the page to be able to move.
  useNoScroll(isDraw);
  const [submitted, setSubmitted] = useState(false);
  const [guess, setGuess] = useState("");
  const [canvasEmpty, setCanvasEmpty] = useState(true);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawingRef = useRef<DrawingCanvas | null>(null);

  // The canvas takes strokes until this player hands the drawing in.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!isDraw || submitted || !canvas) return;
    const drawing = attachDrawingCanvas(canvas, {
      // Keeps the server's copy of "what has this player drawn so far"
      // fresh after every stroke (a draft, not a submission), so a timeout
      // that beats this tab's own auto-submit (a backgrounded tab, a slow
      // network) still has real strokes to fall back on.
      onChange: (state) => {
        send({ type: "draft", strokes: state.strokes, round: round.round });
        setCanvasEmpty(state.strokes.length === 0);
      },
    });
    drawingRef.current = drawing;
    return () => {
      drawing.destroy();
      drawingRef.current = null;
    };
  }, [isDraw, submitted, send, round.round]);

  // Shared by the button and the countdown hitting zero. A click needs
  // something to send; once time's up, whatever is on the canvas or in the
  // box goes in as-is (`force`), since the server would otherwise replace
  // it with a placeholder the moment its own alarm fires.
  function submit(force: boolean) {
    if (submitted) return;
    if (isDraw) {
      send({ type: "submit", strokes: drawingRef.current?.getStrokes() ?? [], round: round.round });
    } else {
      const text = guess.trim();
      if (!text && !force) return;
      send({ type: "submit", text, round: round.round });
    }
    setSubmitted(true);
  }

  const { remainingMs, seconds } = useCountdown(connection, round.endsAt, round.durationMs, () => submit(true));
  const pct = round.durationMs ? Math.max(0, Math.min(100, (remainingMs / round.durationMs) * 100)) : 100;

  const indexOf = (id: string) => players.findIndex((p) => p.id === id);
  const nameOf = (id: string) => players.find((p) => p.id === id)?.name ?? "Someone";
  const doneCount = players.filter((p) => p.submitted).length;
  const { prevEntry, prevAuthorId } = round;
  const canSubmit = !submitted && (isDraw ? !canvasEmpty : guess.trim().length > 0);

  return (
    <PlayView
      cta={
        <>
          {submitted && <CtaNote strong="Sent" text="Waiting for everyone else…" />}
          <button className="play-btn" type="button" disabled={!canSubmit} onClick={() => submit(false)}>
            {submitted ? "Waiting…" : isDraw ? "Done drawing" : "Send guess"}
          </button>
        </>
      }
    >
      <PlayTopbar title="Telestrations" subtitle={`Round ${round.round} of ${round.totalRounds} · ${isDraw ? "Draw" : "Guess"}`} room={room} />

      <section className="play-card tele-status">
        <span className="tele-countdown-num">{seconds}</span>
        <div className={"tele-countdown-bar" + (seconds <= 10 ? " urgent" : "")} style={{ "--pct": String(pct) } as CSSProperties}>
          <span />
        </div>
        <span className="tele-status-text">
          <b>
            {doneCount} of {players.length}
          </b>{" "}
          done
        </span>
        <ConnectionStatus connected={status === "connected"} />
      </section>

      {/* What this player responds to: words to draw, or a drawing to guess. */}
      {prevEntry.type === "text" ? (
        <section className="play-card tele-prompt">
          <span className="play-label">{round.round === 1 ? "Draw this" : `Draw ${nameOf(prevAuthorId)}'s guess`}</span>
          <h2>{prevEntry.text}</h2>
        </section>
      ) : (
        <section className="play-card tele-canvas-card">
          <div className="tele-who">
            <Avatar name={nameOf(prevAuthorId)} index={indexOf(prevAuthorId)} />
            <span>
              <b>{nameOf(prevAuthorId)}</b> drew this
            </span>
          </div>
          <StrokesCanvas id="playing-prompt-canvas" strokes={prevEntry.strokes} />
        </section>
      )}

      {isDraw ? (
        <section className="play-card tele-canvas-card">
          <canvas id="playing-draw-canvas" ref={canvasRef} className="tele-canvas is-drawable" />
          <div className="tele-toolbar">
            <button className="tele-tool-btn" type="button" onClick={() => drawingRef.current?.undo()}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M9 14 4 9l5-5" />
                <path d="M4 9h11a5 5 0 0 1 0 10h-4" />
              </svg>
              Undo
            </button>
            <button className="tele-tool-btn" type="button" onClick={() => drawingRef.current?.clear()}>
              Clear
            </button>
          </div>
        </section>
      ) : (
        <section className="play-card tele-guess-card">
          <h2>What is it?</h2>
          <input
            id="playing-input"
            className="tele-input"
            type="text"
            maxLength={140}
            placeholder="Your guess…"
            aria-label="Your guess"
            // No browser history, autocorrect or spell-check suggestions:
            // a guess should be the player's own words.
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            value={guess}
            disabled={submitted}
            onChange={(e) => {
              setGuess(e.target.value);
              // Like a drawing's draft: counts if time runs out first.
              send({ type: "draft", text: e.target.value, round: round.round });
            }}
          />
        </section>
      )}
    </PlayView>
  );
}
