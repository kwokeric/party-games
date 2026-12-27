import { useEffect, useRef, useState } from "react";
import { avatarColor } from "../../shared/Avatar";
import { ACCENT, Badge, INK, Prompt, Shape, Stage, dragHandlers, type PlayProps, type RevealProps } from "./parts";
import type { Answer, Point } from "./rules";
import { biggerPiece, cleanCut, slice, type SliceSpec } from "./shapes";

/** Both ends of a cut, run on past the shape. */
function cutEnds([x1, y1, x2, y2]: number[]): [Point, Point] {
  const length = Math.hypot(x2 - x1, y2 - y1);
  const [ux, uy] = [(x2 - x1) / length, (y2 - y1) / length];
  // From the point of the line nearest the middle of the stage.
  const along = (500 - x1) * ux + (500 - y1) * uy;
  const [mx, my] = [x1 + ux * along, y1 + uy * along];
  return [
    [mx - ux * 440, my - uy * 440],
    [mx + ux * 440, my + uy * 440],
  ];
}

const ratio = (big: number) => `${big} : ${100 - big}`;

export function SlicePlay({ spec, locked, setDraft, setNote }: PlayProps<SliceSpec>) {
  const from = useRef<Point | null>(null);
  const [drawn, setDrawn] = useState<number[] | null>(null);
  const cut = drawn && cleanCut(spec.shape, drawn);

  useEffect(() => {
    const valid = drawn && cleanCut(spec.shape, drawn);
    setNote(valid ? null : "Drag across the shape");
    setDraft(valid);
  }, [drawn, spec.shape, setDraft, setNote]);

  // A new press starts a new cut.
  const drag = dragHandlers((p) => {
    from.current ??= p;
    setDrawn([...from.current, ...p]);
  }, locked);
  const ends = cut && cutEnds(cut);

  return (
    <>
      <Prompt
        kicker="Slice"
        title={spec.big === 50 ? "Cut it in half" : `Cut it ${ratio(spec.big)}`}
        sub={spec.big === 50 ? "Drag a line right across, so both pieces are the same size." : "Drag a line right across. Either piece can be the big one."}
      />
      <Stage>
        <svg
          className="eb-svg eb-drag"
          viewBox="0 0 1000 1000"
          role="img"
          aria-label="Drag a line across the shape"
          onPointerDown={(e) => {
            from.current = null;
            drag.onPointerDown(e);
          }}
          onPointerMove={drag.onPointerMove}
        >
          <Shape points={spec.shape} fill={INK} />
          {ends ? (
            <>
              <CutLine ends={ends} color="#ffffff" width={24} />
              <CutLine ends={ends} color={ACCENT} width={12} />
            </>
          ) : (
            drawn && <CutLine ends={[[drawn[0], drawn[1]], [drawn[2], drawn[3]]]} color={ACCENT} width={12} />
          )}
        </svg>
      </Stage>
    </>
  );
}

function CutLine({ ends: [a, b], color, width }: { ends: [Point, Point]; color: string; width: number }) {
  return <line x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke={color} strokeWidth={width} strokeLinecap="round" />;
}

// There are endless right answers, so everyone's cuts at once would only be
// a tangle: this shows yours, and the round's best if that's someone else's.
export function SliceReveal({ spec, results, indexOf, myId }: RevealProps<SliceSpec>) {
  const cuts = results.flatMap((r) => (Array.isArray(r.answer) ? [{ id: r.id, name: r.name, cut: r.answer }] : []));
  const best = cuts[0];
  const mine = cuts.find((c) => c.id === myId);
  const colored = mine ?? best;
  const shown = cuts.filter((c) => c === best || c === mine);
  const pieces = colored && slice(spec.shape, colored.cut);

  let sub = "Nobody made a cut.";
  if (mine && best && mine !== best) sub = `Your two pieces are colored in. ${best.name}'s cut was the closest.`;
  else if (mine) sub = "Your two pieces are colored in, and yours was the closest.";
  else if (best) sub = `${best.name}'s cut was the closest.`;

  return (
    <>
      <Prompt kicker="Slice" title={spec.big === 50 ? "Half and half?" : `Was it ${ratio(spec.big)}?`} sub={sub} />
      <Stage>
        <svg className="eb-svg" viewBox="0 0 1000 1000" role="img" aria-label="Where the shape was cut">
          <Shape points={spec.shape} fill={INK} />
          {pieces && (
            <>
              <Shape points={pieces[0]} fill="#8fb4f5" />
              <Shape points={pieces[1]} fill="#f3c3a6" />
            </>
          )}
          {shown.map((c) => (
            <CutLine key={c.id} ends={cutEnds(c.cut)} color={avatarColor(indexOf(c.id))} width={c === colored ? 14 : 9} />
          ))}
          {/* At opposite ends, so close cuts' badges stay apart. */}
          {shown.map((c, i) => (
            <Badge key={c.id} at={badgeSpot(c.cut, i)} color={avatarColor(indexOf(c.id))} name={c.name} />
          ))}
        </svg>
      </Stage>
    </>
  );
}

/** The upper end of a cut for the first badge, the lower end for the second. */
function badgeSpot(cut: number[], i: number): Point {
  const [top, bottom] = cutEnds(cut).sort((a, b) => a[1] - b[1] || a[0] - b[0]);
  const [x, y] = i === 0 ? top : bottom;
  return [Math.min(955, Math.max(45, x)), Math.min(955, Math.max(45, y))];
}

export function sliceFormat(answer: Answer, error: number, spec: { kind: string }) {
  const big = Math.round(biggerPiece((spec as SliceSpec).shape, answer as number[]));
  return { value: ratio(big), off: `${Math.round(error * 100)}% off` };
}
