import { useLayoutEffect } from "react";

// The bar may cover this much of the last card: that's only its padding.
const SLACK_PX = 10;

/**
 * Stops the page scrolling on phones while this screen is up, so a drag that
 * starts beside a slider or a stage can't move the page instead (styled by
 * shared/play.css).
 *
 * Only while everything fits above the pinned bar: on a screen too short for
 * that, scrolling is the only way to reach the rest, so it stays on. Short
 * phones get a tighter layout (`play-fit`) to make fitting more likely.
 */
export function useNoScroll(active = true) {
  useLayoutEffect(() => {
    const shell = document.querySelector(".play-shell");
    if (!active || !shell) return;
    const root = document.documentElement;
    const cta = document.querySelector(".play-cta");

    root.classList.add("play-fit");

    const update = () => {
      const last = shell.lastElementChild;
      const contentBottom = last ? last.getBoundingClientRect().bottom + window.scrollY : 0;
      const room = cta ? cta.getBoundingClientRect().top : window.innerHeight;
      const fits = contentBottom <= room + SLACK_PX;
      root.classList.toggle("play-no-scroll", fits);
      if (fits && window.scrollY > 0) window.scrollTo(0, 0);
    };

    update();
    const observer = new ResizeObserver(update);
    observer.observe(shell);
    if (cta) observer.observe(cta);
    window.addEventListener("resize", update);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", update);
      root.classList.remove("play-no-scroll", "play-fit");
    };
  }, [active]);
}
