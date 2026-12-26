// Registry of playable games. Shared by the home page (to list games),
// the lobby screen (for the banner tile) and the lobby party (to validate
// room creation requests). The icons are SVG markup strings rather than
// components so the server can import this file too.

const RULER_ICON = `
  <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
    <path d="M11 2C6.94493 2.0073 4.8215 2.10686 3.46447 3.46389C2 4.92835 2 7.28538 2 11.9994C2 16.7135 2 19.0705 3.46447 20.535C4.92893 21.9994 7.28596 21.9994 12 21.9994C16.714 21.9994 19.0711 21.9994 20.5355 20.535C21.8926 19.1779 21.9921 17.0545 21.9994 12.9994" stroke="#067bc2" stroke-width="1.5" stroke-linecap="round"></path>
    <path d="M13 11L22 2M22 2H16.6562M22 2V7.34375M21 3L12 12M12 12H16M12 12V8" stroke="#067bc2" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"></path>
  </svg>
`;

const DROPLET_ICON = `
  <svg width="24" height="24" viewBox="0 0 31.637 31.637" fill="#067bc2">
    <circle cx="7.676" cy="7.067" r="0.827"></circle>
    <path d="M21.841,4.244c-4-1.012-7.198-0.758-11.431,1.771c-0.097-0.924-2.53-3.697-5.497-1.75 C1.751,3.874,1.751,7.134,1.751,7.134S0.023,10.173,0,11.318c-0.016,0.766,0.446,0.973,0.888,1.105 c2.285-1.301,4.359-0.992,6.044-0.74c0.878,0.131,1.639,0.242,2.208,0.082c0.197-0.057,0.404,0.06,0.46,0.258 c0.056,0.197-0.06,0.404-0.257,0.461c-0.724,0.203-1.557,0.08-2.521-0.064c-1.508-0.225-3.35-0.486-5.328,0.535 c1.878,3.272,7.082,4.382,10.862,1.769c0.825,0.052,1.907,0.175,3.074,0.271c0.215,0.017,0.004,0.697-0.205,1.375 c-0.073,0.236-2.863,0.82-2.918,1.027c-0.101,0.389,2.537,0.072,2.725,0.341c0.187,0.271-0.34,1.509-0.097,2.094 c0.162,0.389,1.48-0.011,1.849-0.926c0.186-0.456-0.593-1.359-0.42-1.722c0.52-1.083,0.974-2.073,1.055-2.071 c0.541,0.017,1.08,0.018,1.604-0.007c1.092-0.05,2.146-0.152,3.122-0.237c0.124-0.011,0.332,0.425,0.552,0.933 c0.1,0.232-1.828,0.584-1.729,0.812c0.203,0.466,1.897,0.152,2.529,0.734c0.633,0.584,0.653,2.156,1.119,2.336 c0.257,0.099,1.334-0.674,1.119-1.654c-0.314-1.43-2.036-3.274-1.946-3.278c1.195-0.055,2.188,0.002,2.87,0.355 c2.53,1.309,0.682,11.047-5.643,11.535c-3.445,0.265-4.596-2.491-4.168-4.028c0.423-1.519,2.319-2.345,3.634-2.148 c1.312,0.192,1.556,1.41,0.973,2.235c-0.077,0.109-0.166,0.21-0.261,0.304c-0.226-0.229-0.538-0.371-0.884-0.371 c-0.687,0-1.242,0.557-1.242,1.242c0,0.687,0.556,1.241,1.242,1.241c0.62,0,1.13-0.455,1.223-1.052 c0.334-0.083,0.664-0.245,0.944-0.536c1.118-1.168,0.875-3.26-1.244-3.978c-2.371-0.802-5.694,0.688-5.792,3.218 c-0.097,2.529,2.224,5.496,6.221,5.268c5.935-0.342,10.204-6.504,9.965-12.192C31.421,11.026,28.847,6.015,21.841,4.244z M6.922,9.713c-1.33,0-2.408-1.078-2.408-2.408c0-1.33,1.078-2.408,2.408-2.408c1.329,0,2.407,1.078,2.407,2.408 C9.33,8.635,8.252,9.713,6.922,9.713z"></path>
  </svg>
`;

const HITLER_ICON = `
  <svg width="24" height="24" viewBox="0 0 512 512" fill="#067bc2">
    <rect x="41.959" y="263.078" width="428.078" height="20.969"/>
    <path d="M256.006,378.688c77.703,0,176.594-22.938,214.031-71.766H41.959 C79.412,355.75,178.287,378.688,256.006,378.688z"/>
    <polygon points="278.943,448.188 233.068,448.188 217.787,448.188 213.959,504.078 233.068,504.078 278.943,504.078 298.037,504.078 294.225,448.188"/>
    <path d="M485.318,129.484C439.459,102.984,355.381,7.922,256.006,7.922S72.537,102.984,26.678,129.484 c-57.453,33.188-7.641,79.5,15.281,100.109h428.078C492.975,208.984,542.771,162.672,485.318,129.484z M296.678,152.359h-35.547 v22.563h-10.25v-22.563h-35.547l-24.609-36.922h56.047l-1.484-6.484l-8.766-3.766V86.734h14.359h10.25h4.109v18.453v10.25h56.047 L296.678,152.359z"/>
  </svg>
`;

const PENCIL_ICON = `
  <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
    <path d="M14.5 5.5L17.5 2.5C17.8 2.2 18.3 2.2 18.6 2.5L21.5 5.4C21.8 5.7 21.8 6.2 21.5 6.5L18.5 9.5M14.5 5.5L3.5 16.5L2.5 21.5L7.5 20.5L18.5 9.5M14.5 5.5L18.5 9.5" stroke="#067bc2" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"></path>
  </svg>
`;

const PALETTE_ICON = `
  <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
    <path d="M12 3C7.03 3 3 6.58 3 11c0 2.21 1.79 3 4 3h1.5a1.5 1.5 0 0 1 0 3H8c-.55 0-1 .45-1 1 0 1.66 2.24 3 5 3 4.97 0 9-4.03 9-9s-4.03-9-9-9Z" stroke="#067bc2" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"></path>
    <circle cx="7.5" cy="10.5" r="1.15" fill="#067bc2"></circle>
    <circle cx="11" cy="7.3" r="1.15" fill="#067bc2"></circle>
    <circle cx="15.6" cy="7.8" r="1.15" fill="#067bc2"></circle>
    <circle cx="17.2" cy="12" r="1.15" fill="#067bc2"></circle>
  </svg>
`;

const MASK_ICON = `
  <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
    <path d="M3 5.5C3 5.5 6.5 4 12 4s9 1.5 9 1.5V11c0 5-4 9-9 9s-9-4-9-9V5.5Z" stroke="#067bc2" stroke-width="1.5" stroke-linejoin="round"></path>
    <path d="M7 10.5c.8-.9 2.2-.9 3 0M14 10.5c.8-.9 2.2-.9 3 0" stroke="#067bc2" stroke-width="1.5" stroke-linecap="round"></path>
    <path d="M9 15.5c1.8 1 4.2 1 6 0" stroke="#067bc2" stroke-width="1.5" stroke-linecap="round"></path>
  </svg>
`;

const CARDS_ICON = `
  <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
    <rect x="3" y="3" width="8" height="8" rx="2" fill="#067bc2"></rect>
    <rect x="13" y="3" width="8" height="8" rx="2" stroke="#067bc2" stroke-width="1.5"></rect>
    <rect x="3" y="13" width="8" height="8" rx="2" stroke="#067bc2" stroke-width="1.5"></rect>
    <rect x="13" y="13" width="8" height="8" rx="2" fill="#067bc2"></rect>
  </svg>
`;

const EYE_ICON = `
  <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
    <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z" stroke="#067bc2" stroke-width="1.5" stroke-linejoin="round"></path>
    <circle cx="12" cy="12" r="3.2" stroke="#067bc2" stroke-width="1.5"></circle>
    <circle cx="12" cy="12" r="1.1" fill="#067bc2"></circle>
  </svg>
`;

export type GameInfo = {
  id: string;
  title: string;
  description: string;
  /** The game page, e.g. "/games/imposter/". */
  path: string;
  /** The player range, e.g. "3-12 Players". */
  badge: string;
  /** SVG markup for the game's tile. */
  icon: string;
  tile: { tint: string; tilt: string };
};

export const GAMES: GameInfo[] = [
  {
    id: "guess-the-size",
    title: "Guess the Size",
    description:
      "Drag to resize one object until it matches its real-world scale next to another.",
    path: "/games/guess-the-size/",
    badge: "1+ Players",
    icon: RULER_ICON,
    tile: { tint: "#E8E0F4", tilt: "4deg" },
  },
  {
    id: "match-the-color",
    title: "Match the Color",
    description:
      "Blend your chameleon into the background before the timer runs out. Closest match wins.",
    path: "/games/match-the-color/",
    badge: "1+ Players",
    icon: DROPLET_ICON,
    tile: { tint: "#D9EEDF", tilt: "-6deg" },
  },
  {
    id: "imposter",
    title: "Imposter",
    description:
      "Everyone gets the same secret word except the imposter. Go around giving one-word clues in person, then vote on who's faking it.",
    path: "/games/imposter/",
    badge: "3-12 Players",
    icon: MASK_ICON,
    tile: { tint: "#DCE7F6", tilt: "6deg" },
  },
  {
    id: "eyeball",
    title: "Eyeball",
    description:
      "Quick tests of your eye: count the dots, make an angle, track a ball, keep a beat, split a line and hold for exactly 7 seconds. Closest wins each round.",
    path: "/games/eyeball/",
    badge: "1+ Players",
    icon: EYE_ICON,
    tile: { tint: "#DDEBF7", tilt: "-4deg" },
  },
  {
    id: "secret-hitler",
    title: "Secret Hitler",
    description:
      "A hidden-role game of secret identities and political betrayal. Everyone's phone privately shows their role — the rest happens out loud at the table.",
    path: "/games/secret-hitler/",
    badge: "5-10 Players",
    icon: HITLER_ICON,
    tile: { tint: "#E6E2DA", tilt: "9deg" },
  },
  {
    id: "telestrations",
    title: "Telestrations",
    description:
      "Draw a prompt, guess a player's drawing, and watch the chain drift all the way around the table.",
    path: "/games/telestrations/",
    badge: "4-8 Players",
    icon: PENCIL_ICON,
    tile: { tint: "#FCE7C8", tilt: "-3deg" },
  },
  {
    id: "hues-and-clues",
    title: "Hues and Clues",
    description:
      "Pick a secret color on the grid, give everyone a one-word clue, and see who can pinpoint it closest.",
    path: "/games/hues-and-clues/",
    badge: "3-8 Players",
    icon: PALETTE_ICON,
    tile: { tint: "#F6DCE4", tilt: "-8deg" },
  },
  {
    id: "clue-crew",
    title: "Clue Crew",
    description:
      "Two teams race to find their words on a shared board (Codenames).",
    path: "/games/clue-crew/",
    badge: "4-10 Players",
    icon: CARDS_ICON,
    tile: { tint: "#FDE9D9", tilt: "-5deg" },
  },
];

/** Someone in the room; `connected: false` is a phone that's locked or gone. */
export type PartyMember = { connected?: boolean };

/** How many can play, read from the badge ("3-12 Players", "1+ Players"). */
export function playerRange(game: GameInfo) {
  const [, min, max] = /^(\d+)(?:-(\d+)|\+)/.exec(game.badge) ?? [];
  return { min: Number(min ?? 1), max: max ? Number(max) : Infinity };
}

export function playersLabel(game: GameInfo) {
  return game.badge.replace("Players", "players");
}

/**
 * Why this group can't play a game, or null if they can. Lenient about
 * who's away: a locked phone counts toward the minimum, but someone who
 * may have left doesn't count against the maximum.
 */
export function blockedReason(game: GameInfo, players: PartyMember[]): string | null {
  const { min, max } = playerRange(game);
  const missing = min - players.length;
  if (missing > 0) return `Needs ${missing} more player${missing === 1 ? "" : "s"}`;
  if (players.filter((p) => p.connected !== false).length > max) return `Up to ${max} players`;
  return null;
}

/** The game page's URL, carrying the room and (if there is one) the player's name. */
export function gameUrl(path: string, code: string, name: string, host: boolean) {
  const trimmed = name.trim().toUpperCase();
  return `${path}?room=${code}${host ? "&host=1" : ""}${trimmed ? `&name=${encodeURIComponent(trimmed)}` : ""}`;
}
