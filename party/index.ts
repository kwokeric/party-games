import { routePartykitRequest } from "partyserver";
import Lobby from "./lobby";
import GuessTheSize from "./games/guess-the-size";
import MatchTheColor from "./games/match-the-color";
import SecretHitler from "./games/secret-hitler";
import Telestrations from "./games/telestrations";
import HuesAndClues from "./games/hues-and-clues";
import Imposter from "./games/imposter";
import ClueCrew from "./games/clue-crew";
import Eyeball from "./games/eyeball";

export { Lobby, GuessTheSize, MatchTheColor, SecretHitler, Telestrations, HuesAndClues, Imposter, ClueCrew, Eyeball };

// Requests for files under public/ are served directly as static assets
// (configured via wrangler.jsonc `assets`) and never reach this handler.
// Everything else — /parties/:server/:room — is routed to the matching
// Durable Object below.
export default {
  async fetch(request, env) {
    return (
      (await routePartykitRequest(request, env)) ||
      new Response("Not found", { status: 404 })
    );
  },
} satisfies ExportedHandler<Env>;
