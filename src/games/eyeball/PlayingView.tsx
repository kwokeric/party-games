import { useCallback, useEffect, useRef, useState } from "react";
import { ConnectionStatus, CountdownRing, CtaNote, PlayTopbar, PlayView, RoundTrack } from "../../shared/Play";
import type { GameConnection } from "../../shared/useGameConnection";
import { useNoScroll } from "../../shared/useNoScroll";
import { AnglePlay } from "./Angle";
import { BalancePlay } from "./Balance";
import { ClockPlay } from "./Clock";
import { CountPlay } from "./Count";
import { MeetPlay } from "./Meet";
import { PourPlay } from "./Pour";
import { KIND_TITLES, type Answer, type Kind } from "./rules";
import { SizePlay } from "./SameSize";
import { SlicePlay } from "./Slice";
import { SplitPlay } from "./Split";
import { TempoPlay } from "./Tempo";
import { TrackPlay } from "./Track";
import type { Player, Round } from "./types";

// These send their answer by themselves (the last tap, letting go), so they
// have no Lock in button.
const SENDS_ITSELF: Kind[] = ["tempo", "clock", "pour", "meet"];

type Props = {
  connection: GameConnection;
  round: Round;
  players: Player[];
};

export function PlayingView({ connection, round, players }: Props) {
  const { room, send, status } = connection;
  const { spec } = round;
  const [locked, setLocked] = useState(round.answered);
  const [draft, setDraft] = useState<Answer | null>(null);
  const [note, setNote] = useState<string | null>(null);

  // Dragging an arm, a pin or a ring shouldn't scroll the page instead.
  useNoScroll();

  const submit = useCallback(
    (value: Answer) => {
      setLocked(true);
      send({ type: "answer", value, round: round.roundNumber });
    },
    [send, round.roundNumber]
  );

  // The server keeps what's on screen, and counts it if time runs out
  // before it's locked in. Nothing is sent until there's something to
  // send, so a reload doesn't wipe what the server already has.
  const sentDraft = useRef(false);
  useEffect(() => {
    if (locked || (draft === null && !sentDraft.current)) return;
    sentDraft.current = true;
    send({ type: "draft", value: draft, round: round.roundNumber });
  }, [draft, locked, send, round.roundNumber]);

  const answeredCount = players.filter((p) => p.answered).length;
  const play = { locked, setDraft, submit, setNote };
  const sendsItself = SENDS_ITSELF.includes(spec.kind);

  const cta =
    sendsItself ? (
      <CtaNote strong={locked ? "Locked in" : undefined} text={locked ? "Waiting for everyone else…" : (note ?? "")} />
    ) : (
      <>
        {locked ? <CtaNote strong="Locked in" text="Waiting for everyone else…" /> : note && <CtaNote text={note} />}
        <button className="play-btn" type="button" disabled={locked || draft === null} onClick={() => draft !== null && submit(draft)}>
          {locked ? "Locked in" : "Lock it in"}
        </button>
      </>
    );

  return (
    <PlayView cta={cta}>
      <PlayTopbar title="Eyeball" subtitle={`Round ${round.roundNumber} of ${round.maxRounds} · ${KIND_TITLES[spec.kind]}`} room={room} />

      <section className="play-card eb-status">
        {/* No ticking seconds during Clock: they'd be a timer to hold against. */}
        {spec.kind === "clock" ? (
          <span className="eb-ring-off" aria-hidden="true">?</span>
        ) : (
          <CountdownRing connection={connection} endsAt={round.endsAt} durationMs={round.durationMs} />
        )}
        <div className="eb-status-main">
          <div className="eb-status-row">
            <span className="eb-status-text">
              <b>
                {answeredCount} of {players.length}
              </b>{" "}
              locked in
            </span>
            <ConnectionStatus connected={status === "connected"} />
          </div>
          <RoundTrack roundNumber={round.roundNumber} maxRounds={round.maxRounds} />
        </div>
      </section>

      <section className="play-card eb-round">
        {round.answered && !sendsItself ? (
          <p className="eb-waiting">You've locked in your answer. Waiting for everyone else…</p>
        ) : spec.kind === "count" ? (
          <CountPlay spec={spec} {...play} />
        ) : spec.kind === "angle" ? (
          <AnglePlay spec={spec} {...play} />
        ) : spec.kind === "track" ? (
          <TrackPlay spec={spec} {...play} />
        ) : spec.kind === "tempo" ? (
          <TempoPlay spec={spec} {...play} />
        ) : spec.kind === "clock" ? (
          <ClockPlay spec={spec} {...play} />
        ) : spec.kind === "slice" ? (
          <SlicePlay spec={spec} {...play} />
        ) : spec.kind === "pour" ? (
          <PourPlay spec={spec} {...play} />
        ) : spec.kind === "balance" ? (
          <BalancePlay spec={spec} {...play} />
        ) : spec.kind === "size" ? (
          <SizePlay spec={spec} {...play} />
        ) : spec.kind === "meet" ? (
          <MeetPlay spec={spec} {...play} />
        ) : (
          <SplitPlay spec={spec} {...play} />
        )}
      </section>
    </PlayView>
  );
}
