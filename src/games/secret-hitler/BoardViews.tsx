import { useEffect, useState, type CSSProperties } from "react";
import { currentPresident, isEligibleNominee, voteCounts, type Board } from "./board";
import { ICONS } from "./icons";
import { Screen, ViewerSelect } from "./Screen";
import type { Player, Policy } from "./types";

// The board mockup's screens. All of this runs on one device only; see
// board.ts.

type Common = {
  room: string | null;
  board: Board;
  players: Player[];
  setViewer: (id: string) => void;
};

const nameOf = (players: Player[], id: string | null) => players.find((p) => p.id === id)?.name;

function Track({ total, filled, className }: { total: number; filled: number; className: string }) {
  return (
    <div className={className}>
      {Array.from({ length: total }, (_, i) => (
        <span key={i} className={"sh-track-slot" + (i < filled ? " is-filled" : "")} />
      ))}
    </div>
  );
}

function GovRow({ president, chancellor, chancellorLabel }: { president?: string; chancellor?: string; chancellorLabel: string }) {
  return (
    <div className="sh-gov-row">
      <div className="sh-gov-slot">
        <span className="sh-gov-role">President</span>
        <span className="sh-gov-name">{president ?? "—"}</span>
      </div>
      <div className="sh-gov-arrow">→</div>
      <div className="sh-gov-slot">
        <span className="sh-gov-role">{chancellorLabel}</span>
        <span className="sh-gov-name">{chancellor ?? "—"}</span>
      </div>
    </div>
  );
}

export function BoardView({ room, board, players, setViewer, onNominate, onShowMyCard }: Common & { onNominate: () => void; onShowMyCard: () => void }) {
  const president = currentPresident(board, players);
  const viewingPresident = board.viewerId === president?.id;

  let action;
  if (board.winResult) {
    // The game's over: the win overlay has the details, so the board just
    // stops offering another round underneath it.
    action = <p className="lobby-waiting">Game over — see the announcement above.</p>;
  } else if (viewingPresident) {
    action = (
      <button className="lobby-action-btn" type="button" onClick={onNominate}>
        Nominate a Chancellor
      </button>
    );
  } else {
    action = <p className="lobby-waiting">Waiting for {president?.name ?? "the President"} to nominate a Chancellor…</p>;
  }

  return (
    <Screen room={room} rulesLink>
      <div className="sh-board">
        <div className="sh-track-block">
          <div className="sh-track-head">
            <span>Liberal policies</span>
            <span className="sh-track-goal">5 to win</span>
          </div>
          <Track className="sh-track sh-track-liberal" total={5} filled={board.liberalPolicies} />
        </div>
        <div className="sh-track-block">
          <div className="sh-track-head">
            <span>Fascist policies</span>
            <span className="sh-track-goal">6 to win</span>
          </div>
          <Track className="sh-track sh-track-fascist" total={6} filled={board.fascistPolicies} />
        </div>
        <div className="sh-track-block">
          <div className="sh-track-head">
            <span>Election tracker</span>
            <span className="sh-track-goal">3 fails = chaos</span>
          </div>
          <Track className="sh-tracker" total={3} filled={board.tracker} />
        </div>
      </div>

      <GovRow president={president?.name} chancellor={nameOf(players, board.chancellorId)} chancellorLabel="Chancellor" />

      <ViewerSelect id="board-viewer-select" label="Demo: viewing as" players={players} viewerId={board.viewerId} onChange={setViewer} />

      <div className="sh-card-actions">
        {action}
        <button className="lobby-action-btn" type="button" onClick={onShowMyCard}>
          My card
        </button>
        <p className="sh-my-card-hint">Always shows your own real role — not whichever player the "Demo: viewing as" picker above is set to.</p>
      </div>
    </Screen>
  );
}

export function NominateView({ room, board, players, onConfirm }: Omit<Common, "setViewer"> & { onConfirm: (nomineeId: string) => void }) {
  const [picked, setPicked] = useState<string | null>(null);
  const president = currentPresident(board, players);

  return (
    <Screen room={room} backLabel="Back to board">
      <div className="sh-table-message">
        <p>
          <span>{president?.name ?? "—"}</span> is President this round — pick a Chancellor nominee.
        </p>
      </div>
      <ul className="sh-nominee-list">
        {players
          .filter((p) => p.id !== president?.id)
          .map((p) => {
            const eligible = isEligibleNominee(board, players, p.id);
            return (
              <li key={p.id}>
                <button
                  type="button"
                  className={"sh-nominee-row" + (eligible ? "" : " is-ineligible") + (picked === p.id ? " is-selected" : "")}
                  disabled={!eligible}
                  onClick={() => setPicked(p.id)}
                >
                  <span className="sh-nominee-name">{p.name}</span>
                  {!eligible && <span className="sh-nominee-note">term-limited</span>}
                </button>
              </li>
            );
          })}
      </ul>
      <div className="sh-card-actions">
        <button className="lobby-action-btn" type="button" disabled={!picked} onClick={() => picked && onConfirm(picked)}>
          Nominate
        </button>
      </div>
    </Screen>
  );
}

export function VoteView({ room, board, players, setViewer, onVote }: Common & { onVote: (choice: "ja" | "nein") => void }) {
  const myVote = board.viewerId ? board.votes[board.viewerId] : undefined;
  return (
    <Screen room={room}>
      <GovRow
        president={currentPresident(board, players)?.name}
        chancellor={nameOf(players, board.chancellorId)}
        chancellorLabel="Chancellor nominee"
      />
      <ViewerSelect id="vote-viewer-select" label="Demo: voting as" players={players} viewerId={board.viewerId} onChange={setViewer} />
      <div className="sh-vote-buttons">
        <button className={"sh-vote-btn is-ja" + (myVote === "ja" ? " is-picked" : "")} type="button" disabled={Boolean(myVote)} onClick={() => onVote("ja")}>
          Ja!
        </button>
        <button
          className={"sh-vote-btn is-nein" + (myVote === "nein" ? " is-picked" : "")}
          type="button"
          disabled={Boolean(myVote)}
          onClick={() => onVote("nein")}
        >
          Nein!
        </button>
      </div>
    </Screen>
  );
}

/** Who has voted (not how), while ballots are still out. */
export function VoteStatusView({ room, board, players, onContinue }: Omit<Common, "setViewer"> & { onContinue: () => void }) {
  return (
    <Screen room={room}>
      <ul className="sh-vote-tally-list">
        {players.map((p) => {
          const voted = Boolean(board.votes[p.id]);
          return (
            <li key={p.id} className="sh-vote-tally-row">
              <span className="sh-vote-tally-name">{p.name}</span>
              <span className={"sh-vote-tally-badge " + (voted ? "is-voted" : "is-pending")}>{voted ? "Voted" : "Waiting"}</span>
            </li>
          );
        })}
      </ul>
      <div className="sh-card-actions">
        <button className="lobby-action-btn" type="button" onClick={onContinue}>
          Continue
        </button>
      </div>
    </Screen>
  );
}

export function VoteRevealView({
  room,
  board,
  players,
  checking,
  onContinue,
}: Omit<Common, "setViewer"> & { checking: boolean; onContinue: () => void }) {
  const { ja, nein, passed } = voteCounts(board);
  return (
    <Screen room={room}>
      <div className={"sh-outcome-banner " + (passed ? "is-pass" : "is-fail")}>
        {passed ? "Government approved!" : "Government rejected."}
        <p>
          {passed
            ? `${ja} Ja · ${nein} Nein — draw and resolve the legislative session at the table.`
            : `${ja} Ja · ${nein} Nein — the election tracker moves up${
                board.tracker >= 2 ? " (one more fail and the top policy auto-enacts)" : ""
              }.`}
        </p>
      </div>
      <ul className="sh-vote-tally-list">
        {players.map((p) => {
          const vote = board.votes[p.id];
          return (
            <li key={p.id} className="sh-vote-tally-row">
              <span className="sh-vote-tally-name">{p.name}</span>
              <span className={"sh-vote-tally-badge is-" + vote}>{vote === "ja" ? "Ja" : "Nein"}</span>
            </li>
          );
        })}
      </ul>
      <div className="sh-card-actions">
        <button className="lobby-action-btn" type="button" disabled={checking} onClick={onContinue}>
          {checking ? "Checking…" : "Back to the board"}
        </button>
      </div>
    </Screen>
  );
}

function PolicyCard({ type, selected, onClick }: { type: Policy; selected: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      className={"sh-policy-card is-" + type + (selected ? " is-selected" : "")}
      onClick={onClick}
      dangerouslySetInnerHTML={{ __html: `${ICONS[type]}<span>${type === "liberal" ? "Liberal" : "Fascist"}</span>` }}
    />
  );
}

export function PresidentCardsView({
  room,
  board,
  players,
  setViewer,
  toggle,
  onConfirm,
}: Common & { toggle: (idx: number) => void; onConfirm: () => void }) {
  const president = currentPresident(board, players);
  const viewingPresident = board.viewerId === president?.id;
  const selected = board.presidentSelectedIndices;

  return (
    <Screen room={room}>
      <div className="sh-table-message">
        <p>
          <span>{president?.name ?? "—"}</span> drew 3 policies — pick 2 to pass to the Chancellor.
        </p>
      </div>
      <ViewerSelect id="president-cards-viewer-select" label="Demo: viewing as" players={players} viewerId={board.viewerId} onChange={setViewer} />
      {viewingPresident ? (
        <div className="sh-policy-row">
          {board.presidentCards?.map((type, idx) => (
            <PolicyCard key={idx} type={type} selected={selected.includes(idx)} onClick={() => toggle(idx)} />
          ))}
        </div>
      ) : (
        <p className="lobby-waiting">Waiting for {president?.name ?? "the President"} to choose 2 policies to pass on…</p>
      )}
      <div className="sh-card-actions">
        {viewingPresident && (
          <button className="lobby-action-btn" type="button" disabled={selected.length !== 2} onClick={onConfirm}>
            Pass two to Chancellor
          </button>
        )}
      </div>
    </Screen>
  );
}

export function ChancellorCardsView({
  room,
  board,
  players,
  setViewer,
  setPick,
  onConfirm,
}: Common & { setPick: (idx: number) => void; onConfirm: () => void }) {
  const chancellor = players.find((p) => p.id === board.chancellorId);
  const viewingChancellor = board.viewerId === chancellor?.id;

  return (
    <Screen room={room}>
      <div className="sh-table-message">
        <p>
          <span>{chancellor?.name ?? "—"}</span> got 2 policies from the President — pick one to enact.
        </p>
      </div>
      <ViewerSelect id="chancellor-cards-viewer-select" label="Demo: viewing as" players={players} viewerId={board.viewerId} onChange={setViewer} />
      {viewingChancellor ? (
        <div className="sh-policy-row">
          {board.chancellorCards?.map((type, idx) => (
            <PolicyCard key={idx} type={type} selected={idx === board.chancellorPickIdx} onClick={() => setPick(idx)} />
          ))}
        </div>
      ) : (
        <p className="lobby-waiting">Waiting for {chancellor?.name ?? "the Chancellor"} to choose a policy to enact…</p>
      )}
      <div className="sh-card-actions">
        {viewingChancellor && (
          <button className="lobby-action-btn" type="button" disabled={board.chancellorPickIdx === null} onClick={onConfirm}>
            Enact this policy
          </button>
        )}
      </div>
    </Screen>
  );
}

const POLICY_REVEAL_DELAY_MS = 1000;

/**
 * The enacted policy flips over by itself after a short countdown; an
 * impatient tap skips straight to it.
 */
export function PolicyRevealView({ room, board, onContinue }: { room: string | null; board: Board; onContinue: () => void }) {
  const [revealed, setRevealed] = useState(false);
  const [pct, setPct] = useState(100);
  const type = board.enactedPolicy ?? "liberal";

  useEffect(() => {
    if (revealed) return;
    const start = Date.now();
    let frame = 0;
    const tick = () => {
      const elapsed = Date.now() - start;
      setPct(Math.max(0, 100 - (elapsed / POLICY_REVEAL_DELAY_MS) * 100));
      if (elapsed < POLICY_REVEAL_DELAY_MS) frame = requestAnimationFrame(tick);
    };
    tick();
    const timer = setTimeout(() => setRevealed(true), POLICY_REVEAL_DELAY_MS);
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(timer);
    };
  }, [revealed]);

  const countdownStyle: CSSProperties & Record<"--pct", string> = { "--pct": String(revealed ? 0 : pct) };

  return (
    <Screen room={room}>
      {board.isChaos && (
        <p className="sh-table-message">
          <span>Government failed 3 times in a row — the top policy enacts automatically and the tracker resets.</span>
        </p>
      )}
      <div className={"sh-card sh-policy-flip-card" + (revealed ? " is-revealed" : "")} onClick={() => setRevealed(true)}>
        <div className="sh-card-face sh-card-front">
          <div className="sh-policy-countdown" style={countdownStyle}>
            <div className="sh-policy-countdown-inner" />
          </div>
        </div>
        <div className={"sh-card-face sh-card-back is-" + type}>
          <div id="policy-reveal-icon" dangerouslySetInnerHTML={{ __html: ICONS[type] }} />
        </div>
      </div>
      <div className="sh-card-actions">
        <button className="lobby-action-btn" type="button" disabled={!revealed} onClick={onContinue}>
          Back to the board
        </button>
      </div>
    </Screen>
  );
}
