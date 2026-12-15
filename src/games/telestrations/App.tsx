import { useRef, useState } from "react";
import { useGameConnection } from "../../shared/useGameConnection";
import { useHostSettings } from "../../shared/useHostSettings";
import { LobbyView } from "./LobbyView";
import { PlayingView } from "./PlayingView";
import { ResultsView } from "./ResultsView";
import { DEFAULT_DIFFICULTY, DEFAULT_ROUND_DURATION_MS, MAX_PLAYERS, MIN_PLAYERS } from "./rules";
import type { ChainEntry, Phase, Player, Round, ServerMessage, Settings } from "./types";

const roundKey = (r: Round) => `${r.round}|${r.kind}|${r.prevAuthorId}|${r.endsAt}`;

export function App() {
  const [myId, setMyId] = useState<string | null>(null);
  const [players, setPlayers] = useState<Player[]>([]);
  const [phase, setPhase] = useState<Phase>("lobby");
  const [range, setRange] = useState({ minPlayers: MIN_PLAYERS, maxPlayers: MAX_PLAYERS });
  const { settings, fromServer: settingsFromServer, change: showSettings } = useHostSettings<Settings>({ roundDurationMs: DEFAULT_ROUND_DURATION_MS, difficulty: DEFAULT_DIFFICULTY });
  const [view, setView] = useState<Phase>("lobby");
  const [round, setRound] = useState<Round | null>(null);
  const [chains, setChains] = useState<ChainEntry[][]>([]);
  // The turn on screen. A reconnect replays it; a replay of the one already
  // showing is skipped so the player's drawing or guess isn't wiped.
  const shownRound = useRef<string | null>(null);

  const connection = useGameConnection<ServerMessage>("telestrations", (message) => {
    switch (message.type) {
      case "you":
        setMyId(message.id);
        break;
      case "players":
        setPlayers(message.players);
        setPhase(message.phase);
        setRange({ minPlayers: message.minPlayers, maxPlayers: message.maxPlayers });
        if (message.settings) settingsFromServer(message.settings);
        if (message.phase === "lobby") {
          shownRound.current = null;
          setView("lobby");
        }
        break;
      case "round-start": {
        const { type: _, ...next } = message;
        const key = roundKey(next);
        if (key === shownRound.current) break;
        shownRound.current = key;
        setRound(next);
        setView("playing");
        break;
      }
      case "results":
        setChains(message.chains);
        setView("results");
        break;
      case "lobby":
        shownRound.current = null;
        setView("lobby");
        break;
    }
  });

  const { room, send } = connection;

  // The host's own changes show right away; the server echoes them to everyone.
  function changeSettings(next: Settings) {
    showSettings(next);
    send({ type: "settings", roundDurationMs: next.roundDurationMs, difficulty: next.difficulty });
  }

  if (view === "playing" && round) {
    return <PlayingView key={roundKey(round)} connection={connection} round={round} players={players} />;
  }
  if (view === "results") {
    return <ResultsView room={room} chains={chains} players={players} myId={myId} settings={settings} send={send} />;
  }
  return (
    <LobbyView
      room={room}
      players={players}
      myId={myId}
      phase={phase}
      {...range}
      settings={settings}
      send={send}
      changeSettings={changeSettings}
    />
  );
}
