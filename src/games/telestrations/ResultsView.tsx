import { useState } from "react";
import { Avatar } from "../../shared/Avatar";
import { ChangeGame } from "../../shared/ChangeGame";
import { CtaNote, PlayTopbar, PlayView } from "../../shared/Play";
import { NextGameCard, timeChip } from "../../shared/TournamentSettings";
import { StrokesCanvas } from "./StrokesCanvas";
import type { ChainEntry, Player, Settings } from "./types";

type Props = {
  room: string | null;
  chains: ChainEntry[][];
  players: Player[];
  myId: string | null;
  /** What the next game would use, shown to the host with a way to change it. */
  settings: Settings;
  send: (message: object) => void;
};

const verb = (idx: number) => (idx === 0 ? "started with" : idx % 2 === 1 ? "drew" : "guessed");

// Every chain arrives at once, so each player pages through them at their
// own pace. This screen also asks "play again?": everyone else presses Play
// again once, and the host's button unlocks when they all have.
export function ResultsView({ room, chains, players, myId, settings, send }: Props) {
  const [chainIndex, setChainIndex] = useState(0);
  const index = Math.min(chainIndex, Math.max(0, chains.length - 1));
  const entries = chains[index] ?? [];
  const owner = entries[0]?.authorName;

  const me = players.find((p) => p.id === myId);
  const amHost = me?.isHost ?? false;
  const others = players.filter((p) => !p.isHost);
  const readyCount = others.filter((p) => p.ready).length;
  const everyoneElseReady = others.every((p) => p.ready);
  const hostName = players.find((p) => p.isHost)?.name ?? "the host";
  const indexOf = (id: string) => players.findIndex((p) => p.id === id);

  // Paging starts the new chain from its first step.
  function showChain(i: number) {
    setChainIndex(i);
    window.scrollTo({ top: 0 });
  }

  let note: { strong: string; text: string };
  if (amHost) note = { strong: `${readyCount} of ${others.length} ready`, text: everyoneElseReady ? "Everyone's in" : "for another game" };
  else if (me?.ready) note = { strong: "Ready", text: `Waiting for ${hostName} to start…` };
  else note = { strong: `${readyCount} of ${others.length} ready`, text: "for another game" };

  const noteLine = others.length > 0 && <CtaNote {...note} />;

  return (
    <PlayView
      cta={
        amHost ? (
          <div className="play-cta-stack">
            {noteLine}
            <div className="play-cta-row">
              <ChangeGame gameId="telestrations" players={players} className="play-btn play-change-btn" />
              <button className="play-btn" type="button" disabled={!everyoneElseReady} onClick={() => send({ type: "reset" })}>
                Play again
              </button>
            </div>
          </div>
        ) : (
          <>
            {noteLine}
            <button className="play-btn" type="button" disabled={me?.ready} onClick={() => send({ type: "ready" })}>
              {me?.ready ? "Waiting…" : "Play again"}
            </button>
          </>
        )
      }
    >
      <PlayTopbar title="Telestrations" subtitle="Every chain" room={room} />

      <div className="tele-pager">
        <button className="tele-pager-btn" type="button" aria-label="Previous chain" disabled={index <= 0} onClick={() => showChain(index - 1)}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <polyline points="15 18 9 12 15 6" />
          </svg>
        </button>
        <span className="tele-pager-label">
          {owner ? `${owner}'s chain · ` : ""}
          {index + 1} of {chains.length}
        </span>
        <button
          className="tele-pager-btn"
          type="button"
          aria-label="Next chain"
          disabled={index >= chains.length - 1}
          onClick={() => showChain(index + 1)}
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <polyline points="9 18 15 12 9 6" />
          </svg>
        </button>
      </div>

      <ol className="tele-chain">
        {entries.map((entry, idx) => (
          <li key={`${index}-${idx}`} className={"play-card tele-entry" + (idx === 0 ? " is-prompt" : "")}>
            <div className="tele-who">
              <Avatar name={entry.authorName} index={indexOf(entry.authorId)} />
              <span>
                <b>{entry.authorName}</b> {verb(idx)}
              </span>
            </div>
            {entry.type === "drawing" ? <StrokesCanvas strokes={entry.strokes} /> : <p className="tele-entry-text">{entry.text}</p>}
          </li>
        ))}
      </ol>

      {amHost && (
        <NextGameCard
          chips={[timeChip(settings.roundDurationMs, "round"), settings.difficulty === "easy" ? "Easy (one word)" : "Hard (two words)"]}
          onChange={() => send({ type: "back-to-lobby" })}
        />
      )}
    </PlayView>
  );
}
