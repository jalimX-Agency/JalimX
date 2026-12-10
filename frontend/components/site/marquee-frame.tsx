"use client";

import { useState, type ReactNode } from "react";

/**
 * The label row and frame of the clients marquee, with a Pause / Play button.
 * Moving content that starts by itself needs a way to stop it that does not
 * depend on the pointer: once paused it stays paused until Play is pressed.
 * With reduced motion the row is static and the button is not shown.
 */
export function MarqueeFrame({
  label,
  pause,
  play,
  children,
}: {
  label: string;
  pause: string;
  play: string;
  children: ReactNode;
}) {
  const [paused, setPaused] = useState(false);

  return (
    <>
      <div className="flex items-center justify-between gap-4">
        <p className="font-mono text-[0.62rem] uppercase tracking-[0.18em] text-[var(--fg-faint)]">
          {label}
        </p>
        <button
          type="button"
          onClick={() => setPaused((v) => !v)}
          aria-pressed={paused}
          className="marquee-toggle -my-3 inline-flex min-h-11 items-center gap-2 rounded-[3px] px-2 font-mono text-[0.62rem] uppercase tracking-[0.18em] text-[var(--fg-dim)] hover:text-[var(--fg)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--link)]"
        >
          <svg aria-hidden="true" viewBox="0 0 10 10" className="h-2.5 w-2.5 fill-current">
            {paused ? <path d="M2 1l7 4-7 4z" /> : <path d="M2 1h2.2v8H2zM5.8 1H8v8H5.8z" />}
          </svg>
          {paused ? play : pause}
        </button>
      </div>

      <div
        data-paused={paused ? "true" : undefined}
        className="marquee mt-6 overflow-hidden"
        role="group"
        aria-label={label}
      >
        {children}
      </div>
    </>
  );
}
