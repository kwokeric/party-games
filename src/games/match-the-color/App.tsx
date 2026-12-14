import { useRef, useState } from "react";
import type { TournamentSettings } from "../../shared/TournamentSettings";
import { useGameConnection } from "../../shared/useGameConnection";
import { useHostSettings } from "../../shared/useHostSettings";
import { FinalView } from "./FinalView";
import { LobbyView } from "./LobbyView";
import { PlayingView } from "./PlayingView";
import { RevealView } from "./RevealView";
import { DEFAULT_MAX_ROUNDS, DEFAULT_ROUND_DURATION_MS } from "./rules";
import type { Final, Phase, Player, Reveal, Round, ServerMessage } from "./types";

const roundKey = (r: Round) => `${r.roundNumber}|${JSON.stringify(r.target)}|${r.endsAt}`;

export function App() {
  const [myId, setMyId] = useState<string | null>(null);
  const [players, setPlayers] = useState<Player[]>([]);
  const { settings, fromServer: settingsFromServer, change: showSettings } = useHostSettings<TournamentSettings>({ maxRounds: DEFAULT_MAX_ROUNDS, roundDurationMs: DEFAULT_ROUND_DURATION_MS });
  const [view, setView] = useState<Phase>("lobby");
  const [round, setRound] = useState<Round | null>(null);
  const [reveal, setReveal] = useState<Reveal | null>(null);
  const [final, setFinal] = useState<Final | null>(null);
  // The round on screen. A reconnect replays it; a replay of the one already
  // showing is skipped so the player's sliders aren't reset.
  const shownRound = useRef<string | null>(null);

  const connection = useGameConnection<ServerMessage>("match-the-color", (message) => {
    switch (message.type) {
      case "you":
        setMyId(message.id);
        break;
      case "players":
        setPlayers(message.players);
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
      case "reveal": {
        const { type: _, ...data } = message;
        setReveal(data);
        setView("reveal");
        break;
      }
      case "final":
        shownRound.current = null;
        setFinal({ maxRounds: message.maxRounds, standings: message.standings });
        setView("final");
        break;
    }
  });

  const { room, send, status } = connection;

  // The host's own changes show right away; the server echoes them to everyone.
  function changeSettings(next: TournamentSettings) {
    showSettings(next);
    send({ type: "settings", maxRounds: next.maxRounds, roundDurationMs: next.roundDurationMs });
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
