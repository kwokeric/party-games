import { useEffect, useMemo, useState, type ReactNode } from "react";
import { avatarColor } from "../../shared/Avatar";
import { BALL_R, GET_READY_MS, TRACK_H, TRACK_METERS, simulateTrack, type Answer, type Point, type TrackPoint, type TrackSpec } from "./rules";
import { spread } from "./layout";
import { ACCENT, Badge, GetReady, INK, Prompt, Stage, dragHandlers, useSteps, type PlayProps } from "./parts";
import type { Result } from "./types";

// The room in SVG units: 1000 wide, the floor at FLOOR, a strip below it
// to drag the pin along.
const FLOOR = TRACK_H * 1000;
const VIEW_H = FLOOR + 90;
const sx = (x: number) => x * 1000;
const sy = (y: number) => FLOOR - y * 1000;

function Room({ spec, children, label }: { spec: TrackSpec; children: ReactNode; label: string }) {
  return (
    <svg className="eb-svg" viewBox={`0 0 1000 ${VIEW_H}`} role="img" aria-label={label}>
      <rect x="0" y={FLOOR} width="1000" height={VIEW_H - FLOOR} fill="#f1efea" />
      <rect x="0" y="0" width="10" height={FLOOR} fill={INK} />
      <rect x="990" y="0" width="10" height={FLOOR} fill={INK} />
      <line x1="0" y1={FLOOR} x2="1000" y2={FLOOR} stroke={INK} strokeWidth="10" />
      {/* Where the ball is thrown from. */}
      <rect x={sx(spec.x0) - 34} y={sy(spec.y0) + BALL_R * 1000} width="68" height={FLOOR - sy(spec.y0) - BALL_R * 1000} rx="10" fill="#e4e1da" />
      {children}
    </svg>
  );
}

/** A trail of fading dots along the path so far. */
function Trail({ points, every }: { points: TrackPoint[]; every: number }) {
  const picked = points.filter((_, i) => i % every === 0);
  return (
    <>
      {picked.map((p, i) => (
        <circle key={i} cx={sx(p.x)} cy={sy(p.y)} r={6 + (i / picked.length) * 8} fill={ACCENT} fillOpacity={0.15 + 0.55 * (i / picked.length)} />
      ))}
    </>
  );
}

function Pin({ x, color }: { x: number; color: string }) {
  const px = sx(x);
  return <path d={`M ${px} ${FLOOR - 4} l -26 -50 a 30 30 0 1 1 52 0 z`} fill={color} stroke="#ffffff" strokeWidth="4" />;
}

export function TrackPlay({ spec, locked, setDraft, setNote }: PlayProps<TrackSpec>) {
  const path = useMemo(() => simulateTrack(spec).points, [spec]);
  const showMs = Math.round(spec.flightMs * spec.showFraction);
  const step = useSteps([GET_READY_MS, showMs]);
  const [elapsed, setElapsed] = useState(0);
  const [pin, setPin] = useState<number | null>(null);

  // The throw plays in real time, then the ball vanishes.
  useEffect(() => {
    if (step !== 1) return;
    const started = performance.now();
    let frame = requestAnimationFrame(function tick(now) {
      // A frame's timestamp can be from just before the throw started.
      setElapsed(Math.max(0, now - started) / 1000);
      frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, [step]);

  useEffect(() => {
    setNote(step < 2 ? "Watch the throw…" : pin === null ? "Tap the floor where it lands" : null);
    setDraft(step >= 2 ? pin : null);
  }, [step, pin, setDraft, setNote]);

  const drag = dragHandlers(([x]) => setPin(Math.round(Math.min(1, Math.max(0, x / 1000)) * 1000) / 1000), locked || step < 2);

  if (step < 2) {
    const shown = step === 1 ? path.filter((p) => p.t <= elapsed && p.t <= showMs / 1000) : path.slice(0, 1);
    const ball = shown[shown.length - 1] ?? path[0];
    return (
      <>
        <Prompt kicker="Track" title="Where will it land?" sub="The ball vanishes mid-flight." />
        <Stage className="is-wide">
          <Room spec={spec} label="The ball being thrown">
            <Trail points={shown} every={25} />
            <circle cx={sx(ball.x)} cy={sy(ball.y)} r={BALL_R * 1000} fill={ACCENT} />
          </Room>
          {step === 0 && <GetReady ms={GET_READY_MS} />}
        </Stage>
      </>
    );
  }

  return (
    <>
      <Prompt kicker="Track" title="Drop your pin on the floor" sub="Tap or drag where it lands." />
      <Stage className="is-wide">
        <svg className="eb-svg eb-drag" viewBox={`0 0 1000 ${VIEW_H}`} role="img" aria-label="Drag along the floor" {...drag}>
          <rect x="0" y={FLOOR} width="1000" height={VIEW_H - FLOOR} fill="#f1efea" />
          <rect x="0" y="0" width="10" height={FLOOR} fill={INK} />
          <rect x="990" y="0" width="10" height={FLOOR} fill={INK} />
          <line x1="0" y1={FLOOR} x2="1000" y2={FLOOR} stroke={INK} strokeWidth="10" />
          <rect x={sx(spec.x0) - 34} y={sy(spec.y0) + BALL_R * 1000} width="68" height={FLOOR - sy(spec.y0) - BALL_R * 1000} rx="10" fill="#e4e1da" />
          <line x1="30" y1={FLOOR + 45} x2="970" y2={FLOOR + 45} stroke={ACCENT} strokeWidth="6" strokeDasharray="2 22" strokeLinecap="round" />
          {pin !== null && (
            <>
              <Pin x={pin} color={ACCENT} />
              <circle cx={sx(pin)} cy={FLOOR + 45} r="30" fill="#ffffff" stroke={ACCENT} strokeWidth="10" />
            </>
          )}
        </svg>
      </Stage>
    </>
  );
}

// How far apart badges sit along the floor, and their two rows' heights
// above it. Neighbors take turns between the rows, so a crowd still fits.
const BADGE_GAP = 42;
const BADGE_ROWS = [90, 170];

export function TrackReveal({ spec, results, indexOf }: { spec: TrackSpec; results: Result[]; indexOf: (id: string) => number }) {
  const path = useMemo(() => simulateTrack(spec).points, [spec]);
  const answers = results
    .flatMap((r) => (typeof r.answer === "number" ? [{ id: r.id, name: r.name, x: sx(r.answer) }] : []))
    .sort((a, b) => a.x - b.x);
  const badgeX = spread(answers.map((a) => a.x), BADGE_GAP, 50, 950);
  const pins = answers.map((a, i) => ({
    ...a,
    badge: [badgeX[i], FLOOR - BADGE_ROWS[i % BADGE_ROWS.length]] as Point,
    color: avatarColor(indexOf(a.id)),
  }));
  return (
    <>
      <Prompt kicker="Track" title="Here's where it landed" />
      <Stage className="is-wide">
        <Room spec={spec} label="Where the ball landed, and everyone's pins">
          <Trail points={path} every={25} />
          {pins.map(({ id, x, badge, color }) => (
            <line key={id} x1={x} y1={FLOOR - 4} x2={badge[0]} y2={badge[1]} stroke={color} strokeWidth="8" strokeLinecap="round" />
          ))}
          {pins.map(({ id, name, badge, color }) => (
            <Badge key={id} at={badge} color={color} name={name} />
          ))}
          <line x1={sx(spec.landX)} y1={FLOOR - 6} x2={sx(spec.landX)} y2={FLOOR + 40} stroke={INK} strokeWidth="12" strokeLinecap="round" />
          <text x={sx(spec.landX)} y={FLOOR + 80} textAnchor="middle" className="eb-svg-label is-small">
            landed
          </text>
        </Room>
      </Stage>
    </>
  );
}

export function trackFormat(_answer: Answer, error: number) {
  return { value: "", off: `${(error * TRACK_METERS).toFixed(1)} m off` };
}
