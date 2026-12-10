"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

/**
 * The exploded-layers drawing.
 *
 * The server renders the SVG. As the drawing moves through the viewport:
 *  - with WebGL available, five real plates separate in 3D, and the module is
 *    loaded only when the section is close;
 *  - without WebGL, or on a slow or data-saving connection, the SVG plates
 *    separate instead, with nothing extra downloaded;
 *  - with reduced motion, nothing moves and the static drawing stays.
 *
 * Both moving paths follow the drawing's own position on screen, so the
 * separation happens while the reader is looking at it, not before it arrives.
 * The SVG stays visible until the 3D has drawn its first frame, and comes back
 * if the 3D fails or loses its context.
 */

/** How far each SVG plate moves from its neighbour at full open, in px. */
const STEP = 16;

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
    const cleanups: (() => void)[] = [];

    const plates = Array.from(root.querySelectorAll<SVGGElement>("[data-plate]"));

    // 0 when the drawing's top edge reaches 85% of the viewport height, 1 when
    // it is a third of the way up. The separation happens in between.
    const progress = () => {
      const top = root.getBoundingClientRect().top;
      const vh = window.innerHeight || 1;
      return Math.min(1, Math.max(0, (vh * 0.85 - top) / (vh * 0.5)));
    };

    /**
     * The SVG plates separate with the scroll: plain transform attributes, no
     * library to download. They ease from stacked to the current position, so
     * the drawing also moves when the reader arrives from below.
     */
    const runSvg = () => {
      if (plates.length === 0) return;
      let current = 0;
      let raf = 0;
      let last = 0;
      let visible = false;
      const draw = (p: number) => {
        plates.forEach((g, i) => {
          g.setAttribute("transform", `translate(0 ${((i - 2) * STEP * p).toFixed(2)})`);
        });
      };
      const frame = (now: number) => {
        raf = 0;
        const dt = last ? Math.min(0.05, (now - last) / 1000) : 0.016;
        last = now;
        const target = progress();
        current += (target - current) * Math.min(1, dt * 6);
        if (Math.abs(target - current) < 0.002) current = target;
        draw(current);
        if (current !== target) raf = requestAnimationFrame(frame);
        else last = 0;
      };
      const tick = () => {
        if (visible && !raf) raf = requestAnimationFrame(frame);
      };
      draw(0);
      const io = new IntersectionObserver(([entry]) => {
        visible = entry.isIntersecting;
        if (visible) tick();
      });
      io.observe(root);
      window.addEventListener("scroll", tick, { passive: true });
      window.addEventListener("resize", tick);
      cleanups.push(() => {
        io.disconnect();
        window.removeEventListener("scroll", tick);
        window.removeEventListener("resize", tick);
        if (raf) cancelAnimationFrame(raf);
      });
    };

    // A slow connection is the only thing worth skipping the 3D for. Device
    // memory and core counts are not usable here: Safari reports neither
    // deviceMemory nor a core count that says anything about the GPU, so every
    // iPhone used to be treated as weak. Ask for a real WebGL context instead.
    const conn = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } })
      .connection;
    const thrifty = Boolean(conn?.saveData) || /(^|-)(2g|3g)$/.test(conn?.effectiveType ?? "");
    const webgl = (() => {
      try {
        const probe = document.createElement("canvas");
        const gl = probe.getContext("webgl2") ?? probe.getContext("webgl");
        if (!gl) return false;
        // Hand the probe context back: iOS allows only a handful per page.
        gl.getExtension("WEBGL_lose_context")?.loseContext();
        return true;
      } catch {
        return false;
      }
    })();

    if (thrifty || !webgl) {
      runSvg();
    } else {
      const fallback = () => {
        if (cancelled) return;
        stage?.dispose();
        stage = undefined;
        if (canvas.current) canvas.current.replaceChildren();
        setReady(false);
        runSvg();
      };

      const io = new IntersectionObserver(
        ([entry]) => {
          if (!entry.isIntersecting) return;
          io.disconnect();
          // Nothing downloads for 3D until the drawing is almost on screen.
          import("./layers-3d")
            .then((m) => {
              if (cancelled || !canvas.current) return;
              stage = m.createLayers(
                canvas.current,
                tags.current.filter((t): t is HTMLSpanElement => Boolean(t)),
                progress,
                fallback
              );
              // Fade the drawing out only once the 3D has drawn a frame.
              requestAnimationFrame(() =>
                requestAnimationFrame(() => {
                  if (!cancelled) setReady(true);
                })
              );
            })
            .catch((err) => {
              console.warn("layers-3d failed", err);
              fallback();
            });
        },
        { rootMargin: "300px 0px" }
      );
      io.observe(root);
      cleanups.push(() => io.disconnect());
    }

    return () => {
      cancelled = true;
      cleanups.forEach((fn) => fn());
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
