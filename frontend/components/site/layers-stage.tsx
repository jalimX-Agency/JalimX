"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

/**
 * The exploded-layers drawing.
 *
 * The server renders the SVG drawing. On top of it:
 *  - normally, the plates separate and the callouts follow, in real 3D that is
 *    loaded only when the section nears the viewport;
 *  - on slow or data-saving connections, or without WebGL, the SVG plates
 *    separate instead (anime.js), with nothing extra downloaded for 3D;
 *  - with reduced motion, nothing moves: the static drawing stays.
 */
export function LayersStage({
  children,
  labels,
  className,
}: {
  children: ReactNode;
  labels: string[];
  className?: string;
}) {
  const host = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLDivElement>(null);
  const tags = useRef<(HTMLSpanElement | null)[]>([]);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const root = host.current;
    if (!root) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    let cancelled = false;
    let stage: { dispose: () => void } | undefined;
    const observers: IntersectionObserver[] = [];

    const playSvg = () => {
      const plates = Array.from(root.querySelectorAll<SVGGElement>("[data-plate]"));
      if (plates.length === 0) return;
      Promise.all([import("animejs/animation"), import("animejs/utils")]).then(([{ animate }, { stagger, set }]) => {
        if (cancelled) return;
        plates.forEach((p, i) => set(p, { translateY: (2 - i) * 46, opacity: 0 }));
        const io = new IntersectionObserver(
          ([entry]) => {
            if (!entry.isIntersecting) return;
            io.disconnect();
            animate(plates, {
              translateY: 0,
              opacity: 1,
              duration: 1100,
              ease: "outCubic",
              delay: stagger(110, { from: "center" }),
            });
          },
          { threshold: 0.25 }
        );
        io.observe(root);
        observers.push(io);
      });
    };

    const conn = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } })
      .connection;
    const mem = (navigator as Navigator & { deviceMemory?: number }).deviceMemory;
    const slow =
      Boolean(conn?.saveData) ||
      /(^|-)(2g|3g)$/.test(conn?.effectiveType ?? "") ||
      (navigator.hardwareConcurrency ?? 4) < 4 ||
      (mem !== undefined && mem < 4);
    const gl = (() => {
      try {
        const c = document.createElement("canvas");
        return Boolean(c.getContext("webgl2") || c.getContext("webgl"));
      } catch {
        return false;
      }
    })();

    if (slow || !gl) {
      playSvg();
    } else {
      const io = new IntersectionObserver(
        ([entry]) => {
          if (!entry.isIntersecting) return;
          io.disconnect();
          // Nothing downloads for 3D until the section is almost on screen.
          import("./layers-3d")
            .then((m) => {
              if (cancelled || !canvas.current) return;
              const section = root.closest("section") ?? root;
              stage = m.createLayers(
                canvas.current,
                tags.current.filter((t): t is HTMLSpanElement => Boolean(t)),
                section as HTMLElement
              );
              setReady(true);
            })
            .catch((err) => {
              console.warn("layers-3d failed", err);
              if (!cancelled) playSvg();
            });
        },
        { rootMargin: "150px 0px" }
      );
      io.observe(root);
      observers.push(io);
    }

    return () => {
      cancelled = true;
      observers.forEach((o) => o.disconnect());
      stage?.dispose();
    };
  }, []);

  return (
    <div ref={host} className={`relative ${className ?? ""}`}>
      <div className={`transition-opacity duration-500 ${ready ? "opacity-0" : "opacity-100"}`}>
        {children}
      </div>
      <div ref={canvas} aria-hidden="true" className="absolute inset-0" />
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        {labels.map((l, i) => (
          <span
            key={l}
            ref={(el) => {
              tags.current[i] = el;
            }}
            className="absolute left-0 top-0 flex items-center gap-1.5 font-mono text-[0.7rem] text-[var(--signal-ink)] opacity-0 will-change-transform"
          >
            <i className="block w-6 border-t border-dashed border-[var(--signal-ink)]" />
            {l}
          </span>
        ))}
      </div>
    </div>
  );
}
