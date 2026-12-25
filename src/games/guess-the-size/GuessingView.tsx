import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent, type RefObject } from "react";
import { Avatar } from "../../shared/Avatar";
import { ConnectionStatus, CountdownRing, CtaNote, PlayTopbar, PlayView } from "../../shared/Play";
import type { GameConnection } from "../../shared/useGameConnection";
import { useNoScroll } from "../../shared/useNoScroll";
import { useSvgText } from "../../shared/useSvgText";
import { applySize, article, formatMeters, ObjectVisual } from "./drawing";
import type { Player, Round } from "./types";

type Props = {
  connection: GameConnection;
  round: Round;
  players: Player[];
  /** Where the player has the slider. Kept by the page so the reveal can fall back to it. */
  guessRef: RefObject<number>;
};

// Object B is drawn this many pixels tall/wide per meter at zoom 1, picked
// so the reference object starts out 140px along its axis.
const REFERENCE_PX = 140;
// The largest object is zoomed out to about this size after a drag.
const STAGE_FIT_PX = 300;
// How close the drag handle's corner may get to the stage's edge.
const EDGE_MARGIN_PX = 28;
const MIN_ZOOM = 0.1;
const MAX_ZOOM = 5;
const ZOOM_STEP = 1.5;
// Finer steps, down to a lower limit, when zooming out to fit the stage.
const FIT_STEP = 1.05;
const MIN_FIT_ZOOM = 0.02;

export function GuessingView({ connection, round, players, guessRef }: Props) {
  const { room, send, status } = connection;
  const { objectA, objectB } = round;
  const hardcore = round.difficulty === "hardcore";
  useNoScroll();
  const [submitted, setSubmitted] = useState(round.locked ?? false);
  const [readout, setReadout] = useState(() => formatMeters(guessRef.current));
  const [dragging, setDragging] = useState(false);

  const svgA = useSvgText(objectA.svg);
  const svgB = useSvgText(objectB.svg);

  const stageRef = useRef<HTMLDivElement>(null);
  const objARef = useRef<HTMLDivElement>(null);
  const objAImgRef = useRef<HTMLSpanElement>(null);
  const objALabelRef = useRef<HTMLSpanElement>(null);
  const objBRef = useRef<HTMLDivElement>(null);
  const objBImgRef = useRef<HTMLSpanElement>(null);

  // The stage is laid out by hand: sizing an object, then measuring where it
  // ended up, sometimes several times within one pointer move. So the zoom
  // and drag state live here rather than in React state, and the drawings
  // are sized directly.
  const geo = useRef({ zoom: 1, basePxPerMeter: REFERENCE_PX / objectA.length_m, dragging: false, dragStartPos: 0, dragStartGuess: 0 });
  const pxPerMeter = () => geo.current.basePxPerMeter * geo.current.zoom;

  function renderObjectA() {
    applySize(objAImgRef.current, objectA.axis, pxPerMeter(), objectA.length_m);
  }

  function renderObjectB() {
    applySize(objBImgRef.current, objectB.axis, pxPerMeter(), guessRef.current);
    setReadout(formatMeters(guessRef.current));
  }

  // Object B starts just right of wherever object A actually ends (its
  // drawing or its label, whichever is wider), leaving a small reference
  // more room to drag before running off the stage.
  function positionObjectB() {
    const stage = stageRef.current;
    const a = objARef.current;
    const aLabel = objALabelRef.current;
    const b = objBRef.current;
    if (!stage || !a || !aLabel || !b) return;
    const rightEdge = Math.max(a.getBoundingClientRect().right, aLabel.getBoundingClientRect().right);
    b.style.left = `${rightEdge - stage.getBoundingClientRect().left + 24}px`;
  }

  function renderAll() {
    renderObjectA();
    renderObjectB();
    positionObjectB();
  }

  // Each object's anchor (A's left edge, B's bottom) never moves, but with
  // the aspect ratio locked, growing along either axis pushes both the right
  // and top edges out, so both are checked. The margin lets the live drag
  // correction react before the edge is actually reached.
  function isStageOverflowing(marginPx = 0) {
    const stage = stageRef.current?.getBoundingClientRect();
    const a = objARef.current?.getBoundingClientRect();
    const b = objBRef.current?.getBoundingClientRect();
    if (!stage || !a || !b) return false;
    return (
      a.right > stage.right - marginPx ||
      a.top < stage.top + marginPx ||
      b.right > stage.right - marginPx ||
      b.top < stage.top + marginPx
    );
  }

  // Zooms out (never in) until both drawings and the handle are on the
  // stage. Drawings vary a lot in shape, so their real size on screen is
  // measured: two wide ones can overflow a phone at the starting zoom.
  function fitStage() {
    const largest = Math.max(objectA.length_m, guessRef.current) * pxPerMeter();
    if (largest > STAGE_FIT_PX) geo.current.zoom *= STAGE_FIT_PX / largest;
    renderAll();
    while (geo.current.zoom > MIN_FIT_ZOOM && isStageOverflowing(EDGE_MARGIN_PX)) {
      geo.current.zoom /= FIT_STEP;
      renderAll();
    }
  }

  // Fit once both drawings are in, and again whenever the stage changes
  // size (a rotated phone, a resized window).
  useLayoutEffect(() => {
    const stage = stageRef.current;
    if (!svgA || !svgB || !stage) return;
    fitStage();
    const observer = new ResizeObserver(() => {
      if (!geo.current.dragging) fitStage();
    });
    observer.observe(stage);
    return () => observer.disconnect();
    // fitStage reads only refs and this round's objects.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [svgA, svgB]);

  // The server always knows where the slider is, so when time runs out it
  // can count that as the guess. Submitting at zero from here instead would
  // race the server ending the round.
  function sendDraft() {
    send({ type: "draft", length_m: guessRef.current });
  }

  useEffect(() => {
    if (!round.locked) sendDraft();
    // Once per round: the starting position, for someone who never drags.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const dragPos = (e: PointerEvent) => (objectB.axis === "width" ? e.clientX : e.clientY);

  // Keeps the handle off the stage's edge by zooming out live, in the same
  // steps as the zoom-out button. After a correction the drag is re-anchored
  // at the pointer, or the next move (measured at the new zoom) would spring
  // the object straight back past the edge.
  function keepHandleInBounds(e: PointerEvent) {
    let corrected = false;
    for (let i = 0; i < 30 && geo.current.zoom > MIN_ZOOM && isStageOverflowing(EDGE_MARGIN_PX); i++) {
      geo.current.zoom = Math.max(MIN_ZOOM, geo.current.zoom / ZOOM_STEP);
      renderAll();
      corrected = true;
    }
    // A very fast drag can still overflow at the minimum zoom; as a last
    // resort, shrink the guess itself.
    for (let i = 0; i < 60 && isStageOverflowing(EDGE_MARGIN_PX); i++) {
      guessRef.current = Math.max(0.01, guessRef.current / 1.1);
      renderObjectB();
      corrected = true;
    }
    if (corrected) {
      geo.current.dragStartGuess = guessRef.current;
      geo.current.dragStartPos = dragPos(e);
    }
  }

  function onPointerDown(e: PointerEvent<HTMLDivElement>) {
    if (submitted) return;
    // On desktop a drag across the labels can otherwise start a native text
    // selection or drag-ghost, which swallows the rest of the pointer moves.
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    geo.current.dragging = true;
    setDragging(true);
    geo.current.dragStartGuess = guessRef.current;
    geo.current.dragStartPos = dragPos(e);
  }

  function onPointerMove(e: PointerEvent<HTMLDivElement>) {
    if (!geo.current.dragging) return;
    const delta = objectB.axis === "width" ? e.clientX - geo.current.dragStartPos : geo.current.dragStartPos - e.clientY;
    guessRef.current = Math.max(0.01, geo.current.dragStartGuess + delta / pxPerMeter());
    renderObjectB();
    keepHandleInBounds(e);
    sendDraft();
  }

  function endDrag() {
    if (!geo.current.dragging) return;
    geo.current.dragging = false;
    setDragging(false);
    fitStage();
  }

  function zoomIn() {
    const previous = geo.current.zoom;
    geo.current.zoom = Math.min(MAX_ZOOM, previous * ZOOM_STEP);
    renderAll();
    // Undo a step that would push an object past the stage.
    if (isStageOverflowing(EDGE_MARGIN_PX)) {
      geo.current.zoom = previous;
      renderAll();
    }
  }

  function zoomOut() {
    // Already below the minimum if that's what it took to fit.
    geo.current.zoom = Math.min(geo.current.zoom, Math.max(MIN_ZOOM, geo.current.zoom / ZOOM_STEP));
    renderAll();
  }

  function submit() {
    if (submitted) return;
    setSubmitted(true);
    send({ type: "guess", length_m: guessRef.current });
  }

  const guessedCount = players.filter((p) => p.hasGuessed).length;

  return (
    <PlayView
      cta={
        <>
          {submitted && <CtaNote strong="Locked in" text="Waiting for everyone else…" />}
          <button className="play-btn" type="button" disabled={submitted} onClick={submit}>
            {submitted ? "Locked in" : "Lock in guess"}
          </button>
        </>
      }
    >
      <PlayTopbar title="Guess the Size" subtitle={round.roundNumber ? `Round ${round.roundNumber} of ${round.maxRounds}` : ""} room={room} />

      <section className="play-card gts-status">
        {round.endsAt ? <CountdownRing connection={connection} endsAt={round.endsAt} durationMs={round.durationMs ?? 0} /> : null}
        <div className="gts-status-main">
          <span className="play-stack">
            {players.map((p, i) => (
              <Avatar key={p.id} name={p.name} index={i} className={p.hasGuessed ? undefined : "is-pending"} />
            ))}
          </span>
          <span className="gts-status-text">
            <b>
              {guessedCount} of {players.length}
            </b>{" "}
            guessed
          </span>
        </div>
        <ConnectionStatus connected={status === "connected"} />
      </section>

      <section className="play-card gts-question">
        <p className="gts-question-ref">
          {hardcore ? (
            <>
              Your only reference is {article(objectA.name)} <strong>{objectA.name}</strong>.
            </>
          ) : (
            <>
              Reference: {article(objectA.name)} <strong>{objectA.name}</strong> is <strong>{formatMeters(objectA.length_m)}</strong>.
            </>
          )}
        </p>
        <h2 className="gts-question-title">
          How big is {article(objectB.name)} <span className="gts-accent">{objectB.name}</span>?
        </h2>
      </section>

      <section className="play-card gts-stage-card">
        <div ref={stageRef} className="stage guessing-stage">
          <div className="baseline" />
          <div ref={objARef} id="object-a" className="obj">
            <ObjectVisual svg={svgA} spanRef={objAImgRef} />
            <span ref={objALabelRef} className="obj-label" id="object-a-stage-label">
              {objectA.name}
            </span>
          </div>
          <div ref={objBRef} id="object-b" className="obj">
            <ObjectVisual svg={svgB} spanRef={objBImgRef} />
            <span className="obj-label" id="object-b-stage-label">
              {objectB.name}
            </span>
            <div
              className={`resize-handle axis-${objectB.axis}` + (dragging ? " dragging" : "")}
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={endDrag}
              onPointerCancel={endDrag}
            >
              <svg width="12" height="12" viewBox="0 0 512 512" fill="none" stroke="currentColor" strokeWidth="56" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="304 96 416 96 416 208" />
                <line x1="405.77" y1="106.2" x2="111.98" y2="400.02" />
                <polyline points="208 416 96 416 96 304" />
              </svg>
            </div>
          </div>
        </div>

        <div className="guess-toolbar">
          <div className="gts-readout">
            <span>{hardcore ? "Hardcore" : "Your guess"}</span>
            <strong>{hardcore ? "Judge by eye" : readout}</strong>
          </div>
          <span className="zoom-controls">
            <button type="button" aria-label="Zoom out" onClick={zoomOut}>
              −
            </button>
            <button type="button" aria-label="Zoom in" onClick={zoomIn}>
              +
            </button>
          </span>
        </div>
      </section>
    </PlayView>
  );
}
