import { useLayoutEffect, type RefObject } from "react";
import type { Axis } from "./types";

// Drawing helpers shared by the lobby preview, the guessing stage and the
// reveal. Objects are inline SVGs (see useSvgText), sized along their own
// axis with the other side left to the drawing's aspect ratio.

/** Matches .baseline{bottom:48px} in game.css. */
export const BASELINE_OFFSET = 48;

export function article(name: string) {
  return /^[aeiou]/i.test(name) ? "an" : "a";
}

export function formatMeters(m: number) {
  if (m < 1) return `${m.toFixed(3)} m`;
  if (m < 10) return `${m.toFixed(2)} m`;
  return `${m.toFixed(1)} m`;
}

export function formatDuration(ms: number | null) {
  return ms === null ? "No limit" : `${ms / 1000}s`;
}

/** Sizes the SVG inside `container` to `length_m` at `pxPerMeter`. */
export function applySize(container: HTMLElement | null, axis: Axis, pxPerMeter: number, length_m: number) {
  const svg = container?.querySelector("svg");
  if (!svg) return;
  const px = `${Math.max(4, length_m * pxPerMeter)}px`;
  svg.style.width = axis === "width" ? px : "auto";
  svg.style.height = axis === "width" ? "auto" : px;
}

/** An object's drawing. Its markup is static SVG from this repo. */
export function ObjectVisual({ svg, spanRef }: { svg: string | null; spanRef?: RefObject<HTMLSpanElement | null> }) {
  return <span ref={spanRef} className="obj-visual" dangerouslySetInnerHTML={svg ? { __html: svg } : undefined} />;
}

/** Keeps the drawing in `ref` at a fixed size once its markup is in. */
export function useFixedSize(ref: RefObject<HTMLElement | null>, svg: string | null, axis: Axis, pxPerMeter: number, length_m: number) {
  useLayoutEffect(() => {
    if (svg) applySize(ref.current, axis, pxPerMeter, length_m);
  }, [ref, svg, axis, pxPerMeter, length_m]);
}
