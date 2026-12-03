import { goHome } from "../../shared/Lobby";
import { PlayTopbar, PlayView } from "../../shared/Play";
import { Podium, ResultRow } from "../../shared/Results";
import type { Final, Player } from "./types";

type Props = {
  room: string | null;
  final: Final;
  players: Player[];
  myId: string | null;
  send: (message: object) => void;
};

export function FinalView({ room, final, players, myId, send }: Props) {
  const { maxRounds, standings } = final;
  const winner = standings[0];
  const me = players.find((p) => p.id === myId);
  const indexOf = (id: string) => players.findIndex((p) => p.id === id);

  return (
    <PlayView
      cta={
        <>
          <button className="play-btn is-secondary" type="button" onClick={goHome}>
            Leave
          </button>
          <button className="play-btn" type="button" disabled={me?.ready} onClick={() => send({ type: "ready" })}>
            {me?.ready ? "Waiting…" : "Play again"}
          </button>
        </>
      }
    >
      <PlayTopbar title="Guess the Size" subtitle={`Game over · ${maxRounds} round${maxRounds === 1 ? "" : "s"}`} room={room} />

      <section className="play-card play-podium-card">
        <div className="play-winner">
          <span className="play-label">Winner</span>
          <h2>{winner?.name ?? "-"}</h2>
          <p>
            <b>{winner ? winner.avgScore.toFixed(1) : "-"}</b> average score
          </p>
        </div>
        <Podium entries={standings.map((s) => ({ ...s, score: `${s.avgScore.toFixed(1)} avg` }))} avatarIndex={indexOf} />
      </section>

      <section className="play-card">
        <div className="play-card-head">
          <h2>Final standings</h2>
          <span>Avg score</span>
        </div>
        <ol className="play-list">
          {standings.map((s, i) => (
            <ResultRow
              key={s.id}
              place={i + 1}
              name={s.name}
              avatarIndex={indexOf(s.id)}
              isYou={s.id === myId}
              score={s.avgScore.toFixed(1)}
              ready={players.find((p) => p.id === s.id)?.ready ?? false}
            />
          ))}
        </ol>
      </section>
    </PlayView>
  );
}
