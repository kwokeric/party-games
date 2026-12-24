## 🎈 party-games

**[Play it live →](https://party-games.ericc-kwok.workers.dev/)**

Real-time multiplayer party games that run in the browser. One person
hosts a room on their phone, shares a four-letter code, and everyone else
joins from their own phones. There's no app to download and no account to
make.

<p>
  <img src="screenshots/homepage.png" alt="Home screen with the join form and list of games" width="220" />
</p>

### The games

<table>
  <tr>
    <td align="center" width="33%">
      <img src="screenshots/guess-the-size.png" alt="Guess the Size: resizing a goliath frog next to headphones" width="220" /><br />
      <b>Guess the Size</b> · 1+ players<br />
      Drag an object until you think it matches its real-world size next to another object. Closest guess wins.
    </td>
    <td align="center" width="33%">
      <img src="screenshots/match-the-color.png" alt="Match the Color: hue, saturation and brightness sliders under a chameleon" width="220" /><br />
      <b>Match the Color</b> · 1+ players<br />
      Blend your chameleon into the background color before time runs out. Closest match wins.
    </td>
    <td align="center" width="33%">
      <img src="screenshots/hues-and-clues.png" alt="Hues and Clues: the color grid with other players' guess pins" width="220" /><br />
      <b>Hues and Clues</b> · 3-8 players<br />
      One player picks a secret color on the grid and gives a one-word clue. Everyone else tries to pinpoint it.
    </td>
  </tr>
  <tr>
    <td align="center" width="33%">
      <img src="screenshots/telestrations.png" alt="Telestrations: guessing what a drawing of a house shows" width="220" /><br />
      <b>Telestrations</b> · 4-8 players<br />
      Draw a prompt, guess the next player's drawing, and watch the chain drift all the way around the table.
    </td>
    <td align="center" width="33%">
      <img src="screenshots/secret-hitler.png" alt="Secret Hitler: a revealed Fascist role card showing a teammate" width="220" /><br />
      <b>Secret Hitler</b> · 5-10 players<br />
      A hidden-role game of political betrayal. Your phone privately shows your role; the rest happens out loud.
    </td>
    <td align="center" width="33%">
      <img src="screenshots/imposter.png" alt="Imposter: a revealed word card reading Bacon" width="220" /><br />
      <b>Imposter</b> · 3-12 players<br />
      Everyone gets the same secret word except the imposter. Give one-word clues in person, then vote on who's faking it. With two or three imposters, keep voting until they're all caught.
    </td>
  </tr>
  <tr>
    <td align="center" width="33%">
      <img src="screenshots/clue-crew.png" alt="Clue Crew: guessing words on a five-by-five board from the clue Voyage" width="220" /><br />
      <b>Clue Crew</b> · 4-10 players<br />
      Two teams race to find their words on a shared board. Each team's clue-giver points the way with one word and a number.
    </td>
    <td width="33%"></td>
    <td width="33%"></td>
  </tr>
</table>

### Key features

- **Real-time multiplayer.** Every room is its own Cloudflare Durable Object,
  holding the game state and a WebSocket to each phone. The server runs the
  rules and decides every outcome; the phones only show it.
- **Private information stays private.** Hidden roles, secret words and
  other players' drawings go only to the phone that should see them, never
  to the whole room.
- **Built for flaky phone connections.** A refreshed or dropped phone
  reconnects as the same player and picks up where it left off. Rooms save
  their state, so a game survives every phone being locked at once. A
  heartbeat spots connections that died silently, and a player who blinks
  offline in the lobby keeps their seat.
- **Timers everyone agrees on.** Countdowns run on the server's clock, so a
  phone with the wrong time still hits zero with everyone else, and a round
  never hangs if the server's alarm runs late.
- **Phone-first design.** Touch drag-to-resize, color sliders, a zoomable
  color grid and a drawing canvas, all built for one-handed play on a phone.
- **A shared game framework.** All seven games share one lobby, connection
  layer and server base, so a new game only needs its own rules and screens.

### Built with

TypeScript · React · Vite · Cloudflare Workers · Durable Objects ·
[PartyServer](https://www.npmjs.com/package/partyserver)
