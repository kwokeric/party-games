import { PlayTopbar, PlayView } from "../../shared/Play";
import { Podium, ResultRow } from "../../shared/Results";
import type { Final, Player, Standing } from "./types";

type Props = {
  room: string | null;
  final: Final;
  players: Player[];
  myId: string | null;
  send: (message: object) => void;
};

const pts = (n: number) => `${n} pt${n === 1 ? "" : "s"}`;

export function FinalView({ room, final, players, myId, send }: Props) {
  const { order, standings } = final;
  const winner = standings[0];
  const me = players.find((p) => p.id === myId);
  const indexOf = (id: string) => players.findIndex((p) => p.id === id);

  return (
    <PlayView
      cta={
        <button className="play-btn" type="button" disabled={me?.ready} onClick={() => send({ type: "ready" })}>
          {me?.ready ? "Waiting…" : "Play again"}
        </button>
      }
    >
      <PlayTopbar title="Eyeball" subtitle={`Game over · ${order.length} rounds`} room={room} />

      <section className="play-card play-podium-card">
        <div className="play-winner">
          <span className="play-label">Winner</span>
          <h2>{winner?.name ?? "-"}</h2>
          <p>
            <b>{winner ? pts(winner.points) : "-"}</b> from {order.length} rounds
          </p>
        </div>
        <Podium entries={standings.map((s) => ({ ...s, score: pts(s.points) }))} avatarIndex={indexOf} />
      </section>

      <section className="play-card">
        <div className="play-card-head">
          <h2>Final standings</h2>
          <span>Each round · total</span>
        </div>
        <ol className="play-list">
          {standings.map((s, i) => (
            <ResultRow
              key={s.id}
              place={i + 1}
              name={s.name}
              avatarIndex={indexOf(s.id)}
              isYou={s.id === myId}
              extra={<History standing={s} />}
              score={String(s.points)}
              ready={players.find((p) => p.id === s.id)?.ready ?? false}
            />
          ))}
        </ol>
      </section>
    </PlayView>
  );
}

// Points from each round, in the order they were played.
function History({ standing }: { standing: Standing }) {
  return (
    <span className="eb-history" aria-label={`Points each round: ${standing.roundPoints.join(", ")}`}>
      {standing.roundPoints.map((p, i) => (
        <span key={i} className={p ? undefined : "is-zero"}>
          {p}
        </span>
      ))}
    </span>
  );
}
