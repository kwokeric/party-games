import { ChangeGame } from "../../shared/ChangeGame";
import { PlayTopbar, PlayView } from "../../shared/Play";
import { Podium, ResultRow } from "../../shared/Results";
import { NextGameCard, tournamentChips } from "../../shared/TournamentSettings";
import { DIFFICULTY_TITLES } from "./rules";
import type { Final, Player, Settings } from "./types";

type Props = {
  room: string | null;
  final: Final;
  players: Player[];
  myId: string | null;
  /** What a rematch would use, shown to the host with a way to change it. */
  settings: Settings;
  send: (message: object) => void;
};

export function FinalView({ room, final, players, myId, settings, send }: Props) {
  const { maxRounds, standings } = final;
  const winner = standings[0];
  const me = players.find((p) => p.id === myId);
  const indexOf = (id: string) => players.findIndex((p) => p.id === id);

  const playAgain = (
    <button className="play-btn" type="button" disabled={me?.ready} onClick={() => send({ type: "ready" })}>
      {me?.ready ? "Waiting…" : "Play again"}
    </button>
  );

  // The host can also move everyone to another game, or take them back to
  // the lobby to change this one's settings.
  return (
    <PlayView
      cta={
        <>
          {me?.isHost && <ChangeGame gameId="guess-the-size" players={players} className="play-btn play-change-btn" />}
          {playAgain}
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

      {me?.isHost && <NextGameCard chips={[DIFFICULTY_TITLES[settings.difficulty], ...tournamentChips(settings)]} onChange={() => send({ type: "back-to-lobby" })} />}
    </PlayView>
  );
}
