"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";

import { ClientMark } from "@/components/admin/client-mark";
import type { TaskLinks } from "@/lib/admin/client";

/**
 * What a task is linked to: nothing, a client, or one piece of a client's
 * work. A box to type in, then each client once with its work under it, so
 * the list stays usable however many clients there are.
 *
 * The answer is one string: "" for nothing, "c:ID" for a client only,
 * "e:ID" for a piece of work.
 */
export type TaskLink = { client_id: number | null; engagement_id: number | null };

export const linkValue = (t: TaskLink) =>
  t.engagement_id ? `e:${t.engagement_id}` : t.client_id ? `c:${t.client_id}` : "";

export function parseLink(value: string): TaskLink {
  if (value.startsWith("e:")) return { engagement_id: Number(value.slice(2)), client_id: null };
  if (value.startsWith("c:")) return { client_id: Number(value.slice(2)), engagement_id: null };
  return { client_id: null, engagement_id: null };
}

type Row = { value: string; title: string; kind: "none" | "client" | "work"; client?: number };

/** "Équipe" is found by typing "equipe". */
const plain = (s: string) =>
  s
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase();

export function LinkPicker({
  links,
  value,
  onChange,
  className = "",
  current,
}: {
  links: TaskLinks;
  value: string;
  onChange: (link: TaskLink) => void;
  className?: string;
  /** A finished work the task is still on, which the list no longer offers. */
  current?: { id: number; title: string } | null;
}) {
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);

  let chosen: { title: string; note?: string; client?: number } | null = null;
  for (const c of links) {
    if (value === `c:${c.id}`) chosen = { title: c.name, client: c.id };
    const work = c.works.find((w) => value === `e:${w.id}`);
    if (work) chosen = { title: c.name, note: work.title, client: c.id };
  }
  const gone = !chosen && current && value === `e:${current.id}` ? current : null;
  if (gone) chosen = { title: gone.title };

  // The panel is in the browser's top layer, so a dialog does not cut it;
  // the price is that it has to be placed by hand.
  const place = () => {
    const at = trigger.current?.getBoundingClientRect();
    const el = panel.current;
    if (!at || !el) return;
    const vw = document.documentElement.clientWidth;
    const vh = window.visualViewport?.height ?? window.innerHeight;
    const edge = 12;
    if (vw < 640) {
      // On a phone the keyboard takes the lower half: stay at the top.
      Object.assign(el.style, { left: `${edge}px`, top: `${edge}px`, bottom: "auto", width: `${vw - 2 * edge}px`, maxHeight: `${Math.min(440, vh - 2 * edge)}px` });
      return;
    }
    const width = Math.max(at.width, 340);
    const below = window.innerHeight - at.bottom - 4 - edge;
    const above = at.top - 4 - edge;
    const down = below >= 320 || below >= above;
    Object.assign(el.style, {
      left: `${Math.max(edge, Math.min(at.left, vw - width - edge))}px`,
      top: down ? `${at.bottom + 4}px` : "auto",
      bottom: down ? "auto" : `${window.innerHeight - at.top + 4}px`,
      width: `${width}px`,
      maxHeight: `${Math.min(420, down ? below : above)}px`,
    });
  };

  useLayoutEffect(() => {
    if (!open) return;
    place();
    window.addEventListener("scroll", place, true);
    window.addEventListener("resize", place);
    window.visualViewport?.addEventListener("resize", place);
    return () => {
      window.removeEventListener("scroll", place, true);
      window.removeEventListener("resize", place);
      window.visualViewport?.removeEventListener("resize", place);
    };
  }, [open]);

  // A press beside the dialog, made to put this list away, must not close the
  // dialog too and lose what was typed in it.
  useEffect(() => {
    if (!open) return;
    const press = (e: PointerEvent) => {
      if (!(e.target instanceof HTMLDialogElement)) return;
      const swallow = (c: MouseEvent) => {
        if (c.target instanceof HTMLDialogElement) c.stopPropagation();
      };
      window.addEventListener("click", swallow, { capture: true, once: true });
      // No click came of it (a drag): do not wait for the next one.
      window.addEventListener("pointerdown", () => window.removeEventListener("click", swallow, true), {
        capture: true,
        once: true,
      });
    };
    document.addEventListener("pointerdown", press, true);
    return () => document.removeEventListener("pointerdown", press, true);
  }, [open]);

  const close = () => panel.current?.hidePopover();

  return (
    <div className={className}>
      <button
        ref={trigger}
        type="button"
        popoverTarget={id}
        aria-haspopup="listbox"
        aria-label={`Linked to: ${chosen ? [chosen.title, chosen.note].filter(Boolean).join(", ") : "nothing"}`}
        className="admin-input flex items-center max-sm:min-h-11 gap-2 text-left"
      >
        <ClientMark id={chosen?.client} name={chosen?.title} size="xs" />
        <span className={`min-w-0 flex-1 truncate ${chosen ? "" : "text-[var(--fg-dim)]"}`}>
          {chosen ? chosen.title : "Not linked"}
          {chosen?.note && <span className="text-[var(--fg-dim)]"> · {chosen.note}</span>}
        </span>
        <svg aria-hidden="true" viewBox="0 0 12 12" className="h-3 w-3 shrink-0 text-[var(--fg-dim)]" fill="none" stroke="currentColor" strokeWidth="1.5">
          <path d="m2.5 4.5 3.5 3.5 3.5-3.5" />
        </svg>
      </button>
      <div
        ref={panel}
        id={id}
        popover="auto"
        onBeforeToggle={(e) => {
          if (e.newState !== "open") return;
          place();
          setOpen(true);
        }}
        onToggle={(e) => setOpen(e.newState === "open")}
        // Escape closes this list, not the dialog it sits in.
        onKeyDown={(e) => {
          if (e.key !== "Escape") return;
          e.preventDefault();
          e.stopPropagation();
          close();
        }}
        className="fixed inset-auto m-0 overflow-hidden rounded-[6px] border border-[var(--hairline)] bg-[var(--panel)] p-0 text-[var(--fg)] shadow-[0_16px_40px_-16px_rgb(0_0_0/0.4)] open:flex open:flex-col"
      >
        {open && (
          <Choices
            links={links}
            value={value}
            gone={gone}
            listId={`${id}-list`}
            onPick={(v) => {
              close();
              if (v !== value) onChange(parseLink(v));
            }}
          />
        )}
      </div>
    </div>
  );
}

function Choices({
  links,
  value,
  gone,
  listId,
  onPick,
}: {
  links: TaskLinks;
  value: string;
  gone: { id: number; title: string } | null | undefined;
  listId: string;
  onPick: (value: string) => void;
}) {
  const box = useRef<HTMLInputElement>(null);
  const [q, setQ] = useState("");
  const words = plain(q).split(/\s+/).filter(Boolean);

  const rows: Row[] = [];
  if (!words.length) {
    rows.push({ value: "", title: "Not linked", kind: "none" });
    if (gone) rows.push({ value: `e:${gone.id}`, title: gone.title, kind: "client" });
  }
  for (const c of links) {
    const has = (text: string) => words.every((w) => plain(text).includes(w));
    // A client found by name brings all its work; otherwise only what matches.
    const works = has(c.name) ? c.works : c.works.filter((w) => has(`${c.name} ${w.title}`));
    if (!has(c.name) && !works.length) continue;
    rows.push({ value: `c:${c.id}`, title: c.name, kind: "client", client: c.id });
    for (const w of works) rows.push({ value: `e:${w.id}`, title: w.title, kind: "work" });
  }

  const [at, setAt] = useState(() => Math.max(0, rows.findIndex((r) => r.value === value)));
  const active = Math.min(at, Math.max(0, rows.length - 1));

  useLayoutEffect(() => {
    // The panel is shown right after this renders; it cannot take focus before.
    const f = requestAnimationFrame(() => {
      box.current?.focus({ preventScroll: true });
      document.getElementById(`${listId}-${active}`)?.scrollIntoView({ block: "center" });
    });
    return () => cancelAnimationFrame(f);
    // Only when it opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const move = (to: number) => {
    setAt(to);
    document.getElementById(`${listId}-${to}`)?.scrollIntoView({ block: "nearest" });
  };

  return (
    <>
      <input
        ref={box}
        type="search"
        data-ai="off"
        autoComplete="off"
        role="combobox"
        aria-expanded="true"
        aria-controls={listId}
        aria-activedescendant={rows.length ? `${listId}-${active}` : undefined}
        aria-label="Search clients and work"
        placeholder="Search a client or work"
        value={q}
        onChange={(e) => {
          setQ(e.target.value);
          setAt(0);
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            if (rows.length) move((active + (e.key === "ArrowDown" ? 1 : rows.length - 1)) % rows.length);
          } else if (e.key === "Enter" && !e.nativeEvent.isComposing) {
            // Never sends the form the picker is in.
            e.preventDefault();
            if (rows[active]) onPick(rows[active].value);
          }
        }}
        className="h-11 w-full shrink-0 border-b border-[var(--hairline)] bg-transparent px-3.5 text-base outline-none placeholder:text-[var(--fg-faint)] sm:text-sm"
      />
      <ul id={listId} role="listbox" aria-label="Clients and work" className="min-h-0 flex-1 overflow-y-auto overscroll-contain py-1">
        {rows.map((r, i) => {
          const on = r.value === value;
          return (
            <li
              key={r.value}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={on}
              onPointerMove={() => i !== active && setAt(i)}
              onClick={() => onPick(r.value)}
              className={`flex min-h-11 cursor-pointer items-center gap-3 py-1.5 pr-3.5 text-sm sm:min-h-9 ${
                r.kind === "work" ? "pl-[3.125rem]" : "pl-3.5"
              } ${r.kind === "client" && i > 0 ? "border-t border-[var(--hairline)]" : ""} ${
                i === active ? "bg-[var(--color-jx-wash)]" : ""
              }`}
            >
              <ClientMark id={r.client} name={r.title} />
              <span className={`min-w-0 flex-1 truncate ${r.kind === "client" ? "font-medium" : ""}`}>{r.title}</span>
              {on && (
                <svg aria-hidden="true" viewBox="0 0 12 12" className="h-3.5 w-3.5 shrink-0 text-[var(--link)]" fill="none" stroke="currentColor" strokeWidth="1.75">
                  <path d="m2 6.5 2.75 2.75L10 3.5" />
                </svg>
              )}
            </li>
          );
        })}
        {rows.length === 0 && (
          <li role="presentation" className="px-3.5 py-3 text-sm text-[var(--fg-dim)]">
            No client or work called “{q.trim()}”.
          </li>
        )}
      </ul>
    </>
  );
}
