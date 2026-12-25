"use client";

import type { ComponentProps } from "react";

/** "25 Dec 2026", the way every date is written in the dashboard. */
export const longDate = (iso: string) =>
  new Date(`${iso}T00:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });

/**
 * A date field that reads like the rest of the dashboard.
 *
 * The browser writes a date the way the computer is set up (12/25/2026 or
 * 25/12/2026), next to text that says "25 Dec 2026". So the browser's own
 * field is only on show while it is being typed in; the rest of the time
 * the date is written out over it. It is still the native field: the
 * keyboard, the phone's picker and the calendar button work as always.
 */
export function DateInput({
  value,
  className = "",
  placeholder = "Pick a date",
  disabled,
  ...rest
}: Omit<ComponentProps<"input">, "type" | "value"> & { value: string }) {
  return (
    <span className={`group/date relative block ${className} ${disabled ? "opacity-50" : ""}`}>
      <span
        aria-hidden="true"
        className="flex h-full items-center justify-between gap-1 whitespace-nowrap group-focus-within/date:invisible"
      >
        <span className={`truncate ${value ? "" : "text-[var(--fg-faint)]"}`}>{value ? longDate(value) : placeholder}</span>
        <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" className="shrink-0 text-[var(--fg-faint)]">
          <rect x="2" y="3" width="12" height="11" rx="1.5" />
          <path d="M2 6.5h12M5.5 1.5v3M10.5 1.5v3" strokeLinecap="round" />
        </svg>
      </span>
      <input
        {...rest}
        type="date"
        value={value}
        disabled={disabled}
        className="absolute inset-0 h-full w-full cursor-pointer rounded-[inherit] bg-transparent px-[0.7rem] text-[length:inherit] tabular-nums opacity-0 outline-none focus:opacity-100 disabled:cursor-not-allowed"
      />
    </span>
  );
}
