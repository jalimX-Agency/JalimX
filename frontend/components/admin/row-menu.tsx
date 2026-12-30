"use client";

import { useEffect, useRef, useState } from "react";

export type RowMenuItem = {
  label: string;
  icon: React.ReactNode;
  run: () => void;
  /** Sent in the signal colour, for the step the row most needs. */
  hot?: boolean;
};

const svg = (d: React.ReactNode) => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {d}
  </svg>
);

/** One icon set for row menus: 16px, 1.8 stroke, currentColor. */
export const MenuIcons = {
  bell: svg(<><path d="M6 9a6 6 0 0 1 12 0c0 6 2 7 2 7H4s2-1 2-7" /><path d="M10 20a2 2 0 0 0 4 0" /></>),
  coins: svg(<><rect x="3" y="6" width="18" height="12" rx="2" /><circle cx="12" cy="12" r="2.5" /></>),
  open: svg(<><path d="M14 4h6v6" /><path d="M20 4l-9 9" /><path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" /></>),
  file: svg(<><path d="M14 3H7a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1V7z" /><path d="M14 3v4h4" /><path d="M9 13h6M9 17h6" /></>),
};

function Ellipsis() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <circle cx="5" cy="12" r="1.6" />
      <circle cx="12" cy="12" r="1.6" />
      <circle cx="19" cy="12" r="1.6" />
    </svg>
  );
}

/**
 * The three-dots menu a list row carries: one trigger, the main action
 * first, nothing repeated under the row. 44px to touch on a phone.
 */
export function RowMenu({
  items,
  label,
  trigger: face,
}: {
  items: RowMenuItem[];
  label: string;
  /** Opens from something else than the three dots; the menu then hangs from its left edge. */
  trigger?: { content: React.ReactNode; className: string };
}) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ top: number; right?: number; left?: number } | null>(null);
  const wrap = useRef<HTMLSpanElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const refs = useRef<(HTMLButtonElement | null)[]>([]);

  function close(back?: boolean) {
    setOpen(false);
    if (back) trigger.current?.focus();
  }

  useEffect(() => {
    if (!open) return;
    refs.current[0]?.focus();
    const away = (e: MouseEvent) => {
      if (wrap.current && e.target instanceof Node && !wrap.current.contains(e.target)) setOpen(false);
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        // Before a dialog around it hears the key and closes as well.
        e.preventDefault();
        e.stopPropagation();
        close(true);
      }
    };
    const settle = () => setOpen(false);
    document.addEventListener("mousedown", away);
    document.addEventListener("keydown", key, true);
    window.addEventListener("scroll", settle, true);
    window.addEventListener("resize", settle);
    return () => {
      document.removeEventListener("mousedown", away);
      document.removeEventListener("keydown", key, true);
      window.removeEventListener("scroll", settle, true);
      window.removeEventListener("resize", settle);
    };
  }, [open]);

  function onMenuKey(e: React.KeyboardEvent) {
    const last = items.length - 1;
    const idx = refs.current.findIndex((el) => el === document.activeElement);
    const go = (i: number) => {
      e.preventDefault();
      refs.current[i]?.focus();
    };
    if (e.key === "ArrowDown") go(idx < 0 ? 0 : (idx + 1) % items.length);
    else if (e.key === "ArrowUp") go(idx <= 0 ? last : idx - 1);
    else if (e.key === "Home") go(0);
    else if (e.key === "End") go(last);
  }

  function show(e: React.MouseEvent) {
    if (open) return setOpen(false);
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const rowHeight = window.innerWidth >= 1024 ? 36 : 44;
    const height = items.length * rowHeight + 10;
    const below = rect.bottom + 6 + height <= window.innerHeight;
    setPos({
      top: below ? rect.bottom + 6 : Math.max(8, rect.top - 6 - height),
      ...(face ? { left: rect.left } : { right: Math.max(8, window.innerWidth - rect.right) }),
    });
    setOpen(true);
  }

  return (
    <span ref={wrap} className="flex-none">
      <button
        ref={trigger}
        type="button"
        onClick={show}
        aria-label={label}
        title={label}
        aria-haspopup="menu"
        aria-expanded={open}
        className={face?.className ?? `flex size-11 items-center justify-center rounded-[6px] border text-[var(--fg-dim)] hover:border-[var(--fg)] hover:text-[var(--fg)] lg:size-8 ${
          open ? "border-[var(--fg)] text-[var(--fg)]" : "border-[var(--hairline)] bg-[var(--panel)]"
        }`}
      >
        {face?.content ?? <Ellipsis />}
      </button>
      {open && pos && (
        <span
          role="menu"
          aria-label={label}
          onKeyDown={onMenuKey}
          className="fixed z-40 block min-w-48 overflow-hidden rounded-[6px] border border-[var(--hairline)] bg-[var(--panel)] shadow-[0_2px_10px_rgb(0_0_0/0.10)]"
          style={pos}
        >
          {items.map((it, i) => (
            <button
              key={it.label}
              type="button"
              role="menuitem"
              ref={(el) => {
                refs.current[i] = el;
              }}
              onClick={() => {
                setOpen(false);
                it.run();
              }}
              className={`flex min-h-11 w-full items-center gap-2.5 px-3 py-2 text-left text-sm hover:bg-[color-mix(in_oklab,var(--fg)_5%,transparent)] focus:bg-[color-mix(in_oklab,var(--fg)_5%,transparent)] focus:outline-none lg:min-h-9 ${
                it.hot ? "text-[var(--signal-ink)]" : ""
              } ${i === 0 ? "font-medium" : ""}`}
            >
              <span className={`flex size-4 flex-none items-center justify-center ${it.hot ? "" : "text-[var(--fg-dim)]"}`}>{it.icon}</span>
              <span className="flex-1">{it.label}</span>
            </button>
          ))}
        </span>
      )}
    </span>
  );
}
