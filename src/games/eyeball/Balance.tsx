import { useEffect, useState } from "react";
import { ACCENT, INK, Prompt, SOFT, Shape, Stage, dragHandlers, type PlayProps, type RevealProps } from "./parts";
import type { Answer } from "./rules";
import { Ruler } from "./Ruler";
import { BALANCE_FLOOR, BALANCE_LEFT, BALANCE_W, balancePoint, type BalanceSpec } from "./shapes";

/** The triangle the shape rests on. */
function Support({ x, color }: { x: number; color: string }) {
  const top = BALANCE_FLOOR + 14;
  return <Shape points={[[x, top], [x - 52, top + 94], [x + 52, top + 94]]} fill={color} />;
}

export function BalancePlay({ spec, locked, setDraft, setNote }: PlayProps<BalanceSpec>) {
  const [x, setX] = useState<number | null>(null);

  useEffect(() => {
    setNote(x === null ? "Drag the support" : null);
    setDraft(x);
  }, [x, setDraft, setNote]);

  const drag = dragHandlers(([px]) => setX(Math.round(Math.min(BALANCE_LEFT + BALANCE_W, Math.max(BALANCE_LEFT, px)))), locked);
  return (
    <>
      <Prompt kicker="Balance" title="Find the balance point" sub="Slide the blue support to where the shape would balance." />
      <Stage>
        <svg className="eb-svg eb-drag" viewBox="0 0 1000 1000" role="img" aria-label="Drag the support left or right" {...drag}>
          <Shape points={spec.shape} fill={INK} />
          <line x1="60" y1={BALANCE_FLOOR + 122} x2="940" y2={BALANCE_FLOOR + 122} stroke="#e4e1da" strokeWidth="10" strokeLinecap="round" />
          <Support x={x ?? 500} color={x === null ? SOFT : ACCENT} />
          {x === null && (
            <text x="500" y="810" textAnchor="middle" className="eb-svg-label is-small is-accent">
              Drag me
            </text>
          )}
        </svg>
      </Stage>
    </>
  );
}

export function BalanceReveal({ spec, results, indexOf, myId }: RevealProps<BalanceSpec>) {
  const target = balancePoint(spec.shape);
  const mine = results.find((r) => r.id === myId)?.answer;
  const x = typeof mine === "number" ? mine : target;
  const off = x - target;
  // It falls toward its heavier side, further the more you were off.
  const tilt = Math.abs(off) < 8 ? 0 : -Math.sign(off) * Math.min(8, 2 + Math.abs(off) / 20);
  const [settled, setSettled] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setSettled(true), 350);
    return () => window.clearTimeout(timer);
  }, []);

  let sub = "The black mark is the balance point.";
  if (typeof mine === "number") sub = tilt ? "Yours tipped over. The black mark is the balance point." : "Yours stayed up! The black mark is the balance point.";
  return (
    <>
      <Prompt kicker="Balance" title="Did it balance?" sub={sub} />
      <Stage>
        <svg className="eb-svg" viewBox="0 0 1000 1000" role="img" aria-label="Where the shape balances, and everyone's supports">
          <g className="eb-tip" style={{ transformOrigin: `${x}px ${BALANCE_FLOOR + 8}px`, transform: `rotate(${settled ? tilt : 0}deg)` }}>
            <Shape points={spec.shape} fill={INK} />
          </g>
          <Support x={x} color={typeof mine === "number" ? ACCENT : SOFT} />
          <Ruler results={results} indexOf={indexOf} xOf={(a) => a} target={target} />
        </svg>
      </Stage>
    </>
  );
}

export function balanceFormat(answer: Answer, error: number, spec: { kind: string }) {
  const percent = Math.round(error * 100);
  const right = (answer as number) > balancePoint((spec as BalanceSpec).shape);
  return { value: "", off: percent ? `${percent}% too far ${right ? "right" : "left"}` : "Spot on" };
}
