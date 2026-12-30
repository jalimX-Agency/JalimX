"use client";

import { useEffect, useRef, useState } from "react";

import { Icon } from "@/components/admin/client-parts";
import type { ClientPhone } from "@/lib/admin/client";

/**
 * Which of the client's numbers this send goes to: one, or several at once.
 *
 * An invoice often has to reach two people — the owner and whoever pays — so
 * the field takes a set. It is one line that holds the chosen numbers as
 * slips of paper and a search box after them: type a label ("Accounts") or
 * part of a number, and the list narrows; a click or Enter adds that number to
 * the send, the list stays open for the next one. Each slip comes off with its
 * own × or with Backspace in an empty search. The primary starts on the send,
 * and the whole choice is for this send only, never written back.
 */
export function PhoneMultiChoice({
  phones,
  values,
  onChange,
}: {
  phones: ClientPhone[];
  values: string[];
  onChange: (numbers: string[]) => void;
}) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [manualOpen, setManualOpen] = useState(phones.length === 0);
  const [extra, setExtra] = useState("");
  const boxRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const labelOf = (number: string) => {
    const phone = phones.find((p) => p.number === number);
    if (!phone) return "Other";
    return phone.label || (phone.is_primary ? "Default" : "Number");
  };

  const needle = query.trim().toLowerCase();
  const remaining = phones.filter((p) => !values.includes(p.number));
  const matches = needle
    ? remaining.filter((p) =>
        `${labelOf(p.number)} ${p.number}`.toLowerCase().includes(needle)
      )
    : remaining;

  // Picking a number takes its row out of the list, and a click whose own row
  // vanishes mid-dispatch reaches the page a second time, on whatever took its
  // place — which can be the cross of the chip that just appeared. So the
  // change waits until the click is over, and a removal is never taken in the
  // instant after an addition.
  const justAdded = useRef(0);
  const afterClick = (change: () => void) => setTimeout(change, 0);

  const add = (number: string) => {
    const clean = number.trim();
    if (!clean || values.includes(clean)) return;
    justAdded.current = Date.now();
    onChange([...values, clean]);
    setQuery("");
    setActive(0);
  };
  const remove = (number: string) => {
    if (Date.now() - justAdded.current < 400) return;
    onChange(values.filter((v) => v !== number));
  };

  // A click anywhere else on the page puts the list away.
  useEffect(() => {
    if (!open) return;
    const onDown = (event: MouseEvent) => {
      if (boxRef.current && !boxRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [open]);

  return (
    <div className="flex flex-col gap-2">
      <div ref={boxRef} className="relative">
        <div
          role="group"
          aria-label="Numbers this invoice goes to"
          onClick={() => {
            inputRef.current?.focus();
            setOpen(true);
          }}
          className="flex min-h-[2.6rem] cursor-text flex-wrap items-stretch gap-1.5 rounded-[6px] border border-[var(--hairline)] bg-[var(--panel)] p-1.5 focus-within:border-[var(--link)]"
        >
          {values.map((number) => (
            <span
              key={number}
              className="inline-flex items-stretch overflow-hidden rounded-[4px] border border-[color-mix(in_oklab,var(--link)_35%,var(--hairline))] bg-[var(--color-jx-wash)]"
            >
              <span className="flex flex-col px-2 py-1 leading-tight">
                <span className="text-xs text-[var(--fg-dim)]">
                  {labelOf(number)}
                </span>
                <span className="tabular-nums text-[0.8rem] text-[var(--fg)]">
                  {number}
                </span>
              </span>
              <button
                type="button"
                aria-label={`Remove ${labelOf(number)} ${number} from this send`}
                onMouseDown={(event) => {
                  event.stopPropagation();
                  event.preventDefault();
                  remove(number);
                }}
                className="grid w-8 place-items-center text-[var(--fg-dim)] hover:text-[var(--signal-ink)]"
              >
                <Icon name="remove" className="size-3" />
              </button>
            </span>
          ))}
          <input
            ref={inputRef}
            role="combobox"
            aria-expanded={open}
            aria-controls="phone-multi-options"
            aria-autocomplete="list"
            aria-activedescendant={
              open && matches[active] ? `phone-multi-option-${active}` : undefined
            }
            aria-label="Search the client's numbers by label"
            className="min-w-[7rem] flex-1 bg-transparent px-1 py-1 text-sm text-[var(--fg)] outline-none placeholder:text-[var(--fg-faint)]"
            placeholder={values.length ? "Add another…" : "Search by label…"}
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setActive(0);
              setOpen(true);
            }}
            onFocus={() => setOpen(true)}
            onKeyDown={(event) => {
              if (event.key === "ArrowDown") {
                event.preventDefault();
                setOpen(true);
                setActive((i) => Math.min(i + 1, Math.max(matches.length - 1, 0)));
              } else if (event.key === "ArrowUp") {
                event.preventDefault();
                setActive((i) => Math.max(i - 1, 0));
              } else if (event.key === "Enter") {
                if (open && matches[active]) {
                  event.preventDefault();
                  add(matches[active].number);
                }
              } else if (event.key === "Escape") {
                setOpen(false);
              } else if (
                event.key === "Backspace" &&
                query === "" &&
                values.length > 0
              ) {
                event.preventDefault();
                remove(values[values.length - 1]);
              }
            }}
          />
        </div>
        {open && (
          <div className="mt-1 overflow-hidden rounded-[6px] border border-[var(--hairline)] bg-[var(--panel)]">
            <p className="flex items-center justify-between gap-3 border-b border-[var(--hairline)] px-3 py-1.5 text-xs text-[var(--fg-dim)]">
              <span>
                {needle
                  ? `${matches.length} ${matches.length === 1 ? "match" : "matches"}`
                  : "The client's numbers"}
              </span>
              <span>
                {values.length} of {phones.length} on this send
              </span>
            </p>
            <ul
              id="phone-multi-options"
              role="listbox"
              aria-multiselectable="true"
              aria-label="The client's numbers"
              className="max-h-56 overflow-y-auto"
            >
              {matches.map((phone, index) => {
                const on = values.includes(phone.number);
                return (
                  <li
                    key={phone.id ?? phone.number}
                    id={`phone-multi-option-${index}`}
                    role="option"
                    aria-selected={on}
                    onMouseEnter={() => setActive(index)}
                    onClick={() => {
                      const number = phone.number;
                      afterClick(() => (on ? remove(number) : add(number)));
                    }}
                    className={`flex min-h-11 cursor-pointer items-center gap-3 px-3 py-2 ${index === active ? "bg-[var(--color-ink-wash)]" : ""}`}
                  >
                    <span className="w-3 text-center font-mono text-xs text-[var(--link)]">
                      {on ? "✓" : ""}
                    </span>
                    <span className="flex-1">
                      <span className="block text-xs text-[var(--fg-dim)]">
                        {labelOf(phone.number)}
                        {phone.is_primary ? " · default" : ""}
                      </span>
                      <span className="block tabular-nums text-sm text-[var(--fg)]">
                        {phone.number}
                      </span>
                    </span>
                    <span className="text-xs text-[var(--fg-dim)]">
                      {on ? "remove" : "add"}
                    </span>
                  </li>
                );
              })}
              {matches.length === 0 && (
                <li className="px-3 py-3 text-sm text-[var(--fg-faint)]">
                  {needle
                    ? `No number matches “${query.trim()}”.`
                    : "Every number on file is already on this send."}
                </li>
              )}
            </ul>
            <div className="border-t border-[var(--hairline)] px-3 py-2">
              {manualOpen ? (
                <div className="flex items-center gap-2">
                  <input
                    autoFocus
                    className="admin-input tabular-nums"
                    inputMode="tel"
                    maxLength={30}
                    placeholder="0612345678"
                    aria-label="Another number to send to"
                    value={extra}
                    onChange={(event) => setExtra(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" && extra.trim()) {
                        event.preventDefault();
                        add(extra);
                        setExtra("");
                        setManualOpen(false);
                      }
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (extra.trim()) {
                        add(extra);
                        setExtra("");
                        setManualOpen(false);
                      }
                    }}
                    className="btn-secondary"
                  >
                    Add
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setManualOpen(true)}
                  className="link-action text-[0.8125rem]"
                >
                  + A number that is not on file
                </button>
              )}
            </div>
          </div>
        )}
      </div>
      <p
        aria-live="polite"
        className="text-xs text-[var(--fg-dim)]"
      >
        {values.length === 0
          ? "Choose at least one number"
          : phones.length > 0
            ? `${values.length} of ${phones.length} numbers on this send`
            : `${values.length} number${values.length > 1 ? "s" : ""} on this send`}
      </p>
    </div>
  );
}
