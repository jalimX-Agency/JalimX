"use client";

import { createContext, useContext, useEffect, useRef } from "react";

import { Icon, type IconName } from "@/components/admin/client-parts";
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
  broad,
  huge,
  guard,
}: {
  open: boolean;
  onClose: () => void;
  label: string;
  children: React.ReactNode;
  wide?: boolean;
  /** For a form with a table in it. */
  broad?: boolean;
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
    if (open && !el.open) {
      el.showModal();
      // The browser starts on the first control, which is the close button.
      if (document.activeElement?.hasAttribute("data-dialog-close")) {
        (el.querySelector<HTMLElement>("[data-start]") ?? el).focus();
      }
    }
    if (!open && el.open) el.close();
    if (!open) first.current.clear();
  }, [open]);

  return (
    <dialog
      ref={ref}
      tabIndex={-1}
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
          ? "h-[100dvh] max-h-none w-[100vw] max-w-none rounded-none sm:h-fit sm:max-h-[calc(100dvh-2rem)] sm:w-[min(64rem,calc(100vw-2rem))] sm:rounded-[6px]"
          : `max-h-[calc(100dvh-2rem)] ${
              broad
                ? "w-[min(54rem,calc(100vw-2rem))] max-sm:w-[calc(100vw-1rem)] max-sm:max-w-none"
                : wide
                  ? "w-[min(40rem,calc(100vw-2rem))] max-sm:w-[calc(100vw-1rem)] max-sm:max-w-none"
                  : "w-[min(28rem,calc(100vw-2rem))] max-sm:w-[calc(100vw-1rem)] max-sm:max-w-none"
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
    <button type="button" data-dialog-close onClick={leave} aria-label="Close" className={className}>
      {children}
    </button>
  );
}

/*
 * A dialog is three parts: a head that says what it is and closes it, a body
 * that scrolls, and one foot with what can be done. The frame keeps head and
 * foot in sight however long the body is.
 */
export const DIALOG = "flex max-h-[calc(100dvh-2rem-4px)] flex-col";
export const DIALOG_BODY = "min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-5 sm:px-6";

export function DialogHead({
  icon,
  title,
  tag,
  note,
}: {
  icon: IconName;
  title: React.ReactNode;
  tag?: React.ReactNode;
  note?: React.ReactNode;
}) {
  return (
    <header className="flex flex-none items-center gap-3 border-b border-[var(--hairline)] py-3 pl-4 pr-2 sm:pl-6 sm:pr-4">
      <span className="grid size-10 shrink-0 place-items-center rounded-[6px] bg-[var(--color-jx-wash)] text-[var(--link)]">
        <Icon name={icon} className="size-[1.125rem]" />
      </span>
      <div className="min-w-0 flex-1">
        <h2 className="flex flex-wrap items-center gap-x-2.5 gap-y-1 font-display text-lg font-semibold leading-tight tracking-[-0.01em]">
          <span className="min-w-0 break-words">{title}</span>
          {tag}
        </h2>
        {note && <p className="mt-0.5 text-[0.8125rem] text-[var(--fg-dim)]">{note}</p>}
      </div>
      <ModalClose className="grid size-11 shrink-0 place-items-center rounded-[6px] text-[var(--fg-dim)] hover:bg-[var(--color-ink-wash)] hover:text-[var(--fg)] sm:size-9">
        <Icon name="remove" />
      </ModalClose>
    </header>
  );
}

/** What can be done, the main one last. `start` is for the quiet way out: delete, back. */
export function DialogFoot({ start, children }: { start?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <footer className="flex flex-none flex-wrap items-center gap-x-4 gap-y-2 border-t border-[var(--hairline)] bg-[var(--panel)] px-4 py-3 sm:px-6">
      {start}
      <span className="ml-auto flex flex-wrap items-center justify-end gap-2">{children}</span>
    </footer>
  );
}

/** Deleting and cancelling: there, never loud. */
export const QUIET_HOT =
  "tap-link text-[0.8125rem] text-[var(--fg-dim)] hover:text-[var(--signal-ink)] disabled:opacity-40";

/** A choice among several, one or many. Chosen looks the same in every dialog. */
export const chip = (on: boolean) =>
  `min-h-9 rounded-[6px] border px-3 text-[0.8125rem] transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
    on
      ? "border-[var(--link)] bg-[var(--color-jx-wash)] font-medium text-[var(--color-jx-deep)]"
      : "border-[var(--hairline)] bg-[var(--panel)] text-[var(--fg-dim)] hover:border-[var(--fg-faint)] hover:text-[var(--fg)]"
  }`;

/** The caption above a field, the same one <Field> writes. */
export function FieldLabel({ children }: { children: React.ReactNode }) {
  return <span className="text-xs font-medium text-[var(--fg-faint)]">{children}</span>;
}
