import type { ReactNode } from "react";
import { goHome } from "../../shared/Lobby";
import { ICONS } from "./icons";
import type { Player, RoleDeal } from "./types";

/** Every in-game screen: the dark banner with the room code, then a body. */
export function Screen({
  room,
  backLabel = "Back to home",
  rulesLink = false,
  children,
}: {
  room: string | null;
  backLabel?: string;
  rulesLink?: boolean;
  children: ReactNode;
}) {
  return (
    <section className="view sh-role-view">
      <div className="sh-role-banner">
        <button className="guess-icon-btn" type="button" aria-label={backLabel} onClick={goHome}>
          <svg width="12" height="18" viewBox="0 0 24 24" fill="none" stroke="#ffffff" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <polyline points="15 5 8 12 15 19" />
          </svg>
        </button>
        <div className="guess-banner-title">Secret Hitler</div>
        {rulesLink && (
          <a
            className="guess-icon-btn"
            href="https://www.secrethitler.com/assets/Secret_Hitler_Rules.pdf"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Open the full rules (PDF, opens in a new tab)"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#ffffff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
              <polyline points="14 2 14 8 20 8" />
              <line x1="9" y1="13" x2="15" y2="13" />
              <line x1="9" y1="17" x2="15" y2="17" />
            </svg>
          </a>
        )}
        <div className="guess-room-pill">{room ?? "(none)"}</div>
      </div>
      <div className="sh-role-body">{children}</div>
    </section>
  );
}

/**
 * A role card that flips over when tapped. Used for the role reveal and
 * for the "My card" peek from the board.
 */
export function RoleCard({ deal, revealed, onClick }: { deal: RoleDeal | null; revealed: boolean; onClick: () => void }) {
  return (
    <div className={"sh-card" + (revealed ? " is-revealed" : "")} onClick={onClick}>
      <div className="sh-card-face sh-card-front">
        <div className="sh-card-lock">🔒</div>
        <p>Tap to view your role</p>
      </div>
      <div className={"sh-card-face sh-card-back" + (deal ? ` role-${deal.role}` : "")}>
        {deal ? (
          <RoleDetails deal={deal} />
        ) : (
          <>
            <div className="sh-role-icon" />
            <div className="sh-role-name" />
            <p className="sh-role-desc" />
            <div className="sh-role-team" />
          </>
        )}
      </div>
    </div>
  );
}

function RoleDetails({ deal }: { deal: RoleDeal }) {
  let name: string;
  let desc: string;
  let team: ReactNode = null;
  if (deal.role === "liberal") {
    name = "Liberal";
    desc = "You don't know anyone else's role. Watch how people vote and argue for policies you trust.";
  } else if (deal.role === "fascist") {
    name = "Fascist";
    desc = "Help your team seize power without getting caught. Here's who you're working with:";
    team = deal.teammates.map(({ name, role }, i) => (
      <span key={i} className={"sh-team-chip" + (role === "hitler" ? " is-hitler" : "")}>
        {role === "hitler" ? `${name} — Hitler` : name}
      </span>
    ));
  } else {
    name = "Hitler";
    desc =
      "You lead the fascists. If three fascist policies pass and you're then elected Chancellor, your side wins on the spot — so staying likable matters more than staying loyal-looking.";
    team = deal.hidden ? (
      <p className="sh-team-note">This game has enough players that you're kept in the dark on who your fascists are, same as the liberals.</p>
    ) : (
      deal.teammates.map(({ name }, i) => (
        <span key={i} className="sh-team-chip">
          {name}
        </span>
      ))
    );
  }
  return (
    <>
      <div className="sh-role-icon" dangerouslySetInnerHTML={{ __html: ICONS[deal.role] }} />
      <div className="sh-role-name">{name}</div>
      <p className="sh-role-desc">{desc}</p>
      <div className="sh-role-team">{team}</div>
    </>
  );
}

/** The "Demo: viewing as" picker that stands in for each player's own phone. */
export function ViewerSelect({
  id,
  label,
  players,
  viewerId,
  onChange,
}: {
  id: string;
  label: string;
  players: Player[];
  viewerId: string | null;
  onChange: (id: string) => void;
}) {
  return (
    <div className="sh-demo-switcher">
      <label htmlFor={id}>{label}</label>
      <select id={id} value={viewerId ?? ""} onChange={(e) => onChange(e.target.value)}>
        {players.map((p) => (
          <option key={p.id} value={p.id}>
            {p.name}
          </option>
        ))}
      </select>
    </div>
  );
}
