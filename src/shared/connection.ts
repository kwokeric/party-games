// The realtime connection every game uses: one WebSocket to the game's
// room that keeps itself alive. Phones drop sockets all the time (screen
// lock, switching apps, wifi to cellular), so this:
//
// - reconnects automatically with backoff whenever the socket closes;
// - reconnects right away when the page becomes visible again or the
//   network comes back, instead of waiting out the backoff;
// - sends a heartbeat, because a phone waking from sleep often holds a
//   socket that looks open but is dead and never fires "close";
// - shows a small banner while it's connecting or reconnecting.
//
// The server replays the current game state on every connect, so each
// game's message handler doubles as its "catch up after reconnect" path.
// Pages use it through useGameConnection.

const HEARTBEAT_MS = 15_000;
const PONG_TIMEOUT_MS = 5_000;
// Back from the background after this long, redial instead of checking.
const REDIAL_AFTER_HIDDEN_MS = 15_000;
const BACKOFF_MS = [500, 1000, 2000, 3000, 5000];
// Don't flash the banner for drops that recover almost instantly.
const BANNER_DELAY_MS = 1200;
// After this many failed attempts in a row, the banner offers a manual retry.
const ATTEMPTS_BEFORE_RETRY_BUTTON = 4;
const MAX_QUEUED = 50;
// After a countdown hits zero, nudge the server at these delays (ms). The
// server ignores a nudge before its deadline and handles each deadline
// once, so the repeats only matter if the first one arrived a hair early.
const TIME_UP_NUDGES_MS = [0, 1500, 4000];

export type ConnectionStatus = "connecting" | "connected" | "reconnecting";

// Server clock minus this device's clock. Phone clocks can be off by
// seconds, and every round deadline comes from the server.
let clockOffsetMs = 0;

/**
 * The current time on the server's clock. Use this instead of Date.now()
 * whenever comparing against a deadline (`endsAt`) the server sent.
 */
export function serverNow() {
  return Date.now() + clockOffsetMs;
}

function randomId() {
  // crypto.randomUUID only exists on newer browsers (iOS 15.4+) and only on
  // https or localhost, so phones on an older OS or a LAN http:// address
  // need the fallbacks. Calling it unguarded crashed the whole page.
  try {
    if (crypto.randomUUID) return crypto.randomUUID();
  } catch {}
  try {
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  } catch {}
  return Date.now().toString(36) + Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2);
}

/**
 * This tab's player id for a room. Kept in sessionStorage, so a refresh or
 * a reconnect comes back as the SAME player (the server re-attaches the id
 * to the new connection), while a different tab joins as someone new.
 */
export function playerIdFor(room: string) {
  const key = `pg:pid:${room}`;
  try {
    let pid = sessionStorage.getItem(key);
    if (!pid) {
      pid = randomId();
      sessionStorage.setItem(key, pid);
    }
    return pid;
  } catch {
    return randomId();
  }
}

export type ConnectOptions = {
  party: string;
  room: string;
  /** Query parameters for the server; empty values are left out. */
  params?: Record<string, string>;
  onMessage: (data: any) => void;
  onStatus?: (status: ConnectionStatus) => void;
};

export type Connection = {
  /**
   * Messages sent while disconnected are queued and delivered as soon as
   * the socket reopens, so a tap during a brief drop isn't silently lost
   * while the screen has already moved on. The server checks every message
   * against the current phase, so one that's gone stale by then is simply
   * ignored.
   */
  send: (data: string) => void;
  /**
   * Call when a countdown to the server deadline `endsAt` reaches zero
   * (calling it again for the same deadline is a no-op). The server's own
   * alarm normally ends the round, but alarms can run late; this makes
   * sure the game moves on as soon as the deadline has really passed.
   */
  timeUp: (endsAt: number) => void;
  /** Closes the connection for good: no more reconnects, timers or banner. */
  close: () => void;
};

/** Opens a self-healing connection to `/parties/<party>/<room>`. */
export function connectGame({ party, room, params = {}, onMessage, onStatus }: ConnectOptions): Connection {
  const protocol = location.protocol === "https:" ? "wss:" : "ws:";
  const query = new URLSearchParams(Object.entries(params).filter(([, v]) => v)).toString();
  const url = `${protocol}//${location.host}/parties/${party}/${room}${query ? `?${query}` : ""}`;

  let ws: WebSocket | null = null;
  let everConnected = false;
  let failedAttempts = 0;
  let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  let heartbeatTimer: ReturnType<typeof setInterval> | null = null;
  let pongTimer: ReturnType<typeof setTimeout> | null = null;
  let outbox: string[] = [];
  let closed = false;

  const banner = createBanner(() => reconnectNow());

  function setStatus(status: ConnectionStatus) {
    onStatus?.(status);
    if (status === "connected") {
      banner.hide();
    } else {
      banner.show(status === "connecting" ? "Connecting…" : "Reconnecting…", failedAttempts >= ATTEMPTS_BEFORE_RETRY_BUTTON);
    }
  }

  function open() {
    if (closed) return;
    if (reconnectTimer) clearTimeout(reconnectTimer);
    reconnectTimer = null;
    setStatus(everConnected ? "reconnecting" : "connecting");

    let socket: WebSocket;
    try {
      socket = new WebSocket(url);
    } catch {
      scheduleReconnect();
      return;
    }
    ws = socket;

    socket.addEventListener("open", () => {
      if (ws !== socket) return;
      everConnected = true;
      failedAttempts = 0;
      setStatus("connected");
      startHeartbeat();
      const pending = outbox;
      outbox = [];
      for (const data of pending) socket.send(data);
    });

    socket.addEventListener("message", (event) => {
      if (ws !== socket) return;
      // Any traffic proves the socket is alive.
      if (pongTimer) clearTimeout(pongTimer);
      pongTimer = null;
      if (event.data === "pong") return;
      // The server checking on a quiet connection. This answers from the
      // message handler, which still runs in a background tab whose timers
      // (and so the heartbeat) are throttled.
      if (event.data === "ping") {
        try {
          socket.send("pong");
        } catch {}
        return;
      }
      let data;
      try {
        data = JSON.parse(event.data);
      } catch {
        return;
      }
      // The first message on every connection. Network delay makes this
      // run a little behind the server, which only means a countdown hits
      // zero a moment after the real deadline, never before it.
      if (data.type === "clock") {
        if (typeof data.now === "number") clockOffsetMs = data.now - Date.now();
        return;
      }
      onMessage(data);
    });

    // "error" is always followed by "close", so close handles both.
    socket.addEventListener("close", () => {
      if (ws !== socket) return;
      ws = null;
      stopHeartbeat();
      failedAttempts++;
      setStatus("reconnecting");
      scheduleReconnect();
    });
  }

  function scheduleReconnect() {
    if (reconnectTimer) return;
    const delay = BACKOFF_MS[Math.min(failedAttempts, BACKOFF_MS.length - 1)];
    reconnectTimer = setTimeout(() => {
      reconnectTimer = null;
      open();
    }, delay);
  }

  // Drops whatever socket we have (even one that claims to be open) and
  // dials again immediately.
  function reconnectNow() {
    const old = ws;
    ws = null;
    stopHeartbeat();
    if (old) {
      try {
        old.close();
      } catch {}
    }
    open();
  }

  // Sends a ping and gives the server a few seconds to answer. No answer
  // means the socket is dead even if the browser hasn't noticed yet.
  function checkAlive() {
    if (!ws || ws.readyState !== WebSocket.OPEN) return;
    if (pongTimer) return;
    try {
      ws.send("ping");
    } catch {
      reconnectNow();
      return;
    }
    pongTimer = setTimeout(() => {
      pongTimer = null;
      reconnectNow();
    }, PONG_TIMEOUT_MS);
  }

  function startHeartbeat() {
    stopHeartbeat();
    heartbeatTimer = setInterval(checkAlive, HEARTBEAT_MS);
  }

  function stopHeartbeat() {
    if (heartbeatTimer) clearInterval(heartbeatTimer);
    if (pongTimer) clearTimeout(pongTimer);
    heartbeatTimer = null;
    pongTimer = null;
  }

  // Coming back to the tab (unlocking the phone, switching back from
  // another app) or getting the network back: don't wait for the backoff
  // timer or the next heartbeat. After a while in the background, or on a
  // network change, the socket is almost always dead even when it claims
  // to be open, so dial a fresh one rather than spend PONG_TIMEOUT_MS
  // finding that out. The server moves the seat to the new connection.
  let hiddenAt = document.visibilityState === "hidden" ? Date.now() : 0;
  function wake(fresh = false) {
    if (document.visibilityState === "hidden") {
      if (!hiddenAt) hiddenAt = Date.now();
      return;
    }
    if (hiddenAt && Date.now() - hiddenAt >= REDIAL_AFTER_HIDDEN_MS) fresh = true;
    hiddenAt = 0;
    if (ws && ws.readyState === WebSocket.CONNECTING) return;
    if (ws && ws.readyState === WebSocket.OPEN && !fresh) {
      checkAlive();
      return;
    }
    failedAttempts = 0;
    reconnectNow();
  }
  const onVisibility = () => wake();
  const onOnline = () => wake(true);
  function onPageShow(event: PageTransitionEvent) {
    if (event.persisted) wake(true);
  }
  // The page is going away (tab closed, back to the home page, reload):
  // tell the server, so a host who left hands the role on. A reload comes
  // straight back and keeps everything; see party/game-server.ts.
  // A socket message sent while the page unloads often never gets out, so
  // it goes as a beacon too, which browsers deliver even then.
  const leaveUrl = params.pid
    ? `${location.protocol}//${location.host}/parties/${party}/${room}/leave?pid=${encodeURIComponent(params.pid)}`
    : null;
  function onPageHide() {
    if (ws && ws.readyState === WebSocket.OPEN) {
      try {
        ws.send("leave");
      } catch {}
    }
    if (leaveUrl) {
      try {
        navigator.sendBeacon(leaveUrl);
      } catch {}
    }
  }
  document.addEventListener("visibilitychange", onVisibility);
  window.addEventListener("online", onOnline);
  window.addEventListener("focus", onVisibility);
  window.addEventListener("pageshow", onPageShow);
  window.addEventListener("pagehide", onPageHide);

  open();

  let timeUpDeadline = 0;
  let timeUpTimers: ReturnType<typeof setTimeout>[] = [];

  function send(data: string) {
    if (ws && ws.readyState === WebSocket.OPEN) {
      try {
        ws.send(data);
        return;
      } catch {}
    }
    outbox.push(data);
    // A long outage shouldn't pile up an unbounded backlog (Telestrations
    // sends a draft after every stroke); the newest messages matter most.
    if (outbox.length > MAX_QUEUED) outbox = outbox.slice(-MAX_QUEUED);
  }

  return {
    send,

    timeUp(endsAt) {
      if (!endsAt || endsAt === timeUpDeadline) return;
      timeUpDeadline = endsAt;
      for (const t of timeUpTimers) clearTimeout(t);
      timeUpTimers = TIME_UP_NUDGES_MS.map((delay) => setTimeout(() => send("time-up"), delay));
    },

    close() {
      if (closed) return;
      closed = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      for (const t of timeUpTimers) clearTimeout(t);
      stopHeartbeat();
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("online", onOnline);
      window.removeEventListener("focus", onVisibility);
      window.removeEventListener("pageshow", onPageShow);
      window.removeEventListener("pagehide", onPageHide);
      const old = ws;
      ws = null;
      outbox = [];
      if (old) {
        try {
          old.close();
        } catch {}
      }
      banner.remove();
    },
  };
}

// The "Reconnecting…" banner, added to the page the first time it's needed.
function createBanner(onRetry: () => void) {
  let el: HTMLDivElement | null = null;
  let textEl: HTMLSpanElement | null = null;
  let retryBtn: HTMLButtonElement | null = null;
  let showTimer: ReturnType<typeof setTimeout> | null = null;

  function ensure() {
    if (el) return { el, textEl: textEl!, retryBtn: retryBtn! };
    el = document.createElement("div");
    el.className = "conn-banner";
    el.setAttribute("role", "status");
    el.setAttribute("aria-live", "polite");
    el.hidden = true;
    const spinner = document.createElement("span");
    spinner.className = "conn-banner-spinner";
    spinner.setAttribute("aria-hidden", "true");
    textEl = document.createElement("span");
    retryBtn = document.createElement("button");
    retryBtn.type = "button";
    retryBtn.className = "conn-banner-retry";
    retryBtn.textContent = "Retry now";
    retryBtn.hidden = true;
    retryBtn.addEventListener("click", onRetry);
    for (const child of [spinner, textEl, retryBtn]) el.appendChild(child);
    document.body.appendChild(el);
    return { el, textEl, retryBtn };
  }

  function hide() {
    if (showTimer) clearTimeout(showTimer);
    showTimer = null;
    if (el) el.hidden = true;
  }

  return {
    show(text: string, offerRetry: boolean) {
      const parts = ensure();
      parts.textEl.textContent = offerRetry ? "Can't reach the game. Still trying…" : text;
      parts.retryBtn.hidden = !offerRetry;
      if (!parts.el.hidden || showTimer) return;
      showTimer = setTimeout(() => {
        showTimer = null;
        parts.el.hidden = false;
      }, BANNER_DELAY_MS);
    },
    hide,
    remove() {
      hide();
      el?.remove();
      el = null;
    },
  };
}
