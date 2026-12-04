import { useState } from "react";
import { CtaNote, PlayView } from "../../shared/Play";
import type { Table } from "./App";
import { Board, cellLabel, initialOf, type Marker } from "./Board";
import { PlayerAvatar, Topbar } from "./parts";
import { cellColor } from "./rules";
import type { Result, Reveal } from "./types";

function distanceText(r: Result) {
  if (r.isClueGiver) return "Clue-giver";
  if (r.distance === null) return "No guess";
  if (r.distance === 0) return "Bullseye!";
  return r.distance === 1 ? "1 away" : `${r.distance} away`;
}

/** One player's line in the reveal or final standings (styled by play.css). */
export function Row({
  table,
  id,
  name,
  rank,
  extra,
  pts,
  scored = false,
  giver = false,
}: {
  table: Table;
  id: string;
  name: string;
  rank?: number;
  extra?: string;
  pts: string;
  scored?: boolean;
  giver?: boolean;
}) {
  const isYou = id === table.myId;
  return (
    <li className={"hc-row" + (isYou ? " is-you" : "") + (giver ? " is-giver" : "")}>
      {rank !== undefined && <span className="hc-row-rank">{rank}</span>}
      <PlayerAvatar table={table} id={id} name={name} />
      <span className="hc-row-name">
        {name}
        {isYou && <span className="you-tag"> (you)</span>}
      </span>
      {extra && <span className="hc-row-dist">{extra}</span>}
      <span className={"hc-row-pts" + (scored ? " is-scored" : "")}>{pts}</span>
    </li>
  );
}

/** The bottom bar's ready button; one press, then it waits for everyone. */
export function useReady(table: Table) {
  const [sent, setSent] = useState(false);
  const me = table.players.find((p) => p.id === table.myId);
  const live = table.players.filter((p) => p.connected !== false);
  const readyCount = live.filter((p) => p.ready).length;
  const isReady = sent || (me?.ready ?? false);
  return {
    isReady,
    meReady: me?.ready ?? false,
    readyText: `${readyCount} of ${live.length} ready`,
    press: () => {
      setSent(true);
      table.send({ type: "ready" });
    },
  };
}

export function RevealView({ table, reveal }: { table: Table; reveal: Reveal }) {
  const ready = useReady(table);
  const mine = reveal.results.find((r) => r.id === table.myId);
  const { target } = reveal;

  let kicker: string;
  if (mine?.isClueGiver) kicker = "Your color";
  else if (mine) kicker = mine.distance === null ? "No guess" : mine.distance === 0 ? "Bullseye" : `${mine.distance} cell${mine.distance === 1 ? "" : "s"} away`;
  else kicker = `${reveal.clueGiverName}'s color`;
  const clueText = reveal.clue2 ? `${reveal.clue1} → ${reveal.clue2}` : reveal.clue1;

  const markers: Marker[] = [];
  if (target) markers.push({ ...target, type: "flag" });
  for (const pin of reveal.round1Pins) {
    markers.push({ col: pin.col, row: pin.row, type: "ghost", label: initialOf(pin.name), color: table.colorOf(pin.id) });
  }
  for (const r of reveal.results) {
    if (r.col === null || r.row === null) continue;
    markers.push({ col: r.col, row: r.row, type: "player", label: initialOf(r.name), color: table.colorOf(r.id) });
  }
  const sorted = [...reveal.results].sort((a, b) => b.points - a.points);

  return (
    <PlayView
      className="hc-view"
      cta={
        <>
          <CtaNote strong={ready.readyText} text={reveal.round < reveal.totalRounds ? `Next: round ${reveal.round + 1}` : "Final results next"} />
          <button className="play-btn" type="button" disabled={ready.isReady} onClick={ready.press}>
            {ready.isReady ? "Waiting…" : "Ready"}
          </button>
        </>
      }
    >
      <Topbar table={table} subtitle={`Round ${reveal.round} of ${reveal.totalRounds} · Results`} />
      <div className="hc-body">
        <div className="hc-reveal-head">
          <span className="hc-reveal-swatch" style={{ background: target ? cellColor(target) : "" }} />
          <div>
            <span className="play-label">{kicker}</span>
            <h2>{mine ? `+${mine.points} for you` : target ? cellLabel(target) : ""}</h2>
            <p>
              {mine?.isClueGiver ? "Your" : `${reveal.clueGiverName}'s`} clues: {clueText.toUpperCase()}
            </p>
          </div>
        </div>
        <Board markers={markers} homeKey="reveal" focus={target ? { cell: target, factor: 2.2 } : null} short />
        <ol className="hc-rows">
          {sorted.map((r) => (
            <Row
              key={r.id}
              table={table}
              id={r.id}
              name={r.name}
              extra={distanceText(r)}
              pts={`+${r.points}`}
              scored={r.points > 0}
              giver={r.isClueGiver}
            />
          ))}
        </ol>
      </div>
    </PlayView>
  );
}
