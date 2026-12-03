import { useEffect, useState } from "react";

// SVG markup fetched once per URL and shared by every component that shows
// it. Pages inline the markup (rather than using <img src>) so the drawing's
// `currentColor` picks up the CSS color of whatever it sits in.
const loaded = new Map<string, string>();
const pending = new Map<string, Promise<string>>();

function load(url: string): Promise<string> {
  let promise = pending.get(url);
  if (!promise) {
    promise = fetch(url)
      .then((res) => res.text())
      .then((text) => {
        loaded.set(url, text);
        return text;
      });
    pending.set(url, promise);
  }
  return promise;
}

/** The SVG markup at `url`, or null until it has loaded. */
export function useSvgText(url: string): string | null {
  const [text, setText] = useState<{ url: string; text: string } | null>(() => {
    const cached = loaded.get(url);
    return cached === undefined ? null : { url, text: cached };
  });

  useEffect(() => {
    let cancelled = false;
    load(url).then((t) => {
      if (!cancelled) setText({ url, text: t });
    });
    return () => {
      cancelled = true;
    };
  }, [url]);

  if (text?.url === url) return text.text;
  return loaded.get(url) ?? null;
}
