import { Lobby } from "../../shared/Lobby";
import type { Player } from "./types";

type Props = {
  room: string | null;
  players: Player[];
  myId: string | null;
  send: (message: object) => void;
};

// A few dots, an angle and a split line: a taste of the rounds.
const PREVIEW_DOTS = [
  [34, 40], [48, 30], [40, 58], [58, 48], [28, 70], [66, 66], [52, 78], [72, 36], [24, 50], [62, 90],
  [80, 54], [44, 96], [86, 80], [36, 116], [70, 112], [92, 104], [54, 126], [20, 98], [82, 130], [30, 136],
];

export function LobbyView({ room, players, myId, send }: Props) {
  const me = players.find((p) => p.id === myId);
  const amHost = me?.isHost ?? false;
  const host = players.find((p) => p.isHost);

  return (
    <Lobby
      gameId="eyeball"
      title="Eyeball"
      room={room}
      preview={
        <svg className="eb-preview" viewBox="0 0 360 170" aria-hidden="true">
          {PREVIEW_DOTS.map(([x, y], i) => (
            <circle key={i} cx={x + 6} cy={y + 6} r="5" fill="#1f1d1a" />
          ))}
          <line x1="150" y1="130" x2="250" y2="130" stroke="#b9b4aa" strokeWidth="7" strokeLinecap="round" />
          <line x1="150" y1="130" x2="214" y2="48" stroke="#1f6feb" strokeWidth="7" strokeLinecap="round" />
          <path d="M 190 130 A 40 40 0 0 0 175 98" fill="none" stroke="#1f6feb" strokeWidth="3" />
          <circle cx="150" cy="130" r="7" fill="#1f1d1a" />
          <line x1="282" y1="150" x2="330" y2="24" stroke="#1f1d1a" strokeWidth="6" strokeLinecap="round" />
          <circle cx="282" cy="150" r="9" fill="#1f6feb" />
          <circle cx="300" cy="103" r="11" fill="#ffffff" stroke="#1f6feb" strokeWidth="4" />
        </svg>
      }
      howTo={
        <>
          <li>Five quick rounds, a different test each time and in a random order: Count, Angle, Track, Tempo and Split.</li>
          <li>Watch closely, then give your best guess before the timer runs out.</li>
          <li>Each round is scored out of 100 for how close you get. Best average after five rounds wins.</li>
        </>
      }
      players={players}
      myId={myId}
      hint={amHost ? undefined : `Waiting for ${host?.name ?? "the host"} to start the game`}
      action={
        amHost
          ? { label: "Start game", onClick: () => send({ type: "start" }) }
          : { label: me?.ready ? "Not ready" : "Ready up", onClick: () => send({ type: "ready" }), active: me?.ready }
      }
    />
  );
}
