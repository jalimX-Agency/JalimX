"use client";

import { createContext, useContext, useEffect, useRef } from "react";

import { useConfirm } from "@/components/admin/confirm";

const CloseContext = createContext<() => void>(() => {});

/** A field worth remembering: where what was typed can be lost. */
const FIELD =
  "textarea, select, input:not([type=checkbox]):not([type=radio]):not([type=file]):not([type=search])";

/**
 * The dashboard's plain centred dialog: the same frame as the confirm,
 * for the few places that ask for more than a yes or no.
 *
 * Built on the native <dialog>, so focus stays inside while it is open
 * and the page behind is inert.
 *
 * With `guard`, leaving by Escape, by a click outside or by <ModalClose>
 * asks first when something typed would be lost. A field counts when it no
 * longer says what it said when it was first focused. A part of the form
 * that knows better says so with data-guard="dirty" or "clean" (clean: it
 * saves itself, or choosing in it is not writing).
 */
export function Modal({
  open,
  onClose,
  label,
  children,
  wide,
  huge,
  guard,
}: {
  open: boolean;
  onClose: () => void;
  label: string;
  children: React.ReactNode;
  wide?: boolean;
  /** Full screen on a phone, a large 64rem stage on desktop. */
  huge?: boolean;
  guard?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const ask = useConfirm();
  const first = useRef(new Map<Element, string>());
  const asking = useRef(false);

  function remember(target: EventTarget, value?: string) {
    if (!guard || !(target instanceof Element) || !target.matches(FIELD)) return;
    if (first.current.has(target)) return;
    first.current.set(target, value ?? (target as HTMLInputElement).value);
  }

  function unsaved() {
    if (ref.current?.querySelector('[data-guard="dirty"]')) return true;
    for (const [el, was] of first.current) {
      if (!el.isConnected || el.closest('[data-guard="clean"], [hidden]')) continue;
      if ((el as HTMLInputElement).value !== was) return true;
    }
    return false;
  }

  async function leave() {
    if (asking.current) return;
    // A field that saves itself does so when it is left: leave it.
    const on = document.activeElement;
    if (on instanceof HTMLElement && ref.current?.contains(on) && on.closest('[data-guard="clean"]')) on.blur();
    if (guard && unsaved()) {
      asking.current = true;
      const said = ref.current?.querySelector<HTMLElement>("[data-guard=dirty][data-guard-title]")?.dataset;
      const sure = await ask({
        title: said?.guardTitle ?? "Close without saving?",
        body: said?.guardBody ?? "What you typed is lost.",
        confirmLabel: "Close it",
        cancelLabel: said ? "Go back" : "Keep editing",
      });
      asking.current = false;
      if (!sure) return;
    }
    onClose();
  }

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (open && !el.open) el.showModal();
    if (!open && el.open) el.close();
    if (!open) first.current.clear();
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-label={label}
      // Chrome does not always fire "cancel" for Escape; handle both.
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.preventDefault();
          // A dialog inside this one answers for itself.
          e.stopPropagation();
          leave();
        }
      }}
      onFocusCapture={(e) => remember(e.target)}
      // Typed in without a focus we saw (autofill, a script): the value the page last drew.
      onInputCapture={(e) => remember(e.target, (e.target as HTMLInputElement).defaultValue)}
      onCancel={(e) => {
        e.preventDefault();
        leave();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) leave();
      }}
      // No outline: the frame is the border; a focus ring doubled it
      // when a notification link opened the dialog directly.
      className={`m-auto outline-none ${
        huge
          ? "h-[100dvh] max-h-none w-[100vw] rounded-none sm:h-fit sm:max-h-[calc(100dvh-2rem)] sm:w-[min(64rem,calc(100vw-2rem))] sm:rounded-[6px]"
          : `max-h-[calc(100dvh-2rem)] ${
              wide ? "w-[min(40rem,calc(100vw-2rem))]" : "w-[min(28rem,calc(100vw-2rem))]"
            } overflow-y-auto rounded-[6px]`
      } border border-[var(--hairline)] bg-[var(--panel)] p-0 text-[var(--fg)] shadow-[0_24px_60px_-20px_rgb(0_0_0/0.45)] backdrop:bg-[color-mix(in_oklab,var(--ground)_30%,transparent)] backdrop:backdrop-blur-[3px]`}
    >
      {open && (
        <div
          className={`rounded-t-[5px] border-t-2 border-[var(--link)] ${huge ? "h-full" : ""}`}
        >
          <CloseContext.Provider value={leave}>{children}</CloseContext.Provider>
        </div>
      )}
    </dialog>
  );
}

/** The ✕ of a dialog: leaves the same careful way Escape does. */
export function ModalClose({ className, children = "✕" }: { className?: string; children?: React.ReactNode }) {
  const leave = useContext(CloseContext);
  return (
    <button type="button" onClick={leave} aria-label="Close" className={className}>
      {children}
    </button>
  );
}

/** The last line of a dialog: a real Close, because a phone has no Escape key. */
export function ModalFoot({ className = "" }: { className?: string }) {
  return (
    <div
      className={`flex items-center justify-between gap-3 border-t border-[var(--hairline)] px-6 py-1.5 ${className}`}
    >
      <span className="hidden font-mono text-[0.75rem] uppercase tracking-[0.12em] text-[var(--fg-faint)] sm:inline">
        Esc closes
      </span>
      <ModalClose className="-mr-2 ml-auto inline-flex min-h-11 items-center px-2 text-sm text-[var(--fg-dim)] hover:text-[var(--fg)] sm:min-h-8">
        Close
      </ModalClose>
    </div>
  );
}

/** The small uppercase caption above a field. */
export function FieldLabel({ children }: { children: React.ReactNode }) {
  return (
    <span className="font-mono text-[0.75rem] uppercase tracking-[0.14em] text-[var(--fg-faint)]">
      {children}
    </span>
  );
}
