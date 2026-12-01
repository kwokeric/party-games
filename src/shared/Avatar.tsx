import type { CSSProperties, ReactNode } from "react";
import { playerColor, playerTilt } from "../../public/shared/lobby.js";

const LEFT_COLOR = "#9a958c";

/**
 * A player's avatar tile for in-game screens (styled by /shared/play.css).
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
    background: color ?? (index >= 0 ? playerColor(index) : LEFT_COLOR),
    "--tilt": index >= 0 ? playerTilt(index) : undefined,
  };
  return (
    <span className={"play-avatar" + (className ? ` ${className}` : "")} style={style}>
      {name.trim().charAt(0) || "?"}
      {children}
    </span>
  );
}
