import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { avatarColor } from "../../shared/Avatar";
import { spread } from "./layout";
import { Badge, INK, Prompt, SOFT, Shape, Stage, type PlayProps, type RevealProps } from "./parts";
import type { Answer, Point } from "./rules";
import { fillHeight, glassWidth, type PourSpec } from "./shapes";

const WATER = "#8fb4f5";
const BOTTOM = 850;
const TOP = 170;
const yOf = (height: number) => BOTTOM - height * (BOTTOM - TOP);

// Shorter than this is a slip, not a pour, so it doesn't use up the one try.
const MIN_POUR_MS = 150;

/** The outline of the glass up to a height: down the left side, then up the right. */
function outline(spec: PourSpec, height: number): Point[] {
  const steps = Array.from({ length: 81 }, (_, i) => (i / 80) * height);
  return [
    ...[...steps].reverse().map((h): Point => [500 - glassWidth(spec, h), yOf(h)]),
    ...steps.map((h): Point => [500 + glassWidth(spec, h), yOf(h)]),
  ];
}

function Glass({ spec, percent }: { spec: PourSpec; percent: number }) {
  const glass = useMemo(() => outline(spec, 1), [spec]);
  return (
    <>
      <Shape points={glass} fill="#faf9f7" />
      {percent > 0 && <Shape points={outline(spec, fillHeight(spec, percent))} fill={WATER} />}
      <polyline points={glass.map((p) => p.join(",")).join(" ")} fill="none" stroke={INK} strokeWidth="16" strokeLinejoin="round" strokeLinecap="round" />
    </>
  );
}

export function PourPlay({ spec, locked, submit, setNote }: PlayProps<PourSpec>) {
  const [step, setStep] = useState<"idle" | "pouring" | "done">(locked ? "done" : "idle");
  const [percent, setPercent] = useState(0);
  const [slip, setSlip] = useState<string | null>(null);
  const startedAt = useRef(0);

  const percentAt = (time: number) => Math.min(100, Math.max(0, (100 * (time - startedAt.current)) / spec.fullMs));

  function stop(value: number) {
    setPercent(value);
    setStep("done");
    submit(value);
  }

  useEffect(() => {
    if (step !== "pouring") return;
    let frame = requestAnimationFrame(function tick() {
      const now = percentAt(performance.now());
      // Full to the brim: there's nothing left to pour.
      if (now >= 100) return stop(100);
      setPercent(now);
      frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
    // Only the start of a pour matters here; the rest never changes during a round.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step]);

  useEffect(() => {
    if (step === "idle") setNote(slip ?? "Hold the glass to pour");
    else if (step === "pouring") setNote(`Let go at ${spec.target}%`);
    else setNote(null);
  }, [step, slip, spec.target, setNote]);

  function again(why: string) {
    setSlip(why);
    setPercent(0);
    setStep("idle");
  }

  function press(e: ReactPointerEvent<SVGSVGElement>) {
    if (step !== "idle" || locked) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    startedAt.current = e.timeStamp;
    setSlip(null);
    setStep("pouring");
  }

  function release(e: ReactPointerEvent<SVGSVGElement>) {
    if (step !== "pouring") return;
    if (e.timeStamp - startedAt.current < MIN_POUR_MS) again("That was a tap. Hold to pour, then let go");
    else stop(Math.round(percentAt(e.timeStamp) * 10) / 10);
  }

  const half = fillHeight(spec, 50);
  const halfW = glassWidth(spec, half) - 16;
  return (
    <>
      <Prompt
        kicker="Pour"
        title={`Fill it to ${spec.target}%`}
        sub={spec.guide ? "Hold to pour, let go to stop. One pour only. The dotted line is half full." : "Hold to pour, let go to stop. You only get one pour."}
      />
      <Stage>
        <svg
          className="eb-svg eb-drag eb-hold-area"
          viewBox="0 0 1000 1000"
          role="img"
          aria-label="Hold to pour"
          onPointerDown={press}
          onPointerUp={release}
          // The phone took the touch away (a call, a system gesture): not their fault.
          onPointerCancel={() => step === "pouring" && again("Your pour was interrupted. Try again")}
          onContextMenu={(e) => e.preventDefault()}
        >
          <Glass spec={spec} percent={percent} />
          {step === "pouring" && <rect x="486" y="0" width="28" height={yOf(fillHeight(spec, percent))} fill={WATER} />}
          {spec.guide && <line x1={500 - halfW} y1={yOf(half)} x2={500 + halfW} y2={yOf(half)} stroke={SOFT} strokeWidth="8" strokeDasharray="2 20" strokeLinecap="round" />}
          {step === "idle" && (
            <text x="500" y="90" textAnchor="middle" className="eb-svg-label is-small is-accent">
              Hold to pour
            </text>
          )}
        </svg>
      </Stage>
    </>
  );
}

// How far apart badges sit beside the glass, and their two columns.
const BADGE_GAP = 42;
const BADGE_COLUMNS = [862, 942];

export function PourReveal({ spec, results, indexOf, myId }: RevealProps<PourSpec>) {
  const answers = results
    .flatMap((r) => (typeof r.answer === "number" ? [{ id: r.id, name: r.name, height: fillHeight(spec, r.answer) }] : []))
    .sort((a, b) => yOf(a.height) - yOf(b.height));
  const badgeY = spread(answers.map((a) => yOf(a.height)), BADGE_GAP, 60, 940);
  const marks = answers.map((a, i) => ({
    ...a,
    y: yOf(a.height),
    w: glassWidth(spec, a.height),
    badge: [BADGE_COLUMNS[i % 2], badgeY[i]] as Point,
    color: avatarColor(indexOf(a.id)),
  }));
  const mine = results.find((r) => r.id === myId)?.answer;
  const target = fillHeight(spec, spec.target);
  const targetW = glassWidth(spec, target);
  return (
    <>
      <Prompt kicker="Pour" title={`${spec.target}% was here`} sub="The dashed line is the answer." />
      <Stage>
        <svg className="eb-svg" viewBox="0 0 1000 1000" role="img" aria-label="How full everyone's glass was, against the target">
          <Glass spec={spec} percent={typeof mine === "number" ? mine : 0} />
          {marks.map(({ id, y, w, badge, color }) => (
            <g key={id} stroke={color} strokeLinecap="round">
              <line x1={500 - w + 14} y1={y} x2={500 + w - 14} y2={y} strokeWidth="9" />
              <line x1={500 + w + 14} y1={y} x2={badge[0]} y2={badge[1]} strokeWidth="5" />
            </g>
          ))}
          <line x1={500 - targetW - 50} y1={yOf(target)} x2={500 + targetW - 14} y2={yOf(target)} stroke={INK} strokeWidth="12" strokeDasharray="26 22" strokeLinecap="round" />
          <text x={500 - targetW - 70} y={yOf(target) + 14} textAnchor="end" className="eb-svg-label is-small">
            {spec.target}%
          </text>
          {marks.map(({ id, name, badge, color }) => (
            <Badge key={id} at={badge} color={color} name={name} />
          ))}
        </svg>
      </Stage>
    </>
  );
}

export function pourFormat(answer: Answer, error: number) {
  return { value: `${Math.round(answer as number)}%`, off: `${Math.round(error * 100)}% off` };
}
