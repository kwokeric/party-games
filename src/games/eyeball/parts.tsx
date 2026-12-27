import { useEffect, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import type { Answer, Point } from "./rules";
import type { Result } from "./types";

// Pieces every minigame shares: the prompt above the stage, the square
// stage itself, the "get ready" countdown and dragging inside an SVG.

export const INK = "#1f1d1a";
export const SOFT = "#b9b4aa";
export const ACCENT = "#1f6feb";

/** What a minigame's playing screen is given. */
export type PlayProps<S> = {
  spec: S;
  /** This player has locked in. */
  locked: boolean;
  /** The answer the Lock in button would send, or null while there isn't one yet. */
  setDraft: (value: Answer | null) => void;
  /** Sends an answer straight away (Tempo, which has no Lock in button). */
  submit: (value: Answer) => void;
  /** The line in the pinned bar, while there's nothing to lock in yet. */
  setNote: (note: string | null) => void;
};

/** What a minigame's results drawing is given. */
export type RevealProps<S> = {
  spec: S;
  /** Best first. */
  results: Result[];
  indexOf: (id: string) => number;
  myId: string | null;
};

export function Prompt({ kicker, title, sub }: { kicker: string; title: ReactNode; sub?: ReactNode }) {
  return (
    <div className="eb-prompt">
      <span className="eb-kicker">{kicker}</span>
      <h2>{title}</h2>
      {sub && <p>{sub}</p>}
    </div>
  );
}

/** The square stage a round is drawn on. Dark for Tempo's tapping. */
export function Stage({ children, dark, className }: { children: ReactNode; dark?: boolean; className?: string }) {
  return <div className={"eb-stage" + (dark ? " is-dark" : "") + (className ? ` ${className}` : "")}>{children}</div>;
}

/** A filled polygon. */
export function Shape({ points, fill }: { points: Point[]; fill: string }) {
  return <polygon points={points.map((p) => p.join(",")).join(" ")} fill={fill} />;
}

/** Half the width of a Badge. */
export const BADGE_R = 32;

/** A player's color and initial, marking their answer on a results drawing. */
export function Badge({ at: [x, y], color, name }: { at: Point; color: string; name: string }) {
  return (
    <g>
      <circle cx={x} cy={y} r={BADGE_R} fill={color} stroke="#ffffff" strokeWidth="5" />
      <text x={x} y={y + 12} textAnchor="middle" className="eb-pin-label">
        {name.charAt(0).toUpperCase()}
      </text>
    </g>
  );
}

/**
 * Steps through timed stages from when the round appears: step 0 lasts
 * durations[0] ms, step 1 lasts durations[1], and so on; after the last
 * one the step stays at durations.length.
 */
export function useSteps(durations: number[]): number {
  const [step, setStep] = useState(0);
  useEffect(() => {
    let elapsed = 0;
    const timers = durations.map((ms, i) => {
      elapsed += ms;
      return window.setTimeout(() => setStep(i + 1), elapsed);
    });
    return () => timers.forEach((t) => window.clearTimeout(t));
    // The round's timings never change while it's on screen.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return step;
}

/** A 3, 2, 1 over the stage before something is shown. */
export function GetReady({ ms }: { ms: number }) {
  const [left, setLeft] = useState(Math.ceil(ms / 1000));
  useEffect(() => {
    const started = Date.now();
    const timer = window.setInterval(() => setLeft(Math.max(1, Math.ceil((ms - (Date.now() - started)) / 1000))), 100);
    return () => window.clearInterval(timer);
  }, [ms]);
  return (
    <div className="eb-get-ready" aria-live="polite">
      <span>Get ready</span>
      <b key={left}>{left}</b>
    </div>
  );
}

/** Where a pointer is, in the SVG's own coordinates. */
export function svgPoint(e: ReactPointerEvent<SVGSVGElement>): [number, number] {
  const svg = e.currentTarget;
  const matrix = svg.getScreenCTM();
  if (!matrix) return [0, 0];
  const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(matrix.inverse());
  return [p.x, p.y];
}

/**
 * Pointer handlers for dragging inside an SVG: a press anywhere jumps
 * there, and the drag keeps going even if the finger leaves the SVG.
 */
export function dragHandlers(onPoint: (p: [number, number]) => void, disabled: boolean) {
  return {
    onPointerDown(e: ReactPointerEvent<SVGSVGElement>) {
      if (disabled) return;
      e.currentTarget.setPointerCapture(e.pointerId);
      onPoint(svgPoint(e));
    },
    onPointerMove(e: ReactPointerEvent<SVGSVGElement>) {
      if (disabled || !e.currentTarget.hasPointerCapture(e.pointerId)) return;
      onPoint(svgPoint(e));
    },
  };
}

/** A point `len` from (cx, cy) at `deg`, counterclockwise from pointing right (SVG y runs down). */
export function polar(cx: number, cy: number, deg: number, len: number): [number, number] {
  const r = (deg * Math.PI) / 180;
  return [cx + Math.cos(r) * len, cy - Math.sin(r) * len];
}

/** An arc from `from` counterclockwise through `sweep` degrees. */
export function arcPath(cx: number, cy: number, from: number, sweep: number, r: number): string {
  const [x0, y0] = polar(cx, cy, from, r);
  const [x1, y1] = polar(cx, cy, from + sweep, r);
  return `M ${x0} ${y0} A ${r} ${r} 0 ${sweep > 180 ? 1 : 0} 0 ${x1} ${y1}`;
}
