import { useRef, useState } from "react";
import { useGameConnection } from "../../shared/useGameConnection";
import { useHostSettings } from "../../shared/useHostSettings";
import { FinalView } from "./FinalView";
import { GuessingView } from "./GuessingView";
import { LobbyView } from "./LobbyView";
import { RevealView } from "./RevealView";
import { DEFAULT_MAX_ROUNDS, DEFAULT_ROUND_DURATION_MS } from "./rules";
import type { Final, Phase, Player, Reveal, Round, ServerMessage, Settings } from "./types";

export function App() {
  const [myId, setMyId] = useState<string | null>(null);
  const [players, setPlayers] = useState<Player[]>([]);
  const { settings, fromServer: settingsFromServer, change: showSettings } = useHostSettings<Settings>({ maxRounds: DEFAULT_MAX_ROUNDS, roundDurationMs: DEFAULT_ROUND_DURATION_MS });
  const [view, setView] = useState<Phase>("lobby");
  const [round, setRound] = useState<Round | null>(null);
  const [reveal, setReveal] = useState<Reveal | null>(null);
  const [final, setFinal] = useState<Final | null>(null);
  // Where this player has the slider, in meters. The reveal falls back to
  // it for someone the server has no guess from.
  const guessRef = useRef(1);
  // The round on screen. A reconnect replays it; a replay of the one already
  // showing is skipped so the player's guess isn't reset.
  const shownRound = useRef<string | null>(null);

  const connection = useGameConnection<ServerMessage>("guess-the-size", (message) => {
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
        const key = `${next.roundNumber}|${next.objectA.id}|${next.objectB.id}|${next.endsAt}`;
        if (key === shownRound.current) break;
        shownRound.current = key;
        guessRef.current = next.myGuess ?? next.objectA.length_m;
        setRound(next);
        setView("guessing");
        break;
      }
      case "reveal": {
        const { type: _, ...data } = message;
        setReveal({ ...data, sliderGuess: guessRef.current });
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
  function changeSettings(next: Settings) {
    showSettings(next);
    send({ type: "settings", maxRounds: next.maxRounds, roundDurationMs: next.roundDurationMs });
  }

  if (view === "guessing" && round) {
    return <GuessingView key={`${round.roundNumber}|${round.objectA.id}|${round.objectB.id}|${round.endsAt}`} connection={connection} round={round} players={players} guessRef={guessRef} />;
  }
  if (view === "reveal" && round && reveal) {
    return <RevealView room={room} connected={status === "connected"} round={round} reveal={reveal} players={players} myId={myId} send={send} />;
  }
  if (view === "final" && final) {
    return <FinalView room={room} final={final} players={players} myId={myId} settings={settings} send={send} />;
  }
  return <LobbyView room={room} players={players} myId={myId} settings={settings} send={send} changeSettings={changeSettings} />;
}
