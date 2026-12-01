import { playerIdFor } from "../../public/shared/connection.js";

// Who this tab is, from the URL the home page sent it to:
// /games/<id>/?room=ABCD&name=Sam&host=1
const params = new URLSearchParams(location.search);

/** The room code, or null if the page was opened without one. */
export const room = params.get("room");
/** Whether this tab created the room (the server decides who is host). */
export const isHostUrl = params.get("host") === "1";
export const playerName = params.get("name") ?? "";
/**
 * This tab's player id for the room, kept in sessionStorage so a refresh
 * or reconnect comes back as the same player.
 */
export const pid: string | null = room ? playerIdFor(room) : null;
