import { useEffect, useRef } from "react";
import { paintStrokes } from "./drawing";
import type { Point } from "./rules";

/** A finished drawing, redrawn whenever the canvas changes size. */
export function StrokesCanvas({ strokes, id }: { strokes: Point[][]; id?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ro = new ResizeObserver(() => paintStrokes(canvas, strokes));
    ro.observe(canvas);
    return () => ro.disconnect();
  }, [strokes]);
  return <canvas id={id} ref={ref} className="tele-canvas" />;
}
