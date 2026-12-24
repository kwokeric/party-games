import { useRef, useState } from "react";
import { useGameConnection } from "../../shared/useGameConnection";
import { useHostSettings } from "../../shared/useHostSettings";
import { MAX_PLAYERS, MIN_PLAYERS } from "./rules";
import { LobbyView } from "./LobbyView";
import { RevealView } from "./RevealView";
import { VotingView } from "./VotingView";
import { VerdictView } from "./VerdictView";
import { ResultsView } from "./ResultsView";
import { makeTable } from "./table";
import type { Deal, Results, RoomState, ServerMessage, Settings } from "./types";

const INITIAL: RoomState = {
  phase: "lobby",
  minPlayers: MIN_PLAYERS,
  maxPlayers: MAX_PLAYERS,
  settings: { imposterCount: 1, imposterHint: true, showCategory: true, categories: [] },
  categories: [],
  roster: [],
  imposterCount: 1,
  history: [],
  starterId: null,
  runnerId: null,
  myVote: null,
  players: [],
};

export function App() {
  const [myId, setMyId] = useState<string | null>(null);
  const [state, setState] = useState<RoomState>(INITIAL);
  const hostSettings = useHostSettings(INITIAL.settings);
  // This round's private deal, straight from the server. Only ever about
  // this player.
  const [deal, setDeal] = useState<Deal | null>(null);
  const [results, setResults] = useState<Results | null>(null);
  // Bumped on every new deal. The round's screens are keyed on it, so their
  // local state (card flipped, vote picked...) starts fresh each round.
  const [dealNumber, setDealNumber] = useState(0);
  // The deal currently on screen. Every reconnect replays the deal; a
  // replay of the one already showing is skipped so a flipped card or a
  // picked vote isn't wiped.
  const shownDeal = useRef<string | null>(null);

  const connection = useGameConnection<ServerMessage>("imposter", (message) => {
    switch (message.type) {
      case "you":
        setMyId(message.id);
        break;
      case "players": {
        const { type: _, ...room } = message;
        setState(room);
        hostSettings.fromServer(room.settings);
        if (room.phase === "lobby") {
          shownDeal.current = null;
          setDeal(null);
          setResults(null);
        }
        break;
      }
      case "word": {
        const { type: _, ...next } = message;
        const key = JSON.stringify(next);
        if (key === shownDeal.current) break;
        shownDeal.current = key;
        setDeal(next);
        setResults(null);
        setDealNumber((n) => n + 1);
        break;
      }
      case "results": {
        const { type: _, ...next } = message;
        setResults(next);
        break;
      }
    }
  });

  const send = connection.send;
  // The room as the server sent it, with the host's pending settings.
  const shown: RoomState = { ...state, settings: hostSettings.settings };
  const table = makeTable(shown, myId);

  // The host's settings change on screen right away rather than waiting
  // for the server to echo them back.
  function changeSettings(patch: Partial<Settings>) {
    hostSettings.change({ ...hostSettings.settings, ...patch });
    send({ type: "settings", settings: patch });
  }

  // Someone who joined mid-round sits in the lobby until the next deal.
  // (After a reconnect the round's screen can show for a moment before the
  // deal is replayed, so those screens cope with `deal` being null.)
  const inRound = myId !== null && state.roster.includes(myId);
  let view: RoomState["phase"] = state.phase;
  if (state.phase === "lobby" || !inRound) view = "lobby";
  else if (state.phase === "results" && !results) view = "verdict";

  const room = connection.room;
  switch (view) {
    case "lobby":
      return <LobbyView room={room} state={shown} table={table} send={send} changeSettings={changeSettings} />;
    case "reveal":
      return <RevealView key={dealNumber} room={room} state={shown} deal={deal} table={table} send={send} />;
    case "voting":
      // Each vote of a round starts with nobody picked.
      return <VotingView key={`${dealNumber}-${state.history.length}`} room={room} state={shown} deal={deal} table={table} send={send} />;
    case "verdict":
      return <VerdictView key={`${dealNumber}-${state.history.length}`} room={room} state={shown} table={table} send={send} />;
    case "results":
      return <ResultsView key={dealNumber} room={room} state={shown} results={results!} table={table} send={send} />;
  }
}
