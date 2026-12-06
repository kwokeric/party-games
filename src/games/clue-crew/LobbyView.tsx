import type { CSSProperties } from "react";
import { playerColor, playerTilt } from "../../shared/Avatar";
import { Dropdown } from "../../shared/Dropdown";
import { Lobby, type LobbyAction } from "../../shared/Lobby";
import { durationOptions, formatDuration } from "../../shared/TournamentSettings";
import { MAX_TURN_DURATION_MS, MIN_TURN_DURATION_MS, TEAMS, TURN_DURATION_STEP_MS, type Team } from "./rules";
import type { Player, Room, Settings } from "./types";

const DURATION_OPTIONS = durationOptions(MIN_TURN_DURATION_MS, MAX_TURN_DURATION_MS, TURN_DURATION_STEP_MS, "first");

export const TEAM_NAMES: Record<Team, string> = { blue: "Blue", orange: "Orange" };

type Props = {
  /** The room code. */
  code: string | null;
  room: Room;
  myId: string | null;
  send: (message: object) => void;
  changeSettings: (patch: Partial<Settings>) => void;
};

export function LobbyView({ code, room, myId, send, changeSettings }: Props) {
  const { players, settings } = room;
  const me = players.find((p) => p.id === myId);
  const amHost = me?.isHost ?? false;
  const listName = room.wordLists.find((l) => l.id === settings.wordList)?.name ?? "";

  // Someone who joins mid-game waits here, with no buttons, until it ends.
  let hint = "";
  let action: LobbyAction | null = null;
  if (room.phase === "lobby") {
    if (amHost) {
      hint = room.startProblem ?? "Teams are ready";
      action = { label: "Start game", onClick: () => send({ type: "start" }), disabled: room.startProblem !== null };
    } else {
      hint = room.startProblem ?? "Waiting for the host to start";
    }
  } else {
    hint = "A game is on. You'll join the next one.";
  }

  return (
    <Lobby
      gameId="clue-crew"
      title="Clue Crew"
      room={code}
      subtitle="Pick your team"
      previewClassName="cc-preview"
      preview={<Preview />}
      howTo={
        <>
          <li>Split into two teams. Each team has a clue-giver, who secretly sees which words are their team's.</li>
          <li>Clue-givers take turns giving one word and a number, like SAILOR 2, to point their team at that many words.</li>
          <li>Guessers suggest cards, then lock in guesses. A card that isn't yours ends the turn.</li>
          <li>Find all your team's words first to win. Pick the trap word and your team loses on the spot.</li>
        </>
      }
      settings={
        amHost && room.phase === "lobby" ? (
          <div id="lobby-settings-panel" className="lobby-panel lobby-settings-panel">
            <h3>Game settings</h3>
            <div className="lobby-settings-row">
              <span className="lobby-settings-label">Time per turn</span>
              <Dropdown value={settings.turnDurationMs} options={DURATION_OPTIONS} onChange={(turnDurationMs) => changeSettings({ turnDurationMs })} />
            </div>
            <div className="lobby-settings-row">
              <span className="lobby-settings-label">Word list</span>
              <Dropdown
                value={settings.wordList}
                options={room.wordLists.map((l) => ({ value: l.id, label: l.name }))}
                onChange={(wordList) => changeSettings({ wordList })}
              />
            </div>
          </div>
        ) : (
          <p id="lobby-settings-summary" className="lobby-settings-summary">
            {settings.turnDurationMs === null ? "No time limit" : `${formatDuration(settings.turnDurationMs)} per turn`}
            {listName && ` · ${listName} words`}
          </p>
        )
      }
      players={players}
      myId={myId}
      maxPlayers={room.maxPlayers}
      showReady={false}
      roster={<Teams room={room} me={me} send={send} />}
      hint={hint}
      action={action}
    />
  );
}

function Teams({ room, me, send }: { room: Room; me: Player | undefined; send: (message: object) => void }) {
  const inLobby = room.phase === "lobby";
  return (
    <>
      <div className="lobby-players-head">
        <h3>Teams</h3>
        {me?.isHost && inLobby ? (
          <button className="cc-link-btn" type="button" onClick={() => send({ type: "shuffle-teams" })}>
            Shuffle teams
          </button>
        ) : (
          <span className="lobby-player-count">
            {room.players.length} / {room.maxPlayers}
          </span>
        )}
      </div>
      <div className="cc-teams">
        {TEAMS.map((team) => (
          <TeamColumn key={team} team={team} room={room} me={me} send={send} />
        ))}
      </div>
    </>
  );
}

function TeamColumn({ team, room, me, send }: { team: Team; room: Room; me: Player | undefined; send: (message: object) => void }) {
  const members = room.players.filter((p) => p.team === team);
  const mine = me?.team === team;
  const clueGiverId = room.clueGivers[team];
  const inLobby = room.phase === "lobby";
  const name = TEAM_NAMES[team];

  let button = null;
  if (me && inLobby) {
    if (!mine) {
      button = (
        <button className="cc-team-btn is-join" type="button" onClick={() => send({ type: "join-team", team })}>
          Join {name}
        </button>
      );
    } else if (clueGiverId !== me.id) {
      button = (
        <button className="cc-team-btn" type="button" onClick={() => send({ type: "be-clue-giver" })}>
          Be clue-giver
        </button>
      );
    } else {
      button = <p className="cc-team-note">You give the clues</p>;
    }
  }

  return (
    <section className={`cc-team is-${team}` + (mine ? " is-mine" : "")} aria-label={`${name} team`}>
      <div className="cc-team-head">
        <span className="cc-team-name">{name} team</span>
        <span className="cc-team-count">{members.length}</span>
      </div>
      {members.length === 0 ? (
        <p className="cc-team-empty">No one yet</p>
      ) : (
        <ul className="cc-team-list">
          {members.map((p) => {
            const index = room.players.indexOf(p);
            const left = !p.connected;
            const avatarStyle: CSSProperties & Record<"--tilt", string> = { background: playerColor(index), "--tilt": playerTilt(index) };
            return (
              <li key={p.id} className={"cc-member" + (left ? " is-left" : "")}>
                <span className="lobby-avatar cc-avatar" style={avatarStyle}>
                  {p.name.trim().charAt(0) || "?"}
                </span>
                <span className="cc-member-text">
                  <span className="cc-member-name">
                    {p.name}
                    {(left || p.id === me?.id) && <span className="lobby-player-note">{left ? " (left)" : " (you)"}</span>}
                  </span>
                  {(p.id === clueGiverId || p.isHost) && (
                    <span className="cc-member-tags">
                      {p.id === clueGiverId && <span className="cc-role">Clue-giver</span>}
                      {p.isHost && <span className="lobby-host-badge">HOST</span>}
                    </span>
                  )}
                </span>
              </li>
            );
          })}
        </ul>
      )}
      {button}
    </section>
  );
}

// A small slice of a board mid-game: a clue, a few found cards and some
// still face down.
const PREVIEW_CARDS: { word: string; kind?: "blue" | "orange" | "neutral" }[] = [
  { word: "SHARK" },
  { word: "ANCHOR", kind: "blue" },
  { word: "COMET", kind: "orange" },
  { word: "APPLE", kind: "neutral" },
  { word: "WHALE" },
  { word: "CASTLE", kind: "blue" },
];

function Preview() {
  return (
    <>
      <div className="cc-preview-clue">
        <span>Clue</span>
        <b>SAILOR</b>
        <span className="cc-preview-count">2</span>
      </div>
      <div className="cc-preview-board">
        {PREVIEW_CARDS.map((card) => (
          <span key={card.word} className={"cc-card" + (card.kind ? ` is-found is-${card.kind}` : "")}>
            {card.word}
          </span>
        ))}
      </div>
    </>
  );
}
