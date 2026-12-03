import type { CSSProperties } from "react";
import { rgbCss, type Hsb } from "./rules";

// Side profile of Rex, the chameleon. Adapted from chameleon.svg
// (hand-drawn: right-triangle body/neck/head, thick-stroke bent legs, a
// curled tail). Every part is filled with one color, --c-body, so there's a
// single color to compare against the background. Diagonal leg pairs share
// a swing class so they read as a natural gait (see .cham-swing-a/b in
// game.css). The markup is static SVG from this repo.
const WALK_POSE_MARKUP = `
  <path fill="var(--c-body)" d="M570,470C485,470,395,430,355,445C275,475,250,535,278,592C306,649,374,657,424,620C465,589,462,535,423,511C388,489,347,508,339,542C332,571,352,594,375,595C396,596,408,580,402,565C398,554,386,551,379,558C373,564,377,573,384,573C389,573,392,569,391,565C391,562,388,560,386,562C383,564,384,568,386,568C389,568,390,565,388,563C386,561,383,563,384,565C384,567,386,568,388,567C390,565,389,562,387,562C383,562,381,567,384,571C390,577,400,572,400,564C400,552,387,545,377,551C362,560,365,579,379,584C398,591,416,574,413,553C409,525,379,511,356,525C328,542,333,584,364,599C399,616,437,591,437,554C437,514,402,488,367,496C326,506,304,548,319,586C338,635,397,645,439,617C493,581,500,518,470,485C447,460,413,452,382,456C429,438,494,439,570,458Z"/>
  <g transform="translate(600 470)"><g class="cham-swing-a"><path fill="none" stroke="var(--c-body)" stroke-width="34" stroke-linecap="round" stroke-linejoin="round" d="M0,0L-70,92L-42,142"/><circle fill="var(--c-body)" cx="0" cy="0" r="20"/></g></g>
  <g transform="translate(760 470)"><g class="cham-swing-b"><path fill="none" stroke="var(--c-body)" stroke-width="34" stroke-linecap="round" stroke-linejoin="round" d="M0,0L45,98L68,150"/><circle fill="var(--c-body)" cx="0" cy="0" r="20"/></g></g>
  <g transform="translate(900 445)"><g class="cham-swing-b"><path fill="none" stroke="var(--c-body)" stroke-width="34" stroke-linecap="round" stroke-linejoin="round" d="M0,0L-58,78L-83,121"/><circle fill="var(--c-body)" cx="0" cy="0" r="20"/></g></g>
  <g transform="translate(965 445)"><g class="cham-swing-a"><path fill="none" stroke="var(--c-body)" stroke-width="34" stroke-linecap="round" stroke-linejoin="round" d="M0,0L55,96L82,143"/><circle fill="var(--c-body)" cx="0" cy="0" r="20"/></g></g>
  <path fill="var(--c-body)" d="M535,470L965,470L965,245Z"/>
  <path fill="var(--c-body)" d="M965,245L965,390L825,390Z"/>
  <circle fill="#fff8dc" cx="1090" cy="275" r="53"/>
  <circle fill="#151515" cx="1110" cy="258" r="18"/>
  <path fill="var(--c-body)" d="M825,390L825,100L1205,390Z"/>
  <circle fill="#fff8dc" cx="955" cy="255" r="65"/>
  <circle fill="#151515" cx="975" cy="235" r="22"/>
`;

/**
 * Rex in one flat color. The playing stage animates him walking; the
 * results lineup freezes him mid-stride (see reveal.css).
 */
export function Chameleon({ color, id, size }: { color: Hsb; id?: string; size?: { width: number; height: number } }) {
  const style = { "--c-body": rgbCss(color) } as CSSProperties;
  return (
    <svg
      id={id}
      className="chameleon-svg"
      viewBox="0 0 1600 800"
      width={size?.width}
      height={size?.height}
      style={style}
      dangerouslySetInnerHTML={{ __html: WALK_POSE_MARKUP }}
    />
  );
}

/** The walking chameleon on the playing stage and the lobby preview. */
export function Walker({ color, stopped = false, id }: { color: Hsb; stopped?: boolean; id?: string }) {
  return (
    <div className={"walker" + (stopped ? " is-stopped" : "")}>
      <div className="bobber">
        <Chameleon id={id} color={color} size={{ width: 216, height: 108 }} />
      </div>
    </div>
  );
}
