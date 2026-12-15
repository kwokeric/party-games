import { goHome } from "../../shared/Lobby";
import { PlayView } from "../../shared/Play";
import { Podium } from "../../shared/Results";
import { NextGameCard, timeChip } from "../../shared/TournamentSettings";
import type { Table } from "./App";
import { PlayerAvatar, Topbar } from "./parts";
import { Row, useReady } from "./RevealView";
import type { Settings, Standing } from "./types";

const pointsText = (n: number) => `${n} pt${n === 1 ? "" : "s"}`;

function ordinal(n: number) {
  const suffix = n % 100 >= 11 && n % 100 <= 13 ? "th" : (["th", "st", "nd", "rd"][n % 10] ?? "th");
  return `${n}${suffix}`;
}

export function FinalView({ table, standings, settings }: { table: Table; standings: Standing[]; settings: Settings }) {
  const ready = useReady(table);
  const amHost = table.players.find((p) => p.id === table.myId)?.isHost ?? false;
  const winners = standings.filter((s) => s.score === standings[0]?.score);
  const mine = standings.find((s) => s.id === table.myId);
  // Ties share a place: 1 + however many scored strictly more.
  const place = mine ? standings.filter((s) => s.score > mine.score).length + 1 : 0;

  const buttons = (
    <>
      <button className="play-btn is-secondary" type="button" onClick={goHome}>
        Leave
      </button>
      <button className="play-btn" type="button" disabled={ready.isReady} onClick={ready.press}>
        {ready.meReady ? ready.readyText : ready.isReady ? "Waiting…" : "Play again"}
      </button>
    </>
  );

  return (
    <PlayView
      className={"hc-view" + (amHost ? " has-tall-cta" : "")}
      cta={
        amHost ? (
          <div className="play-cta-stack">
            <NextGameCard chips={[timeChip(settings.guessDurationMs, "guess")]} onChange={() => table.send({ type: "back-to-lobby" })} />
            <div className="play-cta-row">{buttons}</div>
          </div>
        ) : (
          buttons
        )
      }
    >
      <Topbar table={table} subtitle={`Game over · ${standings.length} round${standings.length === 1 ? "" : "s"}`} />
      <div className="hc-body">
        <h2 className="hc-final-title">{winners.length > 1 ? "It's a tie!" : `${standings[0]?.name ?? "Nobody"} wins!`}</h2>
        <Podium
          className="hc-podium"
          entries={standings.map((s) => ({ ...s, score: pointsText(s.score) }))}
          avatarIndex={table.indexOf}
          colorOf={table.colorOf}
        />
        {/* Your own placing up top, then everyone the podium doesn't show. */}
        <div className="hc-final-me">
          {mine && (
            <>
              <PlayerAvatar table={table} id={mine.id} name={mine.name} />
              <div>
                <b>You placed {ordinal(place)}</b>
                <span>{pointsText(mine.score)}</span>
              </div>
            </>
          )}
        </div>
        <ol className="hc-rows">
          {standings.slice(3).map((s, i) => (
            <Row key={s.id} table={table} id={s.id} name={s.name} rank={i + 4} pts={pointsText(s.score)} />
          ))}
        </ol>
      </div>
    </PlayView>
  );
}
