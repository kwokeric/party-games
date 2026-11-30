import { setupLobby, renderLobbyPlayers } from "/shared/lobby.js";
import { avatarEl as playAvatarEl, rankEl, renderPodium } from "/shared/play.js";
import { connectGame, playerIdFor, serverNow } from "/shared/connection.js";

const params = new URLSearchParams(location.search);
const room = params.get("room");
const isHostUrl = params.get("host") === "1";
const playerName = params.get("name") ?? "";

// Minted once per room and kept in sessionStorage, so refreshing this tab
// reconnects as the SAME player (the server re-attaches this id to the new
// connection) instead of creating a new one with no game progress. A
// brand-new tab has no copy of this room's storage, so it still joins as
// a new player, same as before.
const pid = room ? playerIdFor(room) : null;

const el = (id) => document.getElementById(id);

setupLobby("match-the-color");

const lobbyView = el("lobby-view");
const playingView = el("playing-view");
const revealView = el("reveal-view");
const finalView = el("final-view");
const backBtn = el("back-btn");
const lobbyRoomCodeEl = el("lobby-room-code");
const copyCodeBtn = el("copy-code-btn");
const lobbyPlayerListEl = el("lobby-player-list");
const startBtn = el("start-btn");
const readyBtn = el("ready-btn");
const lobbyWaitingEl = el("lobby-waiting");
const lobbySettingsPanel = el("lobby-settings-panel");
const lobbySettingsSummary = el("lobby-settings-summary");
const roundsVal = el("rounds-val");
const roundsMinusBtn = el("rounds-minus-btn");
const roundsPlusBtn = el("rounds-plus-btn");
const durationDropdown = el("duration-dropdown");
const durationChip = el("duration-chip");
const durationChipText = el("duration-chip-text");
const durationPopover = el("duration-popover");

const playingBackBtn = el("playing-back-btn");
const playingRoomCodeEl = el("playing-room-code");
const playingRoundLabelEl = el("playing-round-label");
const playingLockedLabelEl = el("playing-locked-label");
const playingRoundTrackEl = el("playing-round-track");
const playingConnectionDotEl = el("playing-connection-dot");
const playingConnectionTextEl = el("playing-connection-text");
const countdownRing = el("countdown-ring");
const countdownNum = el("countdown-num");
const playingStage = el("playing-stage");
const walkerEl = document.querySelector(".walker");
const walkerChameleon = el("walker-chameleon");
const hueSlider = el("hue-slider");
const satSlider = el("sat-slider");
const briSlider = el("bri-slider");
const hueVal = el("hue-val");
const satVal = el("sat-val");
const briVal = el("bri-val");
const lockBtn = el("lock-btn");
const lockNote = el("lock-note");

const revealBackBtn = el("reveal-back-btn");
const revealRoomCodeEl = el("reveal-room-code");
const revealConnectionDotEl = el("reveal-connection-dot");
const revealConnectionTextEl = el("reveal-connection-text");
const revealRoundLabelEl = el("reveal-round-label");
const revealReadyLabelEl = el("reveal-ready-label");
const revealRoundTrackEl = el("reveal-round-track");
const revealStageEl = el("reveal-stage");
const revealLineupEl = el("reveal-lineup");
const revealSummary = el("reveal-summary");
const revealNextLabelEl = el("reveal-next-label");
const resultsList = el("results-list");
const revealReadyBtn = el("reveal-ready-btn");

const finalBackBtn = el("final-back-btn");
const finalRoomCodeEl = el("final-room-code");
const finalWinnerNameEl = el("final-winner-name");
const finalStatusSubEl = el("final-status-sub");
const finalWinnerScoreEl = el("final-winner-score");
const finalPodiumEl = el("final-podium");
const finalStandingsListEl = el("final-standings-list");
const finalLeaveBtn = el("final-leave-btn");
const finalPlayAgainBtn = el("final-play-again-btn");

lobbyRoomCodeEl.textContent = room ?? "(none)";
playingRoomCodeEl.textContent = room ?? "(none)";
revealRoomCodeEl.textContent = room ?? "(none)";
finalRoomCodeEl.textContent = room ?? "(none)";

const START_COLOR = { h: 125, s: 65, b: 70 };

const MIN_ROUNDS = 3;
const MAX_ROUNDS_LIMIT = 20;
const MIN_ROUND_DURATION_MS = 5000;
const MAX_ROUND_DURATION_MS = 30000;
const ROUND_STEP = 1;
const DURATION_STEP_MS = 5000;

let myId = null;
let players = [];
let phase = "lobby";
let target = null; // { name, h, s, b }
let roundEndsAt = 0;
let roundDurationMs = 10000;
let playingRoundNumber = 0;
let playingMaxRounds = 0;
let locked = false;
let countdownTimer = null;
let settings = { maxRounds: 5, roundDurationMs: 15000 };
let lastPulseSecond = null;

function hsbToRgb(h, s, b) {
  const sat = s / 100;
  const bri = b / 100;
  const k = (n) => (n + h / 60) % 6;
  const f = (n) => bri - bri * sat * Math.max(0, Math.min(k(n), 4 - k(n), 1));
  return [Math.round(f(5) * 255), Math.round(f(3) * 255), Math.round(f(1) * 255)];
}

function rgbCss([r, g, b]) {
  return `rgb(${r}, ${g}, ${b})`;
}

function showView(view) {
  lobbyView.hidden = view !== "lobby";
  playingView.hidden = view !== "playing";
  revealView.hidden = view !== "reveal";
  finalView.hidden = view !== "final";
}

const READY_CHECK_SVG =
  '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>';

// Ready dots live inside per-row elements (results-list, final-standings-list)
// tagged with data-player-id, so a "players" update can flip them live without
// rebuilding the whole list (which would also wipe the match/score columns).
function updateReadyDots() {
  for (const p of players) {
    for (const list of [resultsList, finalStandingsListEl]) {
      const dot = list.querySelector(`[data-player-id="${p.id}"] .status-dot`);
      if (dot) dot.classList.toggle("on", Boolean(p.ready));
    }
  }
}

function renderRoundTrack(container, roundNumber, maxRounds) {
  container.innerHTML = "";
  for (let i = 1; i <= maxRounds; i++) {
    const span = document.createElement("span");
    if (i <= roundNumber) span.classList.add("done");
    container.appendChild(span);
  }
}

// A player's avatar tile, colored by their place in the player list so it
// matches the lobby.
function avatarEl(id, name) {
  return playAvatarEl(name, players.findIndex((p) => p.id === id));
}

function isHost() {
  return players.find((p) => p.id === myId)?.isHost ?? false;
}

function renderPlayers() {
  renderLobbyPlayers(lobbyPlayerListEl, players, { myId });

  if (phase === "lobby") {
    const amHost = isHost();
    startBtn.hidden = !amHost;
    readyBtn.hidden = amHost;
    lobbyWaitingEl.hidden = amHost;
    if (!amHost) {
      const host = players.find((p) => p.isHost);
      lobbyWaitingEl.textContent = `Waiting for ${host?.name ?? "the host"} to start the round`;
      const me = players.find((p) => p.id === myId);
      readyBtn.textContent = me?.ready ? "Not ready" : "Ready up";
      readyBtn.classList.toggle("is-ready", Boolean(me?.ready));
    }
    renderSettings(amHost);
  }

  if (phase === "playing") {
    const lockedCount = players.filter((p) => p.locked).length;
    playingRoundLabelEl.textContent = playingMaxRounds ? `Round ${playingRoundNumber} of ${playingMaxRounds}` : "";
    const lockedCountEl = document.createElement("b");
    lockedCountEl.textContent = `${lockedCount} of ${players.length}`;
    playingLockedLabelEl.replaceChildren(lockedCountEl, " locked in");
  }

  if (phase === "reveal") {
    const me = players.find((p) => p.id === myId);
    revealReadyBtn.disabled = Boolean(me?.ready);
    revealReadyBtn.textContent = me?.ready ? "Waiting…" : "Ready";
    const readyCount = players.filter((p) => p.ready).length;
    revealReadyLabelEl.textContent = `${readyCount} of ${players.length} ready`;
  }

  if (phase === "final") {
    const me = players.find((p) => p.id === myId);
    finalPlayAgainBtn.disabled = Boolean(me?.ready);
    finalPlayAgainBtn.textContent = me?.ready ? "Waiting…" : "Play again";
  }

  updateReadyDots();
}

function formatDuration(ms) {
  return ms === null ? "No limit" : `${ms / 1000}s`;
}

// Populated once — the option list itself never changes, only which one is
// marked selected.
for (let ms = MIN_ROUND_DURATION_MS; ms <= MAX_ROUND_DURATION_MS; ms += DURATION_STEP_MS) {
  const opt = document.createElement("button");
  opt.type = "button";
  opt.className = "lobby-dropdown-option";
  opt.dataset.ms = String(ms);
  opt.textContent = formatDuration(ms);
  durationPopover.appendChild(opt);
}
durationPopover.appendChild(Object.assign(document.createElement("div"), { className: "lobby-dropdown-divider" }));
const noLimitOpt = document.createElement("button");
noLimitOpt.type = "button";
noLimitOpt.className = "lobby-dropdown-option is-untimed";
noLimitOpt.dataset.ms = "";
noLimitOpt.textContent = "No limit";
durationPopover.appendChild(noLimitOpt);

function closeDurationDropdown() {
  durationChip.classList.remove("is-open");
  durationChip.setAttribute("aria-expanded", "false");
  durationPopover.hidden = true;
}

durationChip.addEventListener("click", () => {
  const willOpen = durationPopover.hidden;
  durationChip.classList.toggle("is-open", willOpen);
  durationChip.setAttribute("aria-expanded", String(willOpen));
  durationPopover.hidden = !willOpen;
});

durationPopover.addEventListener("click", (event) => {
  const option = event.target.closest(".lobby-dropdown-option");
  if (!option) return;
  const roundDurationMs = option.dataset.ms === "" ? null : Number(option.dataset.ms);
  closeDurationDropdown();
  sendSettings({ ...settings, roundDurationMs });
});

document.addEventListener("click", (event) => {
  if (!durationDropdown.contains(event.target)) closeDurationDropdown();
});

function renderSettings(amHost) {
  lobbySettingsPanel.hidden = !amHost;
  lobbySettingsSummary.hidden = amHost;

  roundsVal.textContent = String(settings.maxRounds);
  durationChipText.textContent = formatDuration(settings.roundDurationMs);
  roundsMinusBtn.disabled = settings.maxRounds <= MIN_ROUNDS;
  roundsPlusBtn.disabled = settings.maxRounds >= MAX_ROUNDS_LIMIT;

  for (const opt of durationPopover.querySelectorAll(".lobby-dropdown-option")) {
    const ms = opt.dataset.ms === "" ? null : Number(opt.dataset.ms);
    opt.classList.toggle("is-selected", ms === settings.roundDurationMs);
  }

  if (!amHost) {
    lobbySettingsSummary.textContent = `${settings.maxRounds} rounds · ${formatDuration(settings.roundDurationMs)} per round`;
  }
}

function sendSettings(next) {
  settings = next;
  renderSettings(true);
  socket?.send(
    JSON.stringify({ type: "settings", maxRounds: settings.maxRounds, roundDurationMs: settings.roundDurationMs })
  );
}

roundsMinusBtn.addEventListener("click", () => {
  sendSettings({ ...settings, maxRounds: Math.max(MIN_ROUNDS, settings.maxRounds - ROUND_STEP) });
});
roundsPlusBtn.addEventListener("click", () => {
  sendSettings({ ...settings, maxRounds: Math.min(MAX_ROUNDS_LIMIT, settings.maxRounds + ROUND_STEP) });
});

// The chameleon is drawn in three shades of the one target color: light for
// the body/tail, medium for the neck and the pair of legs nearer the
// viewer, dark for the head and the farther pair of legs. The medium shade
// is the one players are actually dialing in on the sliders — light/dark
// stay close in brightness to it (rather than the wide swing a photoreal
// chameleon would have) so the "same color, different shading" read stays
// obvious instead of looking like three different targets.
const CHAMELEON_SHADE_SPREAD = 6;

function chameleonShades(h, s, b) {
  const clamp = (v) => Math.max(0, Math.min(100, v));
  return {
    light: rgbCss(hsbToRgb(h, s, clamp(b + CHAMELEON_SHADE_SPREAD))),
    medium: rgbCss(hsbToRgb(h, s, b)),
    dark: rgbCss(hsbToRgb(h, s, clamp(b - CHAMELEON_SHADE_SPREAD))),
  };
}

// Side profile, used while the chameleon is pacing during the guess.
// Adapted from chameleon.svg (hand-drawn: right-triangle body/neck/head,
// thick-stroke bent legs, a curled tail) — fills are swapped from fixed
// hexes to the three shade variables, and legs are split into a near/far
// pair per shade. Diagonal leg pairs share a swing class so they read as a
// natural gait (see .cham-swing-a/b in game.css).
const WALK_POSE_MARKUP = `
  <path fill="var(--c-light)" d="M570,470C485,470,395,430,355,445C275,475,250,535,278,592C306,649,374,657,424,620C465,589,462,535,423,511C388,489,347,508,339,542C332,571,352,594,375,595C396,596,408,580,402,565C398,554,386,551,379,558C373,564,377,573,384,573C389,573,392,569,391,565C391,562,388,560,386,562C383,564,384,568,386,568C389,568,390,565,388,563C386,561,383,563,384,565C384,567,386,568,388,567C390,565,389,562,387,562C383,562,381,567,384,571C390,577,400,572,400,564C400,552,387,545,377,551C362,560,365,579,379,584C398,591,416,574,413,553C409,525,379,511,356,525C328,542,333,584,364,599C399,616,437,591,437,554C437,514,402,488,367,496C326,506,304,548,319,586C338,635,397,645,439,617C493,581,500,518,470,485C447,460,413,452,382,456C429,438,494,439,570,458Z"/>
  <g transform="translate(600 470)"><g class="cham-swing-a"><path fill="none" stroke="var(--c-dark)" stroke-width="34" stroke-linecap="round" stroke-linejoin="round" d="M0,0L-70,92L-42,142"/><circle fill="var(--c-dark)" cx="0" cy="0" r="20"/></g></g>
  <g transform="translate(760 470)"><g class="cham-swing-b"><path fill="none" stroke="var(--c-dark)" stroke-width="34" stroke-linecap="round" stroke-linejoin="round" d="M0,0L45,98L68,150"/><circle fill="var(--c-dark)" cx="0" cy="0" r="20"/></g></g>
  <g transform="translate(900 445)"><g class="cham-swing-b"><path fill="none" stroke="var(--c-medium)" stroke-width="34" stroke-linecap="round" stroke-linejoin="round" d="M0,0L-58,78L-83,121"/><circle fill="var(--c-medium)" cx="0" cy="0" r="20"/></g></g>
  <g transform="translate(965 445)"><g class="cham-swing-a"><path fill="none" stroke="var(--c-medium)" stroke-width="34" stroke-linecap="round" stroke-linejoin="round" d="M0,0L55,96L82,143"/><circle fill="var(--c-medium)" cx="0" cy="0" r="20"/></g></g>
  <path fill="var(--c-light)" d="M535,470L965,470L965,245Z"/>
  <path fill="var(--c-medium)" d="M965,245L965,390L825,390Z"/>
  <circle fill="#fff8dc" cx="1090" cy="275" r="53"/>
  <circle fill="#151515" cx="1110" cy="258" r="18"/>
  <path fill="var(--c-dark)" d="M825,390L825,100L1205,390Z"/>
  <circle fill="#fff8dc" cx="955" cy="255" r="65"/>
  <circle fill="#151515" cx="975" cy="235" r="22"/>
`;

walkerChameleon.innerHTML = WALK_POSE_MARKUP;

// Lobby preview: a static sample color, with the chameleon set to nearly
// the same shade as the stage — showing what a good match looks like
// before anyone's even picked up a slider.
const lobbyPreviewChameleon = el("lobby-preview-chameleon");
if (lobbyPreviewChameleon) {
  lobbyPreviewChameleon.innerHTML = WALK_POSE_MARKUP;
  const previewShades = chameleonShades(340, 55, 78);
  lobbyPreviewChameleon.style.setProperty("--c-light", previewShades.light);
  lobbyPreviewChameleon.style.setProperty("--c-medium", previewShades.medium);
  lobbyPreviewChameleon.style.setProperty("--c-dark", previewShades.dark);
}

// The results lineup reuses the same walk-pose art, frozen mid-stride
// (see .lineup-slot in reveal.css, which turns off the leg-swing animation)
// rather than a separate standing pose — one consistent look everywhere.
function chameleonSvg(color) {
  const shades = chameleonShades(color.h, color.s, color.b);
  return `
    <svg class="chameleon-svg" viewBox="0 0 1600 800" style="--c-light:${shades.light};--c-medium:${shades.medium};--c-dark:${shades.dark};">
      ${WALK_POSE_MARKUP}
    </svg>
  `;
}

function updateWalkerColor(h, s, b) {
  const shades = chameleonShades(h, s, b);
  walkerChameleon.style.setProperty("--c-light", shades.light);
  walkerChameleon.style.setProperty("--c-medium", shades.medium);
  walkerChameleon.style.setProperty("--c-dark", shades.dark);
  satSlider.style.setProperty("--hue-pure", rgbCss(hsbToRgb(h, 100, 100)));
  briSlider.style.setProperty("--hue-sat", rgbCss(hsbToRgb(h, s, 100)));
}

function onSliderInput() {
  const h = Number(hueSlider.value);
  const s = Number(satSlider.value);
  const b = Number(briSlider.value);
  hueVal.textContent = `${h}°`;
  satVal.textContent = `${s}%`;
  briVal.textContent = `${b}%`;
  updateWalkerColor(h, s, b);
  if (phase === "playing" && !locked) {
    socket?.send(JSON.stringify({ type: "color", h, s, b }));
  }
}
[hueSlider, satSlider, briSlider].forEach((sliderEl) => sliderEl.addEventListener("input", onSliderInput));

function stopCountdown() {
  if (countdownTimer !== null) {
    clearInterval(countdownTimer);
    countdownTimer = null;
  }
}

function tickCountdown() {
  const remainingMs = Math.max(0, roundEndsAt - serverNow());
  const remainingS = Math.ceil(remainingMs / 1000);
  const urgent = remainingMs > 0 && remainingS <= 5;
  countdownNum.textContent = String(remainingS);
  countdownRing.style.setProperty("--pct", String(Math.round((remainingMs / roundDurationMs) * 100)));
  countdownRing.style.setProperty("--ring-color", urgent ? "#c0392b" : "#1f6feb");

  if (urgent) {
    // Retrigger the pulse only when the displayed second actually changes,
    // instead of looping it on its own clock — keeps the beat locked to the
    // real countdown instead of drifting from it.
    if (remainingS !== lastPulseSecond) {
      lastPulseSecond = remainingS;
      countdownRing.classList.remove("urgent");
      void countdownRing.offsetWidth;
      countdownRing.classList.add("urgent");
    }
  } else {
    lastPulseSecond = null;
    countdownRing.classList.remove("urgent");
  }

  if (remainingMs <= 0) {
    stopCountdown();
    walkerEl.classList.add("is-stopped");
    socket?.timeUp(roundEndsAt);
  }
}

function startPlaying(roundNumber, maxRounds, newTarget, durationMs, endsAt) {
  phase = "playing";
  target = newTarget;
  roundDurationMs = durationMs;
  roundEndsAt = endsAt || 0;
  playingRoundNumber = roundNumber;
  playingMaxRounds = maxRounds;
  locked = false;
  walkerEl.classList.remove("is-stopped");

  renderRoundTrack(playingRoundTrackEl, roundNumber, maxRounds);

  playingStage.style.setProperty("--target-color", rgbCss(hsbToRgb(target.h, target.s, target.b)));

  hueSlider.value = String(START_COLOR.h);
  satSlider.value = String(START_COLOR.s);
  briSlider.value = String(START_COLOR.b);
  [hueSlider, satSlider, briSlider].forEach((sliderEl) => (sliderEl.disabled = false));
  onSliderInput();

  lockBtn.disabled = false;
  lockBtn.textContent = "Lock it in";
  lockNote.hidden = true;

  showView("playing");
  stopCountdown();
  // No timer: the ring just hides and the round waits for everyone to lock
  // in instead (checked server-side), same as a timed round ending early.
  countdownRing.hidden = !roundEndsAt;
  if (roundEndsAt) {
    tickCountdown();
    countdownTimer = setInterval(tickCountdown, 200);
  }
}

function showReveal(roundNumber, maxRounds, revealedTarget, results) {
  phase = "reveal";
  stopCountdown();
  target = revealedTarget;

  revealStageEl.style.setProperty("--target-color", rgbCss(hsbToRgb(target.h, target.s, target.b)));
  revealRoundLabelEl.textContent = `Round ${roundNumber} of ${maxRounds} · Results`;
  revealNextLabelEl.textContent = roundNumber < maxRounds ? `Next: round ${roundNumber + 1}` : "Final results next";
  renderRoundTrack(revealRoundTrackEl, roundNumber, maxRounds);

  const topScore = results.length ? results[0].score : 0;

  revealLineupEl.innerHTML = "";
  results.forEach((r) => {
    const slot = document.createElement("div");
    slot.className =
      "lineup-slot" + (r.id === myId ? " is-you" : "") + (r.score === topScore ? " is-winner" : "");
    slot.innerHTML = chameleonSvg(r);

    const tag = document.createElement("span");
    tag.className = "lineup-tag";
    tag.textContent = r.id === myId ? "You" : r.name;
    slot.appendChild(tag);

    revealLineupEl.appendChild(slot);
  });

  const mineIndex = results.findIndex((r) => r.id === myId);
  if (mineIndex >= 0) {
    const scoreEl = document.createElement("b");
    scoreEl.textContent = `${results[mineIndex].score}%`;
    revealSummary.replaceChildren("Your match ", scoreEl, ` · ${ordinal(mineIndex + 1)} this round`);
  } else {
    revealSummary.textContent = `Target: ${target.name}`;
  }

  resultsList.innerHTML = "";
  results.forEach((r, index) => {
    const swatch = document.createElement("span");
    swatch.className = "mtc-swatch";
    swatch.style.background = rgbCss(hsbToRgb(r.h, r.s, r.b));
    resultsList.appendChild(resultRow(r, index, swatch, `${r.score}%`));
  });

  showView("reveal");
  renderPlayers();
}

function ordinal(n) {
  const suffix = n % 100 >= 11 && n % 100 <= 13 ? "th" : ["th", "st", "nd", "rd"][n % 10] ?? "th";
  return `${n}${suffix}`;
}

// One ranked row in the results / final standings: rank, avatar, name, any
// extra column, the score, then a ready dot that updateReadyDots() flips.
function resultRow(player, index, extra, score) {
  const li = document.createElement("li");
  li.className = "play-row" + (player.id === myId ? " is-you" : "");
  li.dataset.playerId = player.id;

  const nameEl = document.createElement("span");
  nameEl.className = "play-row-name";
  nameEl.textContent = player.name;
  if (player.id === myId) {
    const tag = document.createElement("span");
    tag.className = "you-tag";
    tag.textContent = " (you)";
    nameEl.appendChild(tag);
  }

  const scoreEl = document.createElement("span");
  scoreEl.className = index === 0 ? "play-score top" : "play-score";
  scoreEl.textContent = score;

  const readyDot = document.createElement("span");
  readyDot.className = "status-dot";
  readyDot.innerHTML = READY_CHECK_SVG;

  li.append(rankEl(index + 1), avatarEl(player.id, player.name), nameEl);
  if (extra) li.append(extra);
  li.append(scoreEl, readyDot);
  return li;
}

// One small bar per round (taller = closer match), in the player's color.
function historyEl(standing) {
  const color = avatarEl(standing.id, standing.name).style.background;
  const wrap = document.createElement("span");
  wrap.className = "mtc-history";
  wrap.setAttribute("aria-hidden", "true");
  for (const score of standing.roundScores) {
    const bar = document.createElement("span");
    bar.style.height = `${Math.round(((score ?? 0) / 100) * 22)}px`;
    bar.style.background = color;
    wrap.appendChild(bar);
  }
  return wrap;
}

function showFinal(maxRounds, standings) {
  phase = "final";
  showView("final");

  finalStatusSubEl.textContent = `Game over · ${maxRounds} round${maxRounds === 1 ? "" : "s"}`;

  const winner = standings[0];
  finalWinnerNameEl.textContent = winner?.name ?? "-";
  finalWinnerScoreEl.textContent = winner ? `${winner.avgScore.toFixed(1)}%` : "-";
  renderPodium(
    finalPodiumEl,
    standings.map((st) => ({ ...st, score: `${st.avgScore.toFixed(1)}%` })),
    (entry) => avatarEl(entry.id, entry.name)
  );

  finalStandingsListEl.innerHTML = "";
  standings.forEach((st, index) => {
    finalStandingsListEl.appendChild(resultRow(st, index, historyEl(st), st.avgScore.toFixed(1)));
  });

  renderPlayers();
}

lockBtn.addEventListener("click", () => {
  if (locked) return;
  locked = true;
  [hueSlider, satSlider, briSlider].forEach((sliderEl) => (sliderEl.disabled = true));
  lockBtn.disabled = true;
  lockBtn.textContent = "Locked in";
  lockNote.hidden = false;
  walkerEl.classList.add("is-stopped");
  socket?.send(JSON.stringify({ type: "lock" }));
});

startBtn.addEventListener("click", () => {
  socket.send(JSON.stringify({ type: "start" }));
});
readyBtn.addEventListener("click", () => {
  socket.send(JSON.stringify({ type: "ready" }));
});
revealReadyBtn.addEventListener("click", () => {
  socket.send(JSON.stringify({ type: "ready" }));
});
finalPlayAgainBtn.addEventListener("click", () => {
  socket.send(JSON.stringify({ type: "ready" }));
});
backBtn.addEventListener("click", () => {
  location.href = "/";
});
playingBackBtn.addEventListener("click", () => {
  location.href = "/";
});
revealBackBtn.addEventListener("click", () => {
  location.href = "/";
});
finalBackBtn.addEventListener("click", () => {
  location.href = "/";
});
finalLeaveBtn.addEventListener("click", () => {
  location.href = "/";
});
copyCodeBtn.addEventListener("click", async () => {
  if (!room) return;
  try {
    await navigator.clipboard.writeText(room);
    const original = copyCodeBtn.innerHTML;
    copyCodeBtn.innerHTML =
      '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"></polyline></svg>Copied';
    setTimeout(() => (copyCodeBtn.innerHTML = original), 1200);
  } catch {
    // Clipboard access can fail (permissions, insecure context); the code
    // is already visible on screen, so this is a nice-to-have only.
  }
});

// The stage (round, turn, dealt card…) currently on screen. Every reconnect
// replays the current stage; re-entering it would wipe whatever this player
// was in the middle of (a drawing, a guess, a flipped card), so a replay of
// the stage that's already showing is skipped.
let shownStage = null;

let socket;

if (!room) {
  console.warn("Match the Color loaded without a room code.");
} else {
  socket = connectGame({
    party: "match-the-color",
    room,
    params: { host: isHostUrl ? "1" : "", name: playerName, pid },
    onStatus: (status) => {
      // "connecting" and "reconnecting" both read as disconnected here;
      // the shared banner says which.
      if (status === "connected") {
        playingConnectionDotEl.className = "guess-dot connected";
        playingConnectionTextEl.textContent = "Connected";
        revealConnectionDotEl.className = "guess-dot connected";
        revealConnectionTextEl.textContent = "Connected";
      } else {
        playingConnectionDotEl.className = "guess-dot disconnected";
        playingConnectionTextEl.textContent = "Disconnected";
        revealConnectionDotEl.className = "guess-dot disconnected";
        revealConnectionTextEl.textContent = "Disconnected";
      }
    },
    onMessage: handleMessage,
  });
}

function handleMessage(data) {
  switch (data.type) {
    case "you":
      myId = data.id;
      renderPlayers();
      break;
    case "players":
      players = data.players;
      phase = data.phase;
      if (data.settings) settings = data.settings;
      renderPlayers();
      if (phase === "lobby") {
        shownStage = null;
        showView("lobby");
      }
      break;
    case "round-start": {
      const stage = `${data.roundNumber}|${JSON.stringify(data.target)}|${data.endsAt}`;
      if (stage === shownStage) break;
      shownStage = stage;
      startPlaying(data.roundNumber, data.maxRounds, data.target, data.durationMs, data.endsAt);
      break;
    }
    case "reveal":
      showReveal(data.roundNumber, data.maxRounds, data.target, data.results);
      break;
    case "final":
      shownStage = null;
      showFinal(data.maxRounds, data.standings);
      break;
  }
}
