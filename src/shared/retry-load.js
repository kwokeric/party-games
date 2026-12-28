// Reloads the page when one of its files fails to load, instead of leaving
// it blank. Right after a deploy, a page can briefly point to files that
// aren't being served yet. vite.config.ts puts this inline at the top of
// every built page: it can't be a file of its own, which could fail too.
(function () {
  var KEY = "retry-load";
  // Seconds before each new try, about a minute in all.
  var WAITS = [1, 2, 3, 5, 8, 12, 15, 15];
  var failed = false;

  function say(text, button) {
    var root = document.getElementById("root");
    // Never over a page that did start (when only its styles are missing).
    if (!root || root.childNodes.length) return;
    var box = document.createElement("div");
    box.setAttribute("role", "status");
    box.style.cssText = "padding:35vh 24px 0;text-align:center;font:16px/1.5 system-ui,sans-serif;color:#1f1d1a";
    box.textContent = text;
    if (button) {
      var again = document.createElement("button");
      again.type = "button";
      again.textContent = "Try again";
      again.style.cssText = "display:block;margin:16px auto;padding:12px 24px;font:inherit;font-weight:700;cursor:pointer";
      again.onclick = function () {
        location.reload();
      };
      box.appendChild(again);
    }
    root.appendChild(box);
  }

  function whenParsed(run) {
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", run);
    else run();
  }

  function retry() {
    var tries;
    try {
      tries = Number(sessionStorage.getItem(KEY)) || 0;
      if (tries < WAITS.length) sessionStorage.setItem(KEY, String(tries + 1));
      else sessionStorage.removeItem(KEY);
    } catch {
      // Without a count this could reload forever, so leave it to a tap.
      tries = WAITS.length;
    }
    whenParsed(function () {
      if (tries >= WAITS.length) return say("The page couldn't load.", true);
      say("Still loading…");
      setTimeout(function () {
        // Reloading offline would only bring up the browser's error page.
        if (navigator.onLine) location.reload();
        else addEventListener("online", function () { location.reload(); });
      }, WAITS[tries] * 1000);
    });
  }

  // Failed files don't bubble, so this listens on the way down.
  addEventListener(
    "error",
    function (e) {
      var el = e.target;
      var ours = el instanceof HTMLScriptElement || (el instanceof HTMLLinkElement && /stylesheet|modulepreload/.test(el.rel));
      if (!ours || failed) return;
      failed = true;
      retry();
    },
    true,
  );

  addEventListener("load", function () {
    if (failed) return;
    try {
      sessionStorage.removeItem(KEY);
    } catch {
      // Nothing was counted.
    }
  });
})();
