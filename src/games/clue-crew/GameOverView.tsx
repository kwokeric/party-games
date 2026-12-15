import { playerTilt } from "../../shared/Avatar";
import { goHome } from "../../shared/Lobby";
import { CtaNote, PlayView } from "../../shared/Play";
import { NextGameCard, timeChip } from "../../shared/TournamentSettings";
import type { GameConnection } from "../../shared/useGameConnection";
import { Board } from "./Board";
import { TEAM_NAMES } from "./LobbyView";
import { Topbar, type Table } from "./parts";
import { otherTeam, type Team } from "./rules";
import type { Game, Settings } from "./types";

type Props = {
  table: Table;
  connection: GameConnection;
  game: Game;
  /** What a rematch would use, shown to the host with a way to change it. */
  settings: Settings;
  wordListName: string;
};

// The end of a game: who won and why, both teams, and the whole board
// with every card's kind showing. The host takes everyone back to the
// lobby to change settings, or straight into a rematch with the same teams.
export function GameOverView({ table, connection, game, settings, wordListName }: Props) {
  const winner: Team = game.winner ?? game.currentTeam;
  const loser = otherTeam(winner);
  const totalOf = (team: Team) => game.board.filter((c) => c.kind === team).length;
  const foundOf = (team: Team) => totalOf(team) - game.wordsLeft[team];
  const amHost = table.me?.isHost ?? false;
  const host = table.players.find((p) => p.isHost && p.connected) ?? table.players.find((p) => p.isHost);

  const reason = game.endedByTrap
    ? `${TEAM_NAMES[loser]} picked the trap word.`
    : `${TEAM_NAMES[winner]} found all ${totalOf(winner)} of their words first.`;
  const membersOf = (team: Team) => table.players.filter((p) => p.team === team);
  const names = (team: Team) => membersOf(team).map((p) => p.name + (p.id === table.myId ? " (you)" : "")).join(", ");

  const cta = amHost ? (
    <div className="play-cta-stack">
      <NextGameCard
        chips={[timeChip(settings.turnDurationMs, "turn"), ...(wordListName ? [wordListName] : [])]}
        onChange={() => table.send({ type: "back-to-lobby" })}
      />
      <div className="play-cta-row">
        <button className="play-btn is-secondary" type="button" onClick={goHome}>
          Leave
        </button>
        <button className="play-btn cc-again-btn" type="button" onClick={() => table.send({ type: "play-again" })}>
          Play again
        </button>
      </div>
    </div>
  ) : (
    <>
      <button className="play-btn is-secondary" type="button" onClick={goHome}>
        Leave
      </button>
      <CtaNote strong="Nice game!" text={`Waiting for ${host?.name ?? "the host"} to start the next one`} />
    </>
  );

  const myTeam = table.me?.team;
  const subtitle = myTeam === undefined ? "Game over" : myTeam === winner ? "Game over · Your team won" : "Game over · Your team lost";

  return (
    <PlayView className={`cc-view is-${winner}` + (amHost ? " has-tall-cta" : "")} cta={cta}>
      <Topbar table={table} connection={connection} game={game} subtitle={subtitle} />
      <section className={`cc-winner is-${winner}`}>
        <h2>{TEAM_NAMES[winner]} wins!</h2>
        <p>{reason}</p>
        <div className="cc-winner-team">
          <span className="cc-winner-avatars" aria-hidden="true">
            {membersOf(winner).map((p) => (
              <span key={p.id} className="cc-winner-avatar" style={{ transform: `rotate(${playerTilt(table.players.indexOf(p))})` }}>
                {p.name.trim().charAt(0) || "?"}
              </span>
            ))}
          </span>
          <span>{names(winner)}</span>
        </div>
      </section>
      <div className={`cc-loser is-${loser}`}>
        <b>
          {TEAM_NAMES[loser]} · {names(loser) || "No one"}
        </b>
        <span>
          {foundOf(loser)} of {totalOf(loser)} found
        </span>
      </div>
      <Board cards={game.board} showKey recent={game.lastPick?.index ?? null} />
      <p className="cc-board-hint">Every card is showing now. The light ones were never picked.</p>
    </PlayView>
  );
}
