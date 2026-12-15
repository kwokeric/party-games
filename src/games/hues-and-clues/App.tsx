import { useRef, useState } from "react";
import { useGameConnection } from "../../shared/useGameConnection";
import { useHostSettings } from "../../shared/useHostSettings";
import { PLAYER_PALETTE } from "./Board";
import { Clue2View } from "./Clue2View";
import { FinalView } from "./FinalView";
import { GuessingView } from "./GuessingView";
import { LobbyView } from "./LobbyView";
import { RevealView } from "./RevealView";
import { TurnView } from "./TurnView";
import { DEFAULT_GUESS_DURATION_MS, MAX_PLAYERS, MIN_PLAYERS, type Cell } from "./rules";
import type { Clue2, GuessTurn, Phase, Player, Reveal, ServerMessage, Settings, Standing, Turn } from "./types";

type View = "lobby" | "turn" | "clue2" | "guessing" | "reveal" | "final";

/** What every screen needs to know about the table. */
export type Table = {
  room: string | null;
  myId: string | null;
  players: Player[];
  /** This round's clue-giver. */
  clueGiverId: string | null;
  nameOf: (id: string | null) => string;
  /** A player's color for the whole game (pins, avatars, the lobby). */
  colorOf: (id: string | null) => string | undefined;
  indexOf: (id: string | null) => number;
  send: (message: object) => void;
};

export function App() {
  const [myId, setMyId] = useState<string | null>(null);
  const [players, setPlayers] = useState<Player[]>([]);
  const [phase, setPhase] = useState<Phase>("lobby");
  const [range, setRange] = useState({ minPlayers: MIN_PLAYERS, maxPlayers: MAX_PLAYERS });
  const [clueGiverId, setClueGiverId] = useState<string | null>(null);
  const { settings, fromServer: settingsFromServer, change: showSettings } = useHostSettings<Settings>({ guessDurationMs: DEFAULT_GUESS_DURATION_MS });
  const [view, setView] = useState<View>("lobby");
  const [turn, setTurn] = useState<Turn | null>(null);
  // The clue-giver's secret color, from picking a card through the second clue.
  const [pickedCard, setPickedCard] = useState<Cell | null>(null);
  const [clue2, setClue2] = useState<Clue2 | null>(null);
  const [guessTurn, setGuessTurn] = useState<GuessTurn | null>(null);
  const [reveal, setReveal] = useState<Reveal | null>(null);
  const [standings, setStandings] = useState<Standing[]>([]);
  // The stage on screen. A reconnect replays it; a replay of the one
  // already showing is skipped so nothing the player was doing is wiped.
  const shownStage = useRef<string | null>(null);
  const isReplay = (stage: string) => {
    if (stage === shownStage.current) return true;
    shownStage.current = stage;
    return false;
  };

  const connection = useGameConnection<ServerMessage>("hues-and-clues", (message) => {
    switch (message.type) {
      case "you":
        setMyId(message.id);
        break;
      case "players":
        setPlayers(message.players);
        setPhase(message.phase);
        setRange({ minPlayers: message.minPlayers, maxPlayers: message.maxPlayers });
        setClueGiverId(message.clueGiverId);
        if (message.settings) settingsFromServer(message.settings);
        if (message.phase === "lobby") setView("lobby");
        break;
      case "turn-start": {
        const { type: _, ...data } = message;
        if (isReplay(`turn|${data.round}|${data.endsAt}`)) break;
        setTurn(data);
        // Refreshed after already picking a card: straight back to the clue.
        setPickedCard(typeof data.pickedIndex === "number" ? (data.cardOptions?.[data.pickedIndex] ?? null) : null);
        setClueGiverId(data.clueGiverId);
        setView("turn");
        break;
      }
      case "clue2-start": {
        const { type: _, ...data } = message;
        if (isReplay(`clue2|${data.round}|${data.endsAt}`)) break;
        setClue2(data);
        setView("clue2");
        break;
      }
      case "guess-turn": {
        const { type: _, ...data } = message;
        if (isReplay(`guess|${data.round}|${data.guessRound}|${data.turnIndex}|${data.endsAt}`)) break;
        setGuessTurn(data);
        setView("guessing");
        break;
      }
      case "reveal": {
        const { type: _, ...data } = message;
        if (isReplay(`reveal|${data.round}`)) break;
        setReveal(data);
        setView("reveal");
        break;
      }
      case "final":
        shownStage.current = null;
        setStandings(message.standings);
        setView("final");
        break;
      case "lobby":
        shownStage.current = null;
        setView("lobby");
        break;
    }
  });

  const { room, send } = connection;
  const indexOf = (id: string | null) => players.findIndex((p) => p.id === id);
  const table: Table = {
    room,
    myId,
    players,
    clueGiverId,
    nameOf: (id) => players.find((p) => p.id === id)?.name ?? "Someone",
    colorOf: (id) => {
      const i = indexOf(id);
      return i >= 0 ? PLAYER_PALETTE[i % PLAYER_PALETTE.length] : undefined;
    },
    indexOf,
    send,
  };

  // The host's own changes show right away; the server echoes them to everyone.
  function changeSettings(next: Settings) {
    showSettings(next);
    send({ type: "settings", guessDurationMs: next.guessDurationMs });
  }

  function pickCard(index: number) {
    if (!turn?.cardOptions?.[index]) return;
    send({ type: "pick-card", index });
    setPickedCard(turn.cardOptions[index]);
  }

  if (view === "turn" && turn) {
    return <TurnView key={`${turn.round}|${turn.endsAt}`} table={table} connection={connection} turn={turn} pickedCard={pickedCard} pickCard={pickCard} />;
  }
  if (view === "clue2" && clue2) {
    return <Clue2View key={`${clue2.round}|${clue2.endsAt}`} table={table} connection={connection} clue2={clue2} pickedCard={pickedCard} />;
  }
  if (view === "guessing" && guessTurn) {
    return <GuessingView key={`${guessTurn.round}|${guessTurn.guessRound}`} table={table} connection={connection} turn={guessTurn} />;
  }
  if (view === "reveal" && reveal) {
    return <RevealView key={reveal.round} table={table} reveal={reveal} />;
  }
  if (view === "final") {
    return <FinalView table={table} standings={standings} settings={settings} />;
  }
  return <LobbyView table={table} phase={phase} {...range} settings={settings} changeSettings={changeSettings} />;
}
