"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

import { useConfirm } from "@/components/admin/confirm";
import { useToast } from "@/components/admin/toast";

/**
 * The dashboard's form parts, shared by every editing page so a field, a
 * switch and the save bar behave the same wherever they appear.
 */

export function Heading({ title, hint }: { title: string; hint?: string }) {
  return (
    <header className="flex flex-wrap items-baseline justify-between gap-3 border-b border-[var(--hairline)] px-5 py-3.5">
      <h2 className="text-sm font-semibold">{title}</h2>
      {hint && <p className="text-xs text-[var(--fg-faint)]">{hint}</p>}
    </header>
  );
}

export function Field({
  label,
  hint,
  error,
  group,
  children,
}: {
  label: string;
  hint?: string;
  error?: string;
  /**
   * For a field made of several controls. A <label> hands every click on its
   * text to the first button inside it, which then does its thing unasked.
   */
  group?: boolean;
  children: React.ReactNode;
}) {
  const Box = group ? "div" : "label";
  return (
    <Box className="block min-w-0" {...(group ? { role: "group", "aria-label": label } : {})}>
      <span className="mb-1.5 block text-xs font-medium text-[var(--fg-faint)]">
        {label}
      </span>
      {children}
      {error ? (
        <span className="mt-1 block text-xs text-[var(--signal-ink)]">{error}</span>
      ) : (
        hint && <span className="mt-1 block text-xs text-[var(--fg-faint)]">{hint}</span>
      )}
    </Box>
  );
}

export function Toggle({
  label,
  hint,
  checked,
  disabled,
  onChange,
}: {
  label: string;
  hint: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <label
      className={`flex items-center justify-between gap-4 bg-[var(--panel)] px-5 py-4 ${disabled ? "opacity-50" : "cursor-pointer"}`}
    >
      <span>
        <span className="block text-sm font-medium">{label}</span>
        <span className="mt-0.5 block text-xs text-[var(--fg-faint)]">{hint}</span>
      </span>
      <input
        type="checkbox"
        role="switch"
        className="peer sr-only"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span
        aria-hidden="true"
        className="relative h-5 w-9 shrink-0 rounded-full bg-[var(--hairline)] transition-colors peer-checked:bg-[var(--link)] peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[var(--link)] after:absolute after:left-0.5 after:top-0.5 after:h-4 after:w-4 after:rounded-full after:bg-white after:shadow after:transition-transform peer-checked:after:translate-x-4"
      />
    </label>
  );
}

/** Pinned to the bottom of the window while there is something to save. */
export function SaveBar({
  dirty,
  saving,
  saved,
  message,
  savedMessage = "Saved — the site updates in a few seconds.",
  onSave,
  onDiscard,
}: {
  dirty: boolean;
  saving: boolean;
  saved: boolean;
  message: string | null;
  /** Overridden where a save changes nothing a visitor will ever see. */
  savedMessage?: string;
  onSave: () => void;
  onDiscard: () => void;
}) {
  // The outcome also goes to the top of the screen, where it is seen
  // whatever part of a long form you are looking at.
  const toast = useToast();
  useEffect(() => {
    if (saved) toast.success(savedMessage);
  }, [saved, savedMessage, toast]);
  useEffect(() => {
    if (message) toast.error(message);
  }, [message, toast]);

  return (
    <div
      // Off screen AND out of the page for a screen reader and the Tab key
      // until there is something to say; on a phone it sits above the tab bar.
      aria-hidden={!(dirty || message || saved)}
      className={`fixed inset-x-0 bottom-[calc(3.5rem+env(safe-area-inset-bottom))] z-30 border-t border-[var(--hairline)] bg-[var(--panel)] transition-[transform,visibility] duration-200 md:bottom-0 md:left-60 ${
        dirty || message || saved ? "visible translate-y-0" : "invisible translate-y-[200%]"
      }`}
    >
      <div className="flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-3 md:px-8 lg:px-12">
        <p
          role="status"
          className={`text-sm ${message ? "text-[var(--signal-ink)]" : saved ? "text-[var(--link)]" : "text-[var(--fg-dim)]"}`}
        >
          {message ?? (saved && !dirty ? savedMessage : "Unsaved changes")}
        </p>
        <div className="flex items-center gap-3">
          {dirty && (
            <button
              type="button"
              onClick={onDiscard}
              disabled={saving}
              className="px-3 py-2 text-sm text-[var(--fg-dim)] hover:text-[var(--fg)]"
            >
              Discard
            </button>
          )}
          <button
            type="button"
            onClick={onSave}
            disabled={!dirty || saving}
            className="btn-primary"
          >
            {saving ? "Saving…" : "Save"}
          </button>
        </div>
      </div>
    </div>
  );
}

/** Set while a form on the page has unsaved work; asks before leaving it. */
let guard: (() => Promise<boolean>) | null = null;

/** For code that navigates by itself: true when nothing is lost, or losing it was accepted. */
export const mayLeave = async () => (guard ? guard() : true);

/**
 * Warns before unsaved work is lost: when the tab closes, and when a link
 * to another page of the dashboard is followed, which the browser itself
 * never warns about.
 */
export function useUnsavedWarning(dirty: boolean) {
  const ask = useConfirm();
  const router = useRouter();

  useEffect(() => {
    if (!dirty) return;
    const leave = () =>
      ask({
        title: "Leave without saving?",
        body: "What you changed on this page is not saved yet.",
        confirmLabel: "Leave",
        cancelLabel: "Keep editing",
        tone: "danger",
      });
    guard = leave;

    // On window, in the capture phase: before Next's own link handler.
    const onClick = async (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const link = e.target instanceof Element ? e.target.closest<HTMLAnchorElement>("a[href]") : null;
      if (!link || link.hasAttribute("download") || (link.target && link.target !== "_self")) return;
      const to = new URL(link.href);
      if (to.origin !== window.location.origin || to.pathname === window.location.pathname) return;
      e.preventDefault();
      e.stopPropagation();
      if (await leave()) router.push(to.pathname + to.search + to.hash);
    };
    window.addEventListener("click", onClick, true);
    return () => {
      if (guard === leave) guard = null;
      window.removeEventListener("click", onClick, true);
    };
  }, [dirty, ask, router]);

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
}
