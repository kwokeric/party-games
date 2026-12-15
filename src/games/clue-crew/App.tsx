import { useState } from "react";
import { PlayView, PlayTopbar } from "../../shared/Play";
import { useGameConnection } from "../../shared/useGameConnection";
import { useHostSettings } from "../../shared/useHostSettings";
import { ClueGiverView } from "./ClueGiverView";
import { GameOverView } from "./GameOverView";
import { LobbyView } from "./LobbyView";
import type { Table } from "./parts";
import { PlayerView } from "./PlayerView";
import { DEFAULT_TURN_DURATION_MS, MAX_PLAYERS, MIN_PLAYERS, TEAMS } from "./rules";
import type { Game, Room, ServerMessage, Settings } from "./types";

const INITIAL_ROOM: Room = {
  phase: "lobby",
  minPlayers: MIN_PLAYERS,
  maxPlayers: MAX_PLAYERS,
  settings: { turnDurationMs: DEFAULT_TURN_DURATION_MS, wordList: "everyday" },
  wordLists: [],
  clueGivers: { blue: null, orange: null },
  startProblem: null,
  players: [],
};

export function App() {
  const [myId, setMyId] = useState<string | null>(null);
  const [room, setRoom] = useState<Room>(INITIAL_ROOM);
  const [game, setGame] = useState<Game | null>(null);
  const hostSettings = useHostSettings<Settings>(INITIAL_ROOM.settings);

  const connection = useGameConnection<ServerMessage>("clue-crew", (message) => {
    switch (message.type) {
      case "you":
        setMyId(message.id);
        break;
      case "players": {
        const { type: _, ...next } = message;
        setRoom(next);
        hostSettings.fromServer(next.settings);
        if (next.phase === "lobby") setGame(null);
        break;
      }
      case "game": {
        const { type: _, ...next } = message;
        setGame(next);
        break;
      }
    }
  });

  const { send } = connection;

  // The host's own changes show right away; the server echoes them to everyone.
  function changeSettings(patch: Partial<Settings>) {
    const next = { ...hostSettings.settings, ...patch };
    hostSettings.change(next);
    send({ type: "settings", ...next });
  }

  if (room.phase !== "lobby" && game) {
    const table: Table = {
      room: connection.room,
      myId,
      me: room.players.find((p) => p.id === myId),
      players: room.players,
      clueGivers: room.clueGivers,
      nameOf: (id) => room.players.find((p) => p.id === id)?.name ?? "Someone",
      send,
    };
    const myClueTeam = TEAMS.find((team) => myId !== null && room.clueGivers[team] === myId);
    // A new key each step, so a half-typed clue or a pending tap never carries over.
    const step = `${game.currentTeam}|${game.phase}|${game.clueHistory.length}`;
    if (game.phase === "over") {
      return <GameOverView
          table={table}
          connection={connection}
          game={game}
          settings={hostSettings.settings}
          wordListName={room.wordLists.find((l) => l.id === hostSettings.settings.wordList)?.name ?? ""}
        />;
    }
    if (myClueTeam) {
      return <ClueGiverView key={step} table={table} connection={connection} game={game} team={myClueTeam} />;
    }
    if (table.me) {
      return <PlayerView key={step} table={table} connection={connection} game={game} team={table.me.team} />;
    }
    // Not in the player list (yet): just the frame until the next update.
    return (
      <PlayView>
        <PlayTopbar title="Clue Crew" subtitle="Game in progress" room={connection.room} />
      </PlayView>
    );
  }
  return (
    <LobbyView
      code={connection.room}
      room={{ ...room, settings: hostSettings.settings }}
      myId={myId}
      send={send}
      changeSettings={changeSettings}
    />
  );
}
