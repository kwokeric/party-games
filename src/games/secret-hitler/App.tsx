import { useRef, useState } from "react";
import { useGameConnection } from "../../shared/useGameConnection";
import {
  checkWinCondition,
  currentPresident,
  drawPolicies,
  newBoard,
  nextRound,
  startSession,
  voteCounts,
  type Board,
  type WinResult,
} from "./board";
import {
  BoardView,
  ChancellorCardsView,
  NominateView,
  PolicyRevealView,
  PresidentCardsView,
  VoteRevealView,
  VoteStatusView,
  VoteView,
} from "./BoardViews";
import { LobbyView } from "./LobbyView";
import { MyCardOverlay, WinOverlay } from "./Overlays";
import { RoleView, TableView } from "./RoleViews";
import type { Player, RoleDeal, ServerMessage, View } from "./types";

export function App() {
  const [myId, setMyId] = useState<string | null>(null);
  const [players, setPlayers] = useState<Player[]>([]);
  // Which screen is up. Server messages move everyone between the lobby,
  // role reveal and table; the board screens after that are local.
  const [view, setView] = useState<View>("lobby");
  const [myRole, setMyRole] = useState<RoleDeal | null>(null);
  // Bumped on every new deal, so the role screen starts face-down.
  const [dealNumber, setDealNumber] = useState(0);
  const [board, setBoard] = useState<Board | null>(null);
  const [winMinimized, setWinMinimized] = useState(false);
  const [myCardOpen, setMyCardOpen] = useState(false);
  // The role currently on screen. A reconnect replays it; a replay of the
  // one already showing is skipped so the card stays as it is.
  const shownRole = useRef<string | null>(null);
  // Nothing on this device knows who's secretly Hitler (that only goes to
  // that player's own socket), so once 3+ Fascist policies are in, the
  // server is asked directly. Keyed by Chancellor so a stale answer from a
  // superseded check can't land on the wrong round.
  const pendingHitlerCheck = useRef<string | null>(null);
  const [checking, setChecking] = useState(false);

  const connection = useGameConnection<ServerMessage>("secret-hitler", (message) => {
    switch (message.type) {
      case "you":
        setMyId(message.id);
        break;
      case "players":
        setPlayers(message.players);
        if (message.phase === "lobby") {
          shownRole.current = null;
          setMyRole(null);
          setView("lobby");
        }
        break;
      case "role": {
        const { type: _, ...deal } = message;
        const key = JSON.stringify(deal);
        if (key === shownRole.current) break;
        shownRole.current = key;
        setMyRole(deal);
        setDealNumber((n) => n + 1);
        setBoard(null);
        setView("role");
        break;
      }
      case "table":
        setView("table");
        break;
      case "hitler-check-result":
        if (message.chancellorId !== pendingHitlerCheck.current || !board) break;
        pendingHitlerCheck.current = null;
        setChecking(false);
        if (message.isHitler) {
          setView("board");
          win(board, { winner: "fascist", reason: "Hitler was elected Chancellor." });
        } else {
          setBoard(startSession(board));
          setView("president-cards");
        }
        break;
      case "lobby":
        setMyRole(null);
        setBoard(null);
        setMyCardOpen(false);
        setView("lobby");
        break;
    }
  });

  const { room, send } = connection;
  const amHost = players.find((p) => p.id === myId)?.isHost ?? false;

  function win(from: Board, result: WinResult) {
    setBoard({ ...from, winResult: result });
    setWinMinimized(false);
  }

  let screen;
  if (view === "lobby") {
    screen = <LobbyView room={room} players={players} myId={myId} send={send} />;
  } else if (view === "role") {
    screen = <RoleView key={dealNumber} room={room} deal={myRole} players={players} myId={myId} send={send} />;
  } else if (view === "table" || !board) {
    screen = (
      <TableView
        room={room}
        amHost={amHost}
        players={players}
        send={send}
        onSeeBoard={() => {
          if (!board) setBoard(newBoard(players));
          setView("board");
        }}
      />
    );
  } else {
    screen = boardScreen(board);
  }

  function boardScreen(b: Board) {
    const common = { room, board: b, players, setViewer: (viewerId: string) => setBoard((prev) => prev && { ...prev, viewerId }) };
    switch (view) {
      case "board":
        return <BoardView {...common} onNominate={() => setView("nominate")} onShowMyCard={() => setMyCardOpen(true)} />;

      case "nominate":
        return (
          <NominateView
            {...common}
            onConfirm={(chancellorId) => {
              setBoard({ ...b, chancellorId, votes: {} });
              setView("vote");
            }}
          />
        );

      case "vote":
        return (
          <VoteView
            {...common}
            onVote={(choice) => {
              if (!b.viewerId) return;
              const votes = { ...b.votes, [b.viewerId]: choice };
              if (Object.keys(votes).length === players.length) {
                setBoard({ ...b, votes });
                setView("vote-reveal");
                return;
              }
              // Jump to the next player who hasn't voted, so a "pass the
              // device around the table" flow keeps moving without extra taps.
              const next = players.find((p) => !votes[p.id]);
              setBoard({ ...b, votes, viewerId: next?.id ?? b.viewerId });
              setView("vote-status");
            }}
          />
        );

      case "vote-status":
        return <VoteStatusView {...common} onContinue={() => setView("vote")} />;

      case "vote-reveal":
        return (
          <VoteRevealView
            {...common}
            checking={checking}
            onContinue={() => {
              if (voteCounts(b).passed) {
                // Approved. The presidency rotates once the enacted policy
                // lands on the board, not here.
                const approved = { ...b, lastPresidentId: currentPresident(b, players)?.id ?? null, lastChancellorId: b.chancellorId, tracker: 0 };
                setBoard(approved);
                if (approved.fascistPolicies >= 3 && approved.chancellorId) {
                  pendingHitlerCheck.current = approved.chancellorId;
                  setChecking(true);
                  send({ type: "check-hitler", chancellorId: approved.chancellorId });
                  return;
                }
                setBoard(startSession(approved));
                setView("president-cards");
                return;
              }
              // Rejected: the tracker moves up. At 3, the top policy
              // auto-enacts (chaos) and the game moves on to the next round.
              const rejected = { ...b, tracker: b.tracker + 1, chancellorId: null, votes: {} };
              if (rejected.tracker >= 3) {
                setBoard(nextRound({ ...rejected, tracker: 0, isChaos: true, enactedPolicy: drawPolicies(1)[0] }, players));
                setView("policy-reveal");
              } else {
                setBoard(nextRound(rejected, players));
                setView("board");
              }
            }}
          />
        );

      case "president-cards":
        return (
          <PresidentCardsView
            {...common}
            toggle={(idx) =>
              // From the latest board, so two quick taps both count.
              setBoard((prev) => {
                if (!prev) return prev;
                const selected = prev.presidentSelectedIndices;
                if (selected.includes(idx)) return { ...prev, presidentSelectedIndices: selected.filter((i) => i !== idx) };
                if (selected.length < 2) return { ...prev, presidentSelectedIndices: [...selected, idx] };
                return prev;
              })
            }
            onConfirm={() => {
              if (b.presidentSelectedIndices.length !== 2 || !b.presidentCards) return;
              const cards = b.presidentCards;
              setBoard({ ...b, chancellorCards: b.presidentSelectedIndices.map((i) => cards[i]) });
              setView("chancellor-cards");
            }}
          />
        );

      case "chancellor-cards":
        return (
          <ChancellorCardsView
            {...common}
            setPick={(chancellorPickIdx) => setBoard((prev) => prev && { ...prev, chancellorPickIdx })}
            onConfirm={() => {
              if (b.chancellorPickIdx === null || !b.chancellorCards) return;
              setBoard(nextRound({ ...b, enactedPolicy: b.chancellorCards[b.chancellorPickIdx], isChaos: false }, players));
              setView("policy-reveal");
            }}
          />
        );

      case "policy-reveal":
        return (
          <PolicyRevealView
            key={b.round}
            room={room}
            board={b}
            onContinue={() => {
              const enacted =
                b.enactedPolicy === "liberal"
                  ? { ...b, liberalPolicies: Math.min(5, b.liberalPolicies + 1) }
                  : { ...b, fascistPolicies: Math.min(6, b.fascistPolicies + 1) };
              // The presidency already rotated; clear the old Chancellor so
              // the board doesn't show them as if renominated.
              const next = { ...enacted, chancellorId: null };
              setView("board");
              const result = checkWinCondition(next);
              if (result) win(next, result);
              else setBoard(next);
            }}
          />
        );
    }
  }

  return (
    <>
      {screen}
      {board?.winResult && <WinOverlay result={board.winResult} minimized={winMinimized} setMinimized={setWinMinimized} amHost={amHost} players={players} send={send} />}
      {myCardOpen && <MyCardOverlay deal={myRole} onClose={() => setMyCardOpen(false)} />}
    </>
  );
}
