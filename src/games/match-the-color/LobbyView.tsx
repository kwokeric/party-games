import { Lobby } from "../../shared/Lobby";
import {
  durationOptions,
  TournamentSettingsPanel,
  TournamentSettingsSummary,
  type TournamentSettings,
} from "../../shared/TournamentSettings";
import { Walker } from "./Chameleon";
import { DURATION_STEP_MS, MAX_ROUND_DURATION_MS, MAX_ROUNDS_LIMIT, MIN_ROUND_DURATION_MS, MIN_ROUNDS } from "./rules";
import type { Player } from "./types";

type Props = {
  room: string | null;
  players: Player[];
  myId: string | null;
  settings: TournamentSettings;
  send: (message: object) => void;
  changeSettings: (next: TournamentSettings) => void;
};

// The round is timed by default, so "No limit" goes last.
const DURATION_OPTIONS = durationOptions(MIN_ROUND_DURATION_MS, MAX_ROUND_DURATION_MS, DURATION_STEP_MS, "last");

// The preview stage is hsb(340, 55, 78) (see lobby.css); Rex is a near miss
// in the same pink family, a little deeper, so he's still visible while
// showing roughly what the game asks for.
const PREVIEW_COLOR = { h: 345, s: 60, b: 64 };

export function LobbyView({ room, players, myId, settings, send, changeSettings }: Props) {
  const me = players.find((p) => p.id === myId);
  const amHost = me?.isHost ?? false;
  const host = players.find((p) => p.isHost);

  return (
    <Lobby
      gameId="match-the-color"
      title="Match the Color"
      room={room}
      preview={
        <>
          <div className="stage-texture" />
          <div className="ground" />
          <Walker id="lobby-preview-chameleon" color={PREVIEW_COLOR} />
        </>
      }
      howTo={
        <>
          <li>Use the Hue, Saturation and Brightness sliders to blend Rex into the background.</li>
          <li>Closest match to the background wins the round!</li>
        </>
      }
      settings={
        amHost ? (
          <TournamentSettingsPanel
            settings={settings}
            changeSettings={changeSettings}
            minRounds={MIN_ROUNDS}
            maxRounds={MAX_ROUNDS_LIMIT}
            durations={DURATION_OPTIONS}
          />
        ) : (
          <TournamentSettingsSummary settings={settings} />
        )
      }
      players={players}
      myId={myId}
      hint={amHost ? undefined : `Waiting for ${host?.name ?? "the host"} to start the round`}
      action={
        amHost
          ? { label: "Start round", onClick: () => send({ type: "start" }) }
          : { label: me?.ready ? "Not ready" : "Ready up", onClick: () => send({ type: "ready" }), active: me?.ready }
      }
    />
  );
}
