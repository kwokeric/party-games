import { useState, type CSSProperties } from "react";
import { CheckIcon } from "../../shared/icons";
import { PlayTopbar, PlayView } from "../../shared/Play";
import { Progress, type Table } from "./table";
import type { Deal } from "./types";
import { useFitText } from "./useFitText";

type Props = {
  room: string | null;
  deal: Deal | null;
  myVote: string | null;
  table: Table;
  send: (message: object) => void;
};

export function VotingView({ room, deal, myVote, table, send }: Props) {
  const [pickedId, setPickedId] = useState<string | null>(null);
  const [peeking, setPeeking] = useState(false);
  const locked = myVote !== null;
  const chosen = myVote ?? pickedId;
  const { nameOf } = table;

  let sub = "Tap a player to vote for them";
  if (locked) sub = `You voted for ${nameOf(myVote)}`;
  else if (pickedId) sub = `Voting for ${nameOf(pickedId)}`;

  const waiting = table.rosterPlayers.filter((p) => p.connected && !p.voted);
  const waitText =
    waiting.length > 0 && waiting.length <= 2 ? `Waiting on ${waiting.map((p) => p.name).join(" and ")}` : "Waiting for everyone else…";

  return (
    <PlayView
      cta={
        <>
          {locked && (
            <p className="play-cta-note">
              <strong>Vote locked</strong>
              <span>{waitText}</span>
            </p>
          )}
          <button
            className="play-btn"
            type="button"
            disabled={locked || !pickedId}
            onClick={() => {
              if (pickedId && !myVote) send({ type: "vote", targetId: pickedId });
            }}
          >
            {locked ? "Locked in" : pickedId ? `Vote for ${nameOf(pickedId)}` : "Lock in vote"}
          </button>
        </>
      }
    >
      <PlayTopbar title="Imposter" subtitle="Vote" room={room} />

      <section className="play-card imp-table-card">
        <div className="imp-table-head">
          <h2>Who's the imposter?</h2>
          <p>{sub}</p>
        </div>
        <SeatingTable table={table} locked={locked} chosen={chosen} onPick={setPickedId}>
          {/* The middle of the table peeks at your word, in case you've
              forgotten it. */}
          <button className={"imp-table-center" + (peeking ? " is-showing" : "")} type="button" onClick={() => setPeeking(!peeking)}>
            {peeking && deal ? (
              <PeekWord deal={deal} />
            ) : (
              <>
                <span>👁 My word</span>
                <small>Tap to peek</small>
              </>
            )}
          </button>
        </SeatingTable>
      </section>

      <Progress table={table} isDone={(p) => p.voted} label="voted" />
    </PlayView>
  );
}

function PeekWord({ deal }: { deal: Deal }) {
  const word = useFitText<HTMLElement>(20, 11);
  return (
    <>
      <small>{deal.isImposter ? "You're the imposter" : "Your word"}</small>
      <b ref={word}>{deal.isImposter ? deal.hint || "No hint" : deal.word}</b>
    </>
  );
}

// Everyone sits around a table with you at the bottom, the others going
// clockwise in deal order. Avatars shrink as the table fills up.
function SeatingTable({
  table,
  locked,
  chosen,
  onPick,
  children,
}: {
  table: Table;
  locked: boolean;
  chosen: string | null;
  onPick: (id: string) => void;
  children: React.ReactNode;
}) {
  const list = table.rosterPlayers;
  const n = list.length;
  const mine = Math.max(0, list.findIndex((p) => p.id === table.myId));
  const style: CSSProperties & Record<"--seat", string> = {
    "--seat": n <= 6 ? "56px" : n <= 8 ? "48px" : n <= 10 ? "42px" : "38px",
  };

  return (
    <div className={"imp-table" + (locked ? " is-locked" : "") + (n > 8 ? " is-crowded" : "")} style={style}>
      {children}
      {list.map((p, index) => {
        const angle = Math.PI / 2 + (((index - mine + n) % n) * 2 * Math.PI) / n;
        const isMe = p.id === table.myId;
        const isChosen = p.id === chosen;
        return (
          <button
            key={p.id}
            className={"imp-seat" + (isMe ? " is-me" : "") + (isChosen ? " is-picked" : "")}
            type="button"
            disabled={isMe || locked}
            style={{ left: `${50 + 38 * Math.cos(angle)}%`, top: `${50 + 38 * Math.sin(angle)}%` }}
            onClick={() => onPick(p.id)}
          >
            {table.avatar(
              p.id,
              undefined,
              isChosen && (
                <span className="imp-seat-check">
                  <CheckIcon size={12} strokeWidth={3.5} />
                </span>
              ),
            )}
            <span className="imp-seat-name">{isMe ? "You" : p.name}</span>
          </button>
        );
      })}
    </div>
  );
}
