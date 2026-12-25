import { useEffect, useState, type CSSProperties } from "react";
import { ConnectionStatus, CountdownRing, CtaNote, PlayTopbar, PlayView, RoundTrack } from "../../shared/Play";
import type { GameConnection } from "../../shared/useGameConnection";
import { Walker } from "./Chameleon";
import { rgbCss, type Hsb } from "./rules";
import type { Player, Round } from "./types";

/** Only for a round message from an older server, which sent no start. */
const FALLBACK_START: Hsb = { h: 125, s: 65, b: 70 };

type Props = {
  connection: GameConnection;
  round: Round;
  players: Player[];
};

export function PlayingView({ connection, round, players }: Props) {
  const { room, send, status } = connection;
  // The server picks each player's start, so it already has this color.
  const [color, setColor] = useState<Hsb>(round.start ?? FALLBACK_START);
  const [locked, setLocked] = useState(round.locked ?? false);
  // Rex stops walking once this player locks in or time runs out. The
  // server scores the last color it was sent, so the sliders stop too:
  // what's on screen at zero is what counts.
  const [timeUp, setTimeUp] = useState(false);
  const stopped = locked || timeUp;

  // Dragging a slider shouldn't scroll the page instead, so the page
  // stays put for the whole round.
  useEffect(() => {
    document.documentElement.classList.add("mtc-no-scroll");
    return () => document.documentElement.classList.remove("mtc-no-scroll");
  }, []);

  function change(patch: Partial<Hsb>) {
    if (stopped) return;
    const next = { ...color, ...patch };
    setColor(next);
    send({ type: "color", ...next });
  }

  function lock() {
    if (stopped) return;
    setLocked(true);
    send({ type: "lock" });
  }

  const lockedCount = players.filter((p) => p.locked).length;
  const satStyle = { "--hue-pure": rgbCss({ h: color.h, s: 100, b: 100 }) } as CSSProperties;
  const briStyle = { "--hue-sat": rgbCss({ h: color.h, s: color.s, b: 100 }) } as CSSProperties;
  const stageStyle = { "--target-color": rgbCss(round.target) } as CSSProperties;

  return (
    <PlayView
      cta={
        <>
          {locked && <CtaNote strong="Locked in" text="Waiting for everyone else…" />}
          <button className="play-btn" type="button" disabled={stopped} onClick={lock}>
            {stopped ? "Locked in" : "Lock it in"}
          </button>
        </>
      }
    >
      <PlayTopbar title="Match the Color" subtitle={round.maxRounds ? `Round ${round.roundNumber} of ${round.maxRounds}` : ""} room={room} />

      <section className="play-card mtc-status">
        {/* No timer: the ring hides and the round waits for everyone to lock in. */}
        {round.endsAt ? (
          <CountdownRing connection={connection} endsAt={round.endsAt} durationMs={round.durationMs ?? 0} onZero={() => setTimeUp(true)} />
        ) : null}
        <div className="mtc-status-main">
          <div className="mtc-status-row">
            <span className="mtc-status-text">
              <b>
                {lockedCount} of {players.length}
              </b>{" "}
              locked in
            </span>
            <ConnectionStatus connected={status === "connected"} />
          </div>
          <RoundTrack roundNumber={round.roundNumber} maxRounds={round.maxRounds} />
        </div>
      </section>

      <section className="play-card mtc-stage-card">
        <div id="playing-stage" className="playing-stage" style={stageStyle}>
          <div className="stage-texture" />
          <div className="ground" />
          <Walker id="walker-chameleon" color={color} stopped={stopped} />
          <span className="mtc-stage-tag">Blend Rex in</span>
        </div>
      </section>

      <section className="play-card sliders">
        <Slider id="hue-slider" label="Hue" max={360} value={color.h} unit="°" disabled={stopped} onChange={(h) => change({ h })} />
        <Slider id="sat-slider" label="Saturation" max={100} value={color.s} unit="%" disabled={stopped} style={satStyle} onChange={(s) => change({ s })} />
        <Slider id="bri-slider" label="Brightness" max={100} value={color.b} unit="%" disabled={stopped} style={briStyle} onChange={(b) => change({ b })} />
      </section>
    </PlayView>
  );
}

function Slider({
  id,
  label,
  max,
  value,
  unit,
  disabled,
  style,
  onChange,
}: {
  id: string;
  label: string;
  max: number;
  value: number;
  unit: string;
  disabled: boolean;
  style?: CSSProperties;
  onChange: (value: number) => void;
}) {
  // Swells the handle while a finger or the mouse is holding it.
  const [dragging, setDragging] = useState(false);
  useEffect(() => {
    if (!dragging) return;
    const stop = () => setDragging(false);
    window.addEventListener("pointerup", stop);
    window.addEventListener("pointercancel", stop);
    return () => {
      window.removeEventListener("pointerup", stop);
      window.removeEventListener("pointercancel", stop);
    };
  }, [dragging]);

  return (
    <div className="slider-row">
      <div className="slider-head">
        <span>{label}</span>
        <span className="val">
          {value}
          {unit}
        </span>
      </div>
      <input
        id={id}
        type="range"
        min={0}
        max={max}
        value={value}
        aria-label={label}
        disabled={disabled}
        style={style}
        className={dragging ? "is-dragging" : undefined}
        onPointerDown={() => !disabled && setDragging(true)}
        onChange={(e) => onChange(Number(e.target.value))}
      />
    </div>
  );
}
