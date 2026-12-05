import type { CSSProperties, ReactNode } from "react";

// Stable avatar colors and tilts for games that don't assign players a
// color of their own, by position in the player list.
const AVATAR_COLORS = ["#1f6feb", "#e07a5f", "#4fae8f", "#8c6fd1", "#e8a73a", "#d35d8a", "#3b9ab2", "#7a8b3c"];
const AVATAR_TILTS = ["-6deg", "5deg", "-3deg", "7deg", "-5deg", "4deg", "-7deg", "3deg"];
const LEFT_COLOR = "#9a958c";

/** A player's avatar color, by their position in the player list. */
export function playerColor(index: number) {
  return AVATAR_COLORS[index % AVATAR_COLORS.length];
}

/** A player's avatar tilt, by their position in the player list. */
export function playerTilt(index: number) {
  return AVATAR_TILTS[index % AVATAR_TILTS.length];
}

/** The avatar color for a player at `index` in the player list (-1: left). */
export function avatarColor(index: number) {
  return index >= 0 ? playerColor(index) : LEFT_COLOR;
}

/**
 * A player's avatar tile for in-game screens (styled by shared/play.css).
 * `index` is their place in the player list, so the color matches the
 * lobby; pass -1 for someone who has left (neutral gray). `color`
 * overrides it for games that assign players their own color.
 */
export function Avatar({
  name,
  index,
  color,
  className,
  children,
}: {
  name: string;
  index: number;
  color?: string;
  className?: string;
  children?: ReactNode;
}) {
  const style: CSSProperties & Record<"--tilt", string | undefined> = {
    background: color ?? avatarColor(index),
    "--tilt": index >= 0 ? playerTilt(index) : undefined,
  };
  return (
    <span className={"play-avatar" + (className ? ` ${className}` : "")} style={style}>
      {name.trim().charAt(0) || "?"}
      {children}
    </span>
  );
}
