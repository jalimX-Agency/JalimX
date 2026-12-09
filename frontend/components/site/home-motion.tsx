"use client";

import { useEffect } from "react";

/**
 * Scroll motion for the home page, driven by data attributes:
 *   data-m="head"                a sheet header (label, then heading)
 *   data-m-group + data-m-item   a set that arrives one after another
 *   data-m="hline-x|hline-y"     a hero centre line that draws from the middle
 *   data-m="hnote"               hero notes that settle in
 *
 * Content is in the page before this runs. Each element is set to its start
 * state only once the library is loaded, plays once when it enters the
 * viewport, and nothing runs when reduced motion is set. Short, with a
 * strong ease-out: a drawing coming together, not a bounce.
 */
export function HomeMotion() {
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    let cancelled = false;
    const observers: IntersectionObserver[] = [];

    Promise.all([import("animejs/animation"), import("animejs/utils")]).then(([{ animate }, { stagger, set }]) => {
      if (cancelled) return;
      const all = <T extends Element>(sel: string) => Array.from(document.querySelectorAll<T>(sel));

      // Hero: centre lines draw out from the middle, notes settle in.
      const lx = all<HTMLElement>('[data-m="hline-x"]');
      const ly = all<HTMLElement>('[data-m="hline-y"]');
      const notes = all<HTMLElement>('[data-m="hnote"]');
      set(lx, { scaleX: 0 });
      set(ly, { scaleY: 0 });
      set(notes, { opacity: 0, translateY: 10 });
      animate(lx, { scaleX: 1, duration: 1400, ease: "outExpo", delay: 300 });
      animate(ly, { scaleY: 1, duration: 1400, ease: "outExpo", delay: 450 });
      animate(notes, { opacity: 1, translateY: 0, duration: 800, ease: "outCubic", delay: stagger(140, { start: 900 }) });

      const onEnter = (el: Element, run: () => void, margin = "0px 0px -12% 0px") => {
        const io = new IntersectionObserver(
          ([entry]) => {
            if (!entry.isIntersecting) return;
            io.disconnect();
            run();
          },
          { rootMargin: margin }
        );
        io.observe(el);
        observers.push(io);
      };

      // Sheet headers.
      for (const el of all<HTMLElement>('[data-m="head"]')) {
        set(el, { opacity: 0, translateY: 18 });
        onEnter(el, () => animate(el, { opacity: 1, translateY: 0, duration: 800, ease: "outExpo" }));
      }

      // Sets that arrive in turn: register rows, layer list.
      for (const group of all<HTMLElement>("[data-m-group]")) {
        const items = Array.from(group.querySelectorAll<HTMLElement>("[data-m-item]"));
        set(items, { opacity: 0, translateY: 26 });
        onEnter(group, () =>
          animate(items, { opacity: 1, translateY: 0, duration: 800, ease: "outExpo", delay: stagger(110) })
        );
      }
    });

    return () => {
      cancelled = true;
      observers.forEach((o) => o.disconnect());
    };
  }, []);

  return null;
}
