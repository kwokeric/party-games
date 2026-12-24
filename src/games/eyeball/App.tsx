import { useRef, useState } from "react";
import { useGameConnection } from "../../shared/useGameConnection";
import { useHostSettings } from "../../shared/useHostSettings";
import { FinalView } from "./FinalView";
import { LobbyView } from "./LobbyView";
import { PlayingView } from "./PlayingView";
import { RevealView } from "./RevealView";
import { DEFAULT_SETTINGS, type Settings } from "./rules";
import type { Final, Phase, Player, Reveal, Round, ServerMessage } from "./types";

const roundKey = (r: Round) => `${r.roundNumber}|${r.endsAt}`;

export function App() {
  const [myId, setMyId] = useState<string | null>(null);
  const [players, setPlayers] = useState<Player[]>([]);
  const [view, setView] = useState<Phase>("lobby");
  const [round, setRound] = useState<Round | null>(null);
  const [reveal, setReveal] = useState<Reveal | null>(null);
  const [final, setFinal] = useState<Final | null>(null);
  const { settings, fromServer: settingsFromServer, change: showSettings } = useHostSettings<Settings>(DEFAULT_SETTINGS);
  // The round on screen. A reconnect replays it; a replay of the one already
  // showing is skipped, so nobody's round restarts under their finger.
  const shownRound = useRef<string | null>(null);

  const connection = useGameConnection<ServerMessage>("eyeball", (message) => {
    switch (message.type) {
      case "you":
        setMyId(message.id);
        break;
      case "players":
        setPlayers(message.players);
        // A room from before a setting existed is missing it.
        if (message.settings) settingsFromServer({ ...DEFAULT_SETTINGS, ...message.settings });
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
      case "reveal": {
        const { type: _, ...data } = message;
        setReveal(data);
        setView("reveal");
        break;
      }
      case "final":
        shownRound.current = null;
        setFinal({ order: message.order, standings: message.standings });
        setView("final");
        break;
    }
  });

  const { room, send, status } = connection;

  function changeSettings(next: Settings) {
    showSettings(next);
    send({ type: "settings", settings: next });
  }

  if (view === "playing" && round) {
    return <PlayingView key={roundKey(round)} connection={connection} round={round} players={players} />;
  }
  if (view === "reveal" && reveal) {
    return <RevealView room={room} connected={status === "connected"} reveal={reveal} players={players} myId={myId} send={send} />;
  }
  if (view === "final" && final) {
    return <FinalView room={room} final={final} players={players} myId={myId} settings={settings} send={send} />;
  }
  return <LobbyView room={room} players={players} myId={myId} settings={settings} send={send} changeSettings={changeSettings} />;
}
