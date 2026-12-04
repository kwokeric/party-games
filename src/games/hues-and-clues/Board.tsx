import { useLayoutEffect, useRef, type CSSProperties } from "react";
import { CELL_PX, initPanZoom, type PanZoom } from "./grid";
import { cellColor, COLS, ROWS, type Cell } from "./rules";

export const COL_LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";

/** "Column U · Row 12", matching the board's edge labels. */
export function cellLabel(cell: Cell) {
  return `Column ${COL_LETTERS[cell.col]} · Row ${cell.row + 1}`;
}

/** One stable color per player for the whole game, by their place in the player list. */
export const PLAYER_PALETTE = ["#84bcda", "#d56062", "#8c6fd1", "#4fae8f", "#e8a73a", "#c77dc2", "#5aa9e6", "#e07a5f"];

export function initialOf(name: string | undefined) {
  return name?.charAt(0).toUpperCase() || "?";
}

/**
 * Something on a cell: the target star (flag), a placed pin (player), a
 * superseded first guess (ghost), or the pin you're about to lock in (self).
 */
export type Marker = Cell & { type: "flag" | "player" | "ghost" | "self"; label?: string; color?: string };

function Pin({ marker, stacked }: { marker: Marker; stacked: boolean }) {
  let style: CSSProperties | undefined;
  if ((marker.type === "player" || marker.type === "self") && marker.color) style = { background: marker.color };
  if (marker.type === "ghost" && marker.color) style = { borderColor: marker.color, color: marker.color };
  return (
    <div className={"hc-pin" + (stacked ? " hc-pin-stacked" : "")}>
      <div className={`hc-pin-${marker.type}`} style={style}>
        {marker.type === "flag" ? "★" : (marker.label ?? "")}
      </div>
    </div>
  );
}

/** A grid of cells from `cols` × `rows` (inclusive ranges), with any markers on them. */
export function Cells({
  cols = [0, COLS - 1],
  rows = [0, ROWS - 1],
  markers,
  tappable = false,
  className = "hc-color-grid",
}: {
  cols?: [number, number];
  rows?: [number, number];
  markers: Marker[];
  tappable?: boolean;
  className?: string;
}) {
  const cells = [];
  for (let row = rows[0]; row <= rows[1]; row++) {
    for (let col = cols[0]; col <= cols[1]; col++) {
      const here = markers.filter((m) => m.col === col && m.row === row);
      cells.push(
        <div
          key={`${col},${row}`}
          className={"hc-cell" + (tappable ? " tappable" : "")}
          data-col={col}
          data-row={row}
          style={{ background: cellColor({ col, row }) }}
        >
          {here.map((marker, i) => (
            <Pin key={i} marker={marker} stacked={i > 0} />
          ))}
        </div>,
      );
    }
  }
  return (
    <div className={className} style={{ gridTemplateColumns: `repeat(${cols[1] - cols[0] + 1}, ${CELL_PX}px)` }}>
      {cells}
    </div>
  );
}

/**
 * The whole board in a pan-and-zoom window. It starts fitted to the
 * window's width, or zoomed in on `focus` if given, and goes back there
 * whenever `homeKey` changes; marker updates alone leave the view alone.
 */
export function Board({
  markers,
  homeKey,
  focus,
  tappable = false,
  onTap,
  short = false,
}: {
  markers: Marker[];
  homeKey: string;
  focus?: { cell: Cell; factor: number } | null;
  tappable?: boolean;
  onTap?: (cell: Cell) => void;
  short?: boolean;
}) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const panZoom = useRef<PanZoom | null>(null);
  const onTapRef = useRef(onTap);
  useLayoutEffect(() => {
    onTapRef.current = onTap;
  });

  useLayoutEffect(() => {
    if (!viewportRef.current || !contentRef.current) return;
    const pz = initPanZoom(viewportRef.current, contentRef.current, { fit: true, onTap: (cell) => onTapRef.current?.(cell) });
    panZoom.current = pz;
    return () => {
      pz.destroy();
      panZoom.current = null;
    };
  }, []);

  const focusCell = focus ? `${focus.cell.col},${focus.cell.row},${focus.factor}` : "";
  useLayoutEffect(() => {
    const pz = panZoom.current;
    if (!pz) return;
    if (focus) pz.centerOn(focus.cell, focus.factor);
    else pz.reset();
    // Only a new homeKey (or focus) re-homes the view.
  }, [homeKey, focusCell]);

  return (
    <div className={"hc-map" + (short ? " is-short" : "")} ref={viewportRef}>
      <div className="grid-content" ref={contentRef}>
        <div className="hc-col-labels" style={{ gridTemplateColumns: `repeat(${COLS}, ${CELL_PX}px)` }}>
          {Array.from({ length: COLS }, (_, c) => (
            <span key={c}>{COL_LETTERS[c] ?? "?"}</span>
          ))}
        </div>
        <div className="hc-row-labels" style={{ gridTemplateRows: `repeat(${ROWS}, ${CELL_PX}px)` }}>
          {Array.from({ length: ROWS }, (_, r) => (
            <span key={r}>{r + 1}</span>
          ))}
        </div>
        <Cells markers={markers} tappable={tappable} />
      </div>
      <div className="zoom-controls">
        <button className="zoom-btn" type="button" aria-label="Zoom in" onClick={() => panZoom.current?.zoomIn()}>
          +
        </button>
        <button className="zoom-btn" type="button" aria-label="Zoom out" onClick={() => panZoom.current?.zoomOut()}>
          –
        </button>
      </div>
    </div>
  );
}
