import type { CSSProperties } from "react";
import { ConnectionStatus, CtaNote, PlayTopbar, PlayView, RoundTrack } from "../../shared/Play";
import { ResultRow } from "../../shared/Results";
import { Chameleon } from "./Chameleon";
import { rgbCss } from "./rules";
import type { Player, Reveal } from "./types";

type Props = {
  room: string | null;
  connected: boolean;
  reveal: Reveal;
  players: Player[];
  myId: string | null;
  send: (message: object) => void;
};

export function RevealView({ room, connected, reveal, players, myId, send }: Props) {
  const { roundNumber, maxRounds, target, results } = reveal;
  const topScore = results.length ? results[0].score : 0;
  const mineIndex = results.findIndex((r) => r.id === myId);
  const me = players.find((p) => p.id === myId);
  const readyCount = players.filter((p) => p.ready).length;
  const indexOf = (id: string) => players.findIndex((p) => p.id === id);
  const stageStyle = { "--target-color": rgbCss(target) } as CSSProperties;

  return (
    <PlayView
      cta={
        <>
          <CtaNote
            strong={`${readyCount} of ${players.length} ready`}
            text={roundNumber < maxRounds ? `Next: round ${roundNumber + 1}` : "Final results next"}
          />
          <button className="play-btn" type="button" disabled={me?.ready} onClick={() => send({ type: "ready" })}>
            {me?.ready ? "Waiting…" : "Ready"}
          </button>
        </>
      }
    >
      <PlayTopbar title="Match the Color" subtitle={`Round ${roundNumber} of ${maxRounds} · Results`} room={room} />

      <section className="play-card mtc-reveal-card">
        <div className="mtc-reveal-top">
          <RoundTrack roundNumber={roundNumber} maxRounds={maxRounds} />
          <ConnectionStatus connected={connected} />
        </div>
        {/* Everyone's chameleon, standing on the target color. */}
        <div id="reveal-stage" className="reveal-stage" style={stageStyle}>
          <div className="ground" />
          <div className="lineup">
            {results.map((r) => (
              <div
                key={r.id}
                className={"lineup-slot" + (r.id === myId ? " is-you" : "") + (r.score === topScore ? " is-winner" : "")}
              >
                <Chameleon color={r} />
                <span className="lineup-tag">{r.id === myId ? "You" : r.name}</span>
              </div>
            ))}
          </div>
        </div>
        <p className="mtc-summary">
          {mineIndex >= 0 ? (
            <>
              Your match <b>{results[mineIndex].score}%</b> · {ordinal(mineIndex + 1)} this round
            </>
          ) : (
            `Target: ${target.name}`
          )}
        </p>
      </section>

      <section className="play-card">
        <div className="play-card-head">
          <h2>Results</h2>
          <span>Match</span>
        </div>
        <ol className="play-list">
          {results.map((r, i) => (
            <ResultRow
              key={r.id}
              place={i + 1}
              name={r.name}
              avatarIndex={indexOf(r.id)}
              isYou={r.id === myId}
              extra={<span className="mtc-swatch" style={{ background: rgbCss(r) }} />}
              score={`${r.score}%`}
              ready={players.find((p) => p.id === r.id)?.ready ?? false}
            />
          ))}
        </ol>
      </section>
    </PlayView>
  );
}

function ordinal(n: number) {
  const suffix = n % 100 >= 11 && n % 100 <= 13 ? "th" : (["th", "st", "nd", "rd"][n % 10] ?? "th");
  return `${n}${suffix}`;
}
