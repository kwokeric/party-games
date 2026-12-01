import { useEffect, useLayoutEffect, useRef, useState } from "react";

/**
 * Shrinks an element's font until its longest word fits on one line, so a
 * word like "Skateboarding" never breaks mid-word. Attach the returned ref
 * to the element. Refits after every render, and again once web fonts
 * load (Bricolage is wider than the fallback, so text fitted before it
 * loaded can overflow once it swaps in).
 */
export function useFitText<T extends HTMLElement>(maxPx: number, minPx = 14) {
  const ref = useRef<T>(null);
  const [, setFontsLoaded] = useState(false);

  useEffect(() => {
    let cancelled = false;
    document.fonts?.ready.then(() => {
      if (!cancelled) setFontsLoaded(true);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useLayoutEffect(() => {
    const node = ref.current;
    if (!node) return;
    let size = maxPx;
    node.style.fontSize = `${size}px`;
    while (node.scrollWidth > node.clientWidth && size > minPx) {
      size -= 1;
      node.style.fontSize = `${size}px`;
    }
  });

  return ref;
}
