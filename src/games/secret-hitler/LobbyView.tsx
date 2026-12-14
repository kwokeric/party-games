import { Lobby, type LobbyAction } from "../../shared/Lobby";
import { PREVIEW_ICONS } from "./icons";
import { MAX_PLAYERS, MIN_PLAYERS } from "./rules";
import type { Player } from "./types";

export function LobbyView({
  room,
  players,
  myId,
  send,
}: {
  room: string | null;
  players: Player[];
  myId: string | null;
  send: (message: object) => void;
}) {
  const me = players.find((p) => p.id === myId);
  const amHost = me?.isHost ?? false;
  const count = players.length;
  const inRange = count >= MIN_PLAYERS && count <= MAX_PLAYERS;
  const allReady = players.filter((p) => !p.isHost && p.connected).every((p) => p.ready);

  let hint = "";
  if (amHost && !inRange) {
    hint =
      count < MIN_PLAYERS
        ? `Need at least ${MIN_PLAYERS} players (${count} so far).`
        : `Too many players for one game — ${MAX_PLAYERS} max (${count} joined).`;
  } else if (amHost && !allReady) {
    hint = "Waiting for everyone to ready up before you can deal.";
  }

  const action: LobbyAction = amHost
    ? { label: "Deal roles", onClick: () => send({ type: "deal" }), disabled: !inRange || !allReady }
    : { label: me?.ready ? "Not ready" : "Ready up", onClick: () => send({ type: "ready" }), active: Boolean(me?.ready) };

  return (
    <Lobby
      gameId="secret-hitler"
      title="Secret Hitler"
      room={room}
      preview={
        <>
          <div className="sh-preview-card role-liberal" dangerouslySetInnerHTML={{ __html: `${PREVIEW_ICONS.liberal}<span>Liberal</span>` }} />
          <div className="sh-preview-card role-fascist" dangerouslySetInnerHTML={{ __html: `${PREVIEW_ICONS.fascist}<span>Fascist</span>` }} />
          <div className="sh-preview-card role-hitler" dangerouslySetInnerHTML={{ __html: `${PREVIEW_ICONS.hitler}<span>Hitler</span>` }} />
        </>
      }
      howTo={
        <>
          <li>
            Everyone is secretly Liberal, Fascist, or Hitler. Liberals win by shutting fascists out of power; fascists win by getting
            enough of their policies passed, or by getting Hitler elected Chancellor once things get dicey.
          </li>
          <li>Check your phone for your roles. Fascists will be shown their teammates.</li>
          <li>
            In small games (5–6 players) Hitler is told the fascist team too, since there's only one non-Hitler fascist to hide; in
            bigger games Hitler is kept in the dark like everyone else.
          </li>
        </>
      }
      players={players}
      myId={myId}
      maxPlayers={MAX_PLAYERS}
      hint={hint}
      action={action}
    />
  );
}
