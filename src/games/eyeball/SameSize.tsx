import { useEffect, useState } from "react";
import { avatarColor } from "../../shared/Avatar";
import { ACCENT, INK, Prompt, Shape, Stage, dragHandlers, type PlayProps, type RevealProps } from "./parts";
import { answerError, type Answer } from "./rules";
import { Ruler } from "./Ruler";
import { SQUARE_MAX, SQUARE_MIN, squareSide, type SizeSpec } from "./shapes";

// The middle of the square.
const CX = 725;
const CY = 500;

export function SizePlay({ spec, locked, setDraft, setNote }: PlayProps<SizeSpec>) {
  const [side, setSide] = useState<number | null>(null);

  useEffect(() => {
    setNote(side === null ? "Drag the square's corner" : null);
    setDraft(side);
  }, [side, setDraft, setNote]);

  const drag = dragHandlers(([x, y]) => {
    const reach = 2 * Math.max(Math.abs(x - CX), Math.abs(y - CY));
    setSide(Math.round(Math.min(SQUARE_MAX, Math.max(SQUARE_MIN, reach))));
  }, locked);

  const shown = side ?? spec.start;
  return (
    <>
      <Prompt kicker="Same Size" title="Match the size" sub="Resize the blue square until it covers the same area as the black shape." />
      <Stage>
        <svg className="eb-svg eb-drag" viewBox="0 0 1000 1000" role="img" aria-label="Drag to resize the square" {...drag}>
          <Shape points={spec.shape} fill={INK} />
          <rect x={CX - shown / 2} y={CY - shown / 2} width={shown} height={shown} fill="#dfe9fb" stroke={ACCENT} strokeWidth="12" />
          <circle cx={CX + shown / 2} cy={CY + shown / 2} r="36" fill="#ffffff" stroke={ACCENT} strokeWidth="12" />
        </svg>
      </Stage>
    </>
  );
}

/** How much bigger (or smaller, below 0) the square's area is than the shape's, as a fraction. */
const bigger = (spec: SizeSpec, side: number) => (side / squareSide(spec)) ** 2 - 1;

export function SizeReveal({ spec, results, indexOf, myId }: RevealProps<SizeSpec>) {
  const mine = results.find((r) => r.id === myId)?.answer;
  const right = squareSide(spec);
  return (
    <>
      <Prompt kicker="Same Size" title="Here's the right size" sub={typeof mine === "number" ? "The gray square is the answer, and the outline is yours." : "The gray square is the answer."} />
      <Stage>
        <svg className="eb-svg" viewBox="0 0 1000 1000" role="img" aria-label="The square that matches, and how close everyone was">
          <g transform="translate(0 -130)">
            <Shape points={spec.shape} fill={INK} />
            <rect x={CX - right / 2} y={CY - right / 2} width={right} height={right} fill="#d8d4cb" />
            {typeof mine === "number" && (
              <rect x={CX - mine / 2} y={CY - mine / 2} width={mine} height={mine} fill="none" stroke={avatarColor(indexOf(myId ?? ""))} strokeWidth="12" />
            )}
          </g>
          {/* From 60% too small to 60% too big, where the score reaches 0. */}
          <Ruler results={results} indexOf={indexOf} xOf={(side) => 500 + (bigger(spec, side) / 0.6) * 450} target={500} ends={["Too small", "Too big"]} />
        </svg>
      </Stage>
    </>
  );
}

export function sizeFormat(answer: Answer, _error: number, spec: { kind: string }) {
  const size = spec as SizeSpec;
  const percent = Math.round(answerError(size, answer) * 100);
  return { value: "", off: percent ? `${percent}% too ${bigger(size, answer as number) > 0 ? "big" : "small"}` : "Spot on" };
}
