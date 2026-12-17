import { useEffect, useState } from "react";
import { GET_READY_MS, type Answer, type CountSpec } from "./rules";
import { GetReady, INK, Prompt, Stage, useSteps, type PlayProps } from "./parts";

function Dots({ spec, faded }: { spec: CountSpec; faded?: boolean }) {
  return (
    <svg className="eb-svg" viewBox="0 0 1000 1000" role="img" aria-label={`${spec.dots.length} dots`}>
      {spec.dots.map(([x, y], i) => (
        <circle key={i} cx={x * 1000} cy={y * 1000} r="12" fill={INK} fillOpacity={faded ? 0.8 : 1} />
      ))}
    </svg>
  );
}

const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9"];

export function CountPlay({ spec, locked, setDraft, setNote }: PlayProps<CountSpec>) {
  const step = useSteps([GET_READY_MS, spec.flashMs]);
  const [typed, setTyped] = useState("");

  useEffect(() => {
    setNote(step < 2 ? "Watch closely…" : typed ? null : "Type how many you saw");
    setDraft(step >= 2 && typed ? Number(typed) : null);
  }, [step, typed, setDraft, setNote]);

  const press = (key: string) => {
    if (locked) return;
    setTyped((t) => (key === "del" ? t.slice(0, -1) : t.length >= 4 || (t === "" && key === "0") ? t : t + key));
  };

  if (step < 2) {
    return (
      <>
        <Prompt kicker="Count" title="How many dots?" />
        <Stage>{step === 0 ? <GetReady ms={GET_READY_MS} /> : <Dots spec={spec} />}</Stage>
      </>
    );
  }

  return (
    <>
      <Prompt kicker="Count" title="How many dots were there?" />
      <div className="eb-number" aria-live="polite">
        {typed || <span className="eb-number-empty">?</span>}
      </div>
      <div className="eb-keypad">
        {KEYS.map((k) => (
          <button key={k} type="button" disabled={locked} onClick={() => press(k)}>
            {k}
          </button>
        ))}
        <button type="button" className="is-quiet" disabled={locked || !typed} onClick={() => press("del")}>
          Delete
        </button>
        <button type="button" disabled={locked} onClick={() => press("0")}>
          0
        </button>
      </div>
    </>
  );
}

export function CountReveal({ spec }: { spec: CountSpec }) {
  return (
    <>
      <Prompt kicker="Count" title={`There were ${spec.dots.length} dots`} />
      <Stage className="is-short">
        <Dots spec={spec} faded />
      </Stage>
    </>
  );
}

export function countFormat(answer: Answer, error: number) {
  return { value: String(answer), off: `${Math.round(error * 100)}% off` };
}
