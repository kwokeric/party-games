import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { avatarColor } from "../../shared/Avatar";
import { beatMs, tappedBpm, type Answer, type TempoSpec } from "./rules";
import { INK, Prompt, Stage, type PlayProps } from "./parts";
import type { Result } from "./types";

type Step = "idle" | "listen" | "tap" | "done";

// The first beat waits this long after Start, so the sound and the flash
// have time to line up.
const LEAD_MS = 400;

export function TempoPlay({ spec, locked, submit, setNote }: PlayProps<TempoSpec>) {
  const beat = beatMs(spec.bpm);
  // On Normal the beat plays on under the first few taps.
  const guided = spec.guided ?? 0;
  const played = spec.beats + guided;
  const [step, setStep] = useState<Step>(locked ? "done" : "idle");
  const [lit, setLit] = useState(0);
  const [taps, setTaps] = useState<number[]>([]);
  const timers = useRef<number[]>([]);
  const audio = useRef<AudioContext | null>(null);

  useEffect(
    () => () => {
      timers.current.forEach((t) => window.clearTimeout(t));
      void audio.current?.close();
    },
    []
  );

  useEffect(() => {
    if (step === "idle") setNote("Turn your sound on if you can");
    else if (step === "listen") setNote("Listen… you take over after beat 8");
    else if (step === "tap") setNote(`Keep the beat: ${taps.length} of ${spec.taps} taps`);
    else setNote(null);
  }, [step, taps.length, spec.taps, setNote]);

  // Start is a tap, which is also what lets a phone play sound.
  function start() {
    setStep("listen");
    try {
      const ctx = new AudioContext();
      audio.current = ctx;
      const t0 = ctx.currentTime + LEAD_MS / 1000;
      for (let i = 0; i < played; i++) click(ctx, t0 + (i * beat) / 1000, i === 0);
    } catch {
      // No sound on this phone: the flashes still keep time.
    }
    for (let i = 0; i < played; i++) {
      timers.current.push(window.setTimeout(() => setLit(i + 1), LEAD_MS + i * beat));
    }
    // Tapping opens half a beat after the last one, so the first tap lands on beat 9.
    timers.current.push(window.setTimeout(() => setStep("tap"), LEAD_MS + (spec.beats - 0.5) * beat));
  }

  function tap(e: ReactPointerEvent<HTMLButtonElement>) {
    if (step !== "tap") return;
    const next = [...taps, e.timeStamp];
    setTaps(next);
    if (next.length === spec.taps) {
      setStep("done");
      submit(next.slice(1).map((t, i) => t - next[i]));
    }
  }

  if (step === "idle" || step === "listen") {
    return (
      <>
        <Prompt kicker="Tempo" title="Feel the beat" sub={`${spec.beats} beats with a click and a flash. ${guided ? `Tap along for ${guided} more, then keep going on your own.` : "Then it goes quiet and you keep tapping at the same speed."}`} />
        <Stage>
          {step === "idle" ? (
            <div className="eb-center">
              <button type="button" className="eb-big-btn" onClick={start}>
                Start listening
              </button>
            </div>
          ) : (
            <div className="eb-center">
              <span key={lit} className={"eb-pulse" + (lit ? " is-on" : "")}>
                {lit || ""}
              </span>
            </div>
          )}
        </Stage>
        <Beats count={spec.beats} on={lit} />
      </>
    );
  }

  return (
    <>
      <Prompt kicker="Tempo" title={step === "done" ? "Got it" : "Keep the beat going"} sub={step === "done" ? "Waiting for everyone else…" : guided ? `Tap ${spec.taps} times. The beat helps with the first ${guided}.` : `No sound now. Tap ${spec.taps} times at the same speed.`} />
      <Stage dark>
        <div className="eb-center eb-tap-area">
          <button type="button" className="eb-tap-btn" disabled={step !== "tap"} onPointerDown={tap}>
            {step === "done" ? "Done" : "Tap"}
          </button>
          {/* The flash for the guided taps: its own dot, so the button never redraws under a finger. */}
          {guided > 0 && <span key={lit} className={"eb-cue" + (step === "tap" && lit > spec.beats ? " is-on" : "")} aria-hidden="true" />}
          <Beats count={spec.taps} on={taps.length} dark />
        </div>
      </Stage>
    </>
  );
}

function click(ctx: AudioContext, at: number, accent: boolean) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.frequency.value = accent ? 1320 : 880;
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(0.5, at + 0.005);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.08);
  osc.connect(gain).connect(ctx.destination);
  osc.start(at);
  osc.stop(at + 0.1);
}

function Beats({ count, on, dark }: { count: number; on: number; dark?: boolean }) {
  return (
    <div className={"eb-beats" + (dark ? " is-dark" : "")} aria-hidden="true">
      {Array.from({ length: count }, (_, i) => (
        <span key={i} className={i < on ? "on" : undefined} />
      ))}
    </div>
  );
}

export function TempoReveal({ spec, results, indexOf }: { spec: TempoSpec; results: Result[]; indexOf: (id: string) => number }) {
  const beat = beatMs(spec.bpm);
  const rows = results.filter((r) => Array.isArray(r.answer));
  const times = (gaps: number[]) => gaps.reduce<number[]>((acc, g) => [...acc, acc[acc.length - 1] + g], [0]);
  const longest = Math.max((spec.taps - 1) * beat, ...rows.map((r) => (r.answer as number[]).reduce((a, b) => a + b, 0)));
  const left = 110;
  const width = 860;
  const x = (ms: number) => left + (ms / (longest * 1.04)) * width;
  const rowH = 110;
  const height = 70 + Math.max(rows.length, 1) * rowH;

  return (
    <>
      <Prompt kicker="Tempo" title={`It was ${spec.bpm} BPM`} />
      <Stage className="is-chart">
        <svg className="eb-svg" viewBox={`0 0 1000 ${height}`} role="img" aria-label="Everyone's taps against the beat">
          <text x={left} y="40" className="eb-svg-label is-small is-soft">
            The beat
          </text>
          {Array.from({ length: spec.taps }, (_, i) => (
            <line key={i} x1={x(i * beat)} y1="56" x2={x(i * beat)} y2={height - 10} stroke="#d9d5cc" strokeWidth="5" strokeDasharray="8 10" />
          ))}
          {rows.map((r, k) => {
            const y = 56 + rowH / 2 + k * rowH;
            const color = avatarColor(indexOf(r.id));
            return (
              <g key={r.id}>
                <rect x="20" y={y - 30} width="60" height="60" rx="18" fill={color} />
                <text x="50" y={y + 13} textAnchor="middle" className="eb-pin-label">
                  {r.name.charAt(0)}
                </text>
                <line x1={left} y1={y} x2={left + width} y2={y} stroke="#eceae5" strokeWidth="5" />
                {times(r.answer as number[]).map((t, i) => (
                  <rect key={i} x={x(t) - 8} y={y - 30} width="16" height="60" rx="8" fill={color} />
                ))}
              </g>
            );
          })}
          {rows.length === 0 && (
            <text x="500" y="110" textAnchor="middle" fill={INK} className="eb-svg-label is-small">
              Nobody finished tapping
            </text>
          )}
        </svg>
      </Stage>
    </>
  );
}

export function tempoFormat(answer: Answer, error: number) {
  return { value: `${tappedBpm(answer as number[])} BPM`, off: `${Math.round(error * 100)}% off` };
}
