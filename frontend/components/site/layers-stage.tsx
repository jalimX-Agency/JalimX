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
      import("animejs").then(({ animate, stagger, utils }) => {
        if (cancelled) return;
        plates.forEach((p, i) => utils.set(p, { translateY: (2 - i) * 46, opacity: 0 }));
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
    const slow = Boolean(conn?.saveData) || /(^|-)(2g|3g)$/.test(conn?.effectiveType ?? "");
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
            .catch(() => {
              if (!cancelled) playSvg();
            });
        },
        { rootMargin: "600px" }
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
