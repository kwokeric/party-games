// Pan and zoom for the board, used by every in-game screen (Board.tsx
// renders the cells).

import type { Cell } from "./rules";

const CELL = 26; // px, must match the .hc-cell size in game.css
// Where cell (0, 0) starts inside the grid content: the row-label column
// (18px) or column-label row (14px), the 3px gap, then the grid's 1px
// border — all from game.css. Cells are CELL wide with a 2px gap.
const ORIGIN_X = 18 + 3 + 1;
const ORIGIN_Y = 14 + 3 + 1;
const PITCH = CELL + 2;
export const CELL_PX = CELL;

export type PanZoom = {
  zoomIn(): void;
  zoomOut(): void;
  /** Back to the default scale and position. */
  reset(): void;
  /** Zooms in `factor` times past the home view, centered on one cell. */
  centerOn(cell: Cell, factor?: number): void;
  destroy(): void;
};

// A real pinch-to-zoom + drag-to-pan viewport: a fixed-size window
// (overflow:hidden) clipping a much larger absolutely-positioned content
// block, moved/scaled via a CSS transform — the same mechanic as a map.
// A plain tap (no meaningful drag, only one finger ever down) resolves to
// the cell under the pointer via elementFromPoint, which — because it
// reads real painted layout — accounts for the current pan/zoom transform
// automatically, so no manual reverse-transform math is needed.
//
// With `fit`, the default view scales the whole board to the viewport's
// width (and never lets you zoom out past that), so it can run edge to edge.
export function initPanZoom(
  viewport: HTMLElement,
  content: HTMLElement,
  {
    minScale = 0.45,
    maxScale = 3,
    initialScale = 0.9,
    fit = false,
    onTap,
  }: { minScale?: number; maxScale?: number; initialScale?: number; fit?: boolean; onTap?: (cell: Cell) => void } = {},
): PanZoom {
  let scale = initialScale;
  let x = 0;
  let y = 0;
  const pointers = new Map<number, { x: number; y: number }>();
  let panStart: { x: number; y: number } | null = null;
  let pinchStartDist: number | null = null;
  let dragDistance = 0;
  let singlePointerTap = false;

  // Only meaningful once the viewport is laid out (a hidden view measures 0).
  function homeScale() {
    if (!fit || !viewport.clientWidth || !content.offsetWidth) return initialScale;
    const fitted = viewport.clientWidth / content.offsetWidth;
    minScale = fitted;
    return fitted;
  }

  function apply() {
    content.style.transform = `translate(${x}px, ${y}px) scale(${scale})`;
  }

  function clampPosition() {
    const vw = viewport.clientWidth;
    const vh = viewport.clientHeight;
    const cw = content.offsetWidth * scale;
    const ch = content.offsetHeight * scale;
    x = cw <= vw ? (vw - cw) / 2 : Math.min(0, Math.max(vw - cw, x));
    y = ch <= vh ? (vh - ch) / 2 : Math.min(0, Math.max(vh - ch, y));
  }

  function zoomAt(clientX: number, clientY: number, factor: number) {
    const rect = viewport.getBoundingClientRect();
    const px = clientX - rect.left;
    const py = clientY - rect.top;
    const newScale = Math.min(maxScale, Math.max(minScale, scale * factor));
    const ratio = newScale / scale;
    x = px - (px - x) * ratio;
    y = py - (py - y) * ratio;
    scale = newScale;
    clampPosition();
    apply();
  }

  const listeners = new AbortController();
  const { signal } = listeners;

  viewport.addEventListener(
    "wheel",
    (e) => {
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.1 : 1 / 1.1;
      zoomAt(e.clientX, e.clientY, factor);
    },
    { passive: false, signal },
  );

  viewport.addEventListener(
    "pointerdown",
    (e) => {
      viewport.setPointerCapture(e.pointerId);
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      viewport.classList.add("panning");
      if (pointers.size === 1) {
        panStart = { x: e.clientX, y: e.clientY };
        dragDistance = 0;
        singlePointerTap = true;
      } else {
        pinchStartDist = null;
        singlePointerTap = false;
      }
    },
    { signal },
  );

  viewport.addEventListener(
    "pointermove",
    (e) => {
      const prev = pointers.get(e.pointerId);
      if (!prev) return;
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

      if (pointers.size === 2) {
        const [a, b] = [...pointers.values()];
        const dist = Math.hypot(a.x - b.x, a.y - b.y);
        const midX = (a.x + b.x) / 2;
        const midY = (a.y + b.y) / 2;
        if (pinchStartDist != null) zoomAt(midX, midY, dist / pinchStartDist);
        pinchStartDist = dist;
      } else if (pointers.size === 1 && panStart) {
        dragDistance += Math.hypot(e.clientX - prev.x, e.clientY - prev.y);
        x += e.clientX - panStart.x;
        y += e.clientY - panStart.y;
        panStart = { x: e.clientX, y: e.clientY };
        clampPosition();
        apply();
      }
    },
    { signal },
  );

  function release(e: PointerEvent) {
    const wasTap = singlePointerTap && pointers.size === 1 && dragDistance < 6;
    pointers.delete(e.pointerId);
    if (pointers.size < 2) pinchStartDist = null;
    panStart = pointers.size === 1 ? [...pointers.values()][0] : null;
    if (pointers.size === 0) viewport.classList.remove("panning");

    if (wasTap && onTap) {
      const el = document.elementFromPoint(e.clientX, e.clientY);
      if (el instanceof HTMLElement && el.classList.contains("hc-cell")) {
        onTap({ col: Number(el.dataset.col), row: Number(el.dataset.row) });
      }
    }
    singlePointerTap = false;
  }
  viewport.addEventListener("pointerup", release, { signal });
  viewport.addEventListener("pointercancel", release, { signal });

  clampPosition();
  apply();

  const zoomCentered = (factor: number) => {
    const rect = viewport.getBoundingClientRect();
    zoomAt(rect.left + viewport.clientWidth / 2, rect.top + viewport.clientHeight / 2, factor);
  };

  return {
    zoomIn: () => zoomCentered(1.3),
    zoomOut: () => zoomCentered(1 / 1.3),
    reset: () => {
      scale = homeScale();
      x = 0;
      y = 0;
      clampPosition();
      apply();
    },
    centerOn: ({ col, row }, factor = 2) => {
      scale = Math.min(maxScale, homeScale() * factor);
      x = viewport.clientWidth / 2 - (ORIGIN_X + col * PITCH + CELL / 2) * scale;
      y = viewport.clientHeight / 2 - (ORIGIN_Y + row * PITCH + CELL / 2) * scale;
      clampPosition();
      apply();
    },
    destroy: () => listeners.abort(),
  };
}
