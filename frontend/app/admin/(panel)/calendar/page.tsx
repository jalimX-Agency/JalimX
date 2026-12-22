"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";

import { ClientMark } from "@/components/admin/client-mark";
import { useAdminUser } from "@/app/admin/(panel)/layout";
import { PageSkeleton, RowsSkeleton } from "@/components/admin/skeleton";
import { UseTemplate } from "@/components/admin/task-templates";
import { useToast } from "@/components/admin/toast";
import {
  daysUntil,
  linkLabel,
  NewTask,
  sortTasks,
  TaskDrawer,
  TaskRow,
  today,
  when,
} from "@/components/admin/tasks";
import {
  admin,
  can,
  isSignedOut,
  peek,
  type InvoiceRow,
  type Task,
  type TaskLinks,
} from "@/lib/admin/client";

/**
 * One calendar over the tasks, and nothing else to keep in step with them.
 *
 * A task is placed by the two fields it already has: its day (due_on) and
 * its hour (due_time). A task with a day and no hour sits in the strip at
 * the top of that day; a task with no day waits in "Unscheduled". Moving a
 * block here changes the task itself, so the Tasks list, the work page and
 * the WhatsApp reminders all see the same thing.
 *
 * Invoices that are still owed appear on their due day, read only: they
 * open the client they belong to.
 */

type View = "day" | "3days" | "week" | "month" | "list";
const VIEWS: { key: View; label: string }[] = [
  { key: "day", label: "Day" },
  { key: "3days", label: "3 days" },
  { key: "week", label: "Week" },
  { key: "month", label: "Month" },
  { key: "list", label: "List" },
];
const VIEW_KEY = "jx.calendar.view";

/** Every block is half an hour long: the task has no length of its own. */
const SLOT = 30;

/* ---------- dates, all in local time ---------- */

const pad = (n: number) => String(n).padStart(2, "0");
const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parse = (s: string) => new Date(`${s}T12:00:00`);
const addDays = (d: Date, n: number) => {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
};
const startOfWeek = (d: Date) => addDays(d, -((d.getDay() + 6) % 7));
const WD = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const wd = (d: Date) => WD[(d.getDay() + 6) % 7];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MONTHS_LONG = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];
const minutesOf = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
const hhmm = (m: number) => `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;

function daysOf(view: View, anchor: Date): Date[] {
  if (view === "day") return [anchor];
  if (view === "3days") return [0, 1, 2].map((i) => addDays(anchor, i));
  if (view === "week") {
    const s = startOfWeek(anchor);
    return [0, 1, 2, 3, 4, 5, 6].map((i) => addDays(s, i));
  }
  if (view === "month") {
    const first = new Date(anchor.getFullYear(), anchor.getMonth(), 1, 12);
    const s = startOfWeek(first);
    const last = new Date(anchor.getFullYear(), anchor.getMonth() + 1, 0, 12);
    const n = Math.ceil((((startOfWeek(last).getTime() - s.getTime()) / 86_400_000) + 7) / 7) * 7;
    return Array.from({ length: n }, (_, i) => addDays(s, i));
  }
  return [];
}

function titleOf(view: View, anchor: Date, days: Date[]) {
  if (view === "day") return `${wd(anchor)} ${anchor.getDate()} ${MONTHS[anchor.getMonth()]}`;
  if (view === "month") return `${MONTHS_LONG[anchor.getMonth()]} ${anchor.getFullYear()}`;
  if (view === "list") return "All tasks";
  const a = days[0];
  const b = days[days.length - 1];
  return `${a.getDate()} ${MONTHS[a.getMonth()]} to ${b.getDate()} ${MONTHS[b.getMonth()]}`;
}

/* ---------- small pieces ---------- */

const chip =
  "inline-flex h-11 shrink-0 items-center gap-1.5 rounded-[4px] border px-3 font-mono text-[0.75rem] uppercase tracking-[0.12em] transition-colors md:h-9";

function Sheet({
  open,
  title,
  note,
  onClose,
  children,
}: {
  open: boolean;
  title: string;
  note?: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose()}
      className="m-0 mt-auto max-h-[85vh] w-full max-w-none rounded-t-[6px] border border-[var(--hairline)] bg-[var(--panel)] p-0 text-[var(--fg)] backdrop:bg-black/25 backdrop:backdrop-blur-[2px] md:m-auto md:max-w-lg md:rounded-[6px]"
    >
      <div className="flex items-start justify-between gap-4 px-5 pb-2 pt-5">
        <div>
          <h2 className="h-display text-xl">{title}</h2>
          {note && <p className="mt-1 text-sm text-[var(--fg-dim)]">{note}</p>}
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="-mr-2 -mt-1 flex h-11 w-11 items-center justify-center text-xl text-[var(--fg-dim)]"
        >
          ×
        </button>
      </div>
      <div className="max-h-[70vh] overflow-y-auto px-5 pb-5">{children}</div>
    </dialog>
  );
}

/** One half hour of a column is where a block starts; blocks that collide share the width. */
function lanes(items: { id: number; start: number }[]) {
  const sorted = [...items].sort((a, b) => a.start - b.start || a.id - b.id);
  const out = new Map<number, { lane: number; of: number }>();
  let group: { id: number; start: number; lane: number }[] = [];
  const flush = () => {
    const of = Math.max(1, ...group.map((g) => g.lane + 1));
    for (const g of group) out.set(g.id, { lane: g.lane, of });
    group = [];
  };
  let groupEnd = -1;
  for (const it of sorted) {
    if (group.length && it.start >= groupEnd) flush();
    const used = new Set(group.filter((g) => g.start + SLOT > it.start).map((g) => g.lane));
    let lane = 0;
    while (used.has(lane)) lane++;
    group.push({ ...it, lane });
    groupEnd = Math.max(groupEnd, it.start + SLOT);
  }
  if (group.length) flush();
  return out;
}

/* ---------- the page ---------- */

export default function CalendarPage() {
  const user = useAdminUser();
  const toast = useToast();
  const [tasks, setTasks] = useState<Task[] | null>(() => peek<{ data: Task[] }>("tasks")?.data ?? null);
  const [links, setLinks] = useState<TaskLinks>(() => peek<{ links: TaskLinks }>("tasks")?.links ?? []);
  const [invoices, setInvoices] = useState<InvoiceRow[]>([]);
  const [error, setError] = useState<string | null>(null);

  const [view, setView] = useState<View>("week");
  const [anchor, setAnchor] = useState(() => parse(today()));
  const [selected, setSelected] = useState(() => today());
  const [q, setQ] = useState("");
  const [searching, setSearching] = useState(false);
  const [client, setClient] = useState("all");

  const [openId, setOpenId] = useState<number | null>(null);
  const [addStart, setAddStart] = useState<{ due_on?: string | null; due_time?: string | null } | null>(null);
  const [tplOpen, setTplOpen] = useState(false);
  const [lateOpen, setLateOpen] = useState(false);
  const [trayOpen, setTrayOpen] = useState(false);
  /** A task picked from a list, waiting for the day or hour it goes to. */
  const [placing, setPlacing] = useState<Task | null>(null);
  const scrolledFor = useRef("");
  const [dragOver, setDragOver] = useState<string | null>(null);

  const canInvoices = can(user, "money.view");

  useEffect(() => {
    let live = true;
    admin.tasks().then(
      (r) => {
        if (!live) return;
        // The phone starts on one day, a wider screen on the week; the last choice wins.
        let next: View = window.matchMedia("(min-width: 768px)").matches ? "week" : "day";
        try {
          const saved = localStorage.getItem(VIEW_KEY) as View | null;
          if (saved && VIEWS.some((v) => v.key === saved)) next = saved;
        } catch {
          // No storage: the default is fine.
        }
        setView(next);
        setTasks(r.data);
        setLinks(r.links);
      },
      (e) => live && !isSignedOut(e) && setError(e.message),
    );
    return () => {
      live = false;
    };
  }, []);

  useEffect(() => {
    if (!canInvoices) return;
    let live = true;
    admin.invoices({ status: "owed", q: "", clientId: "", from: "", to: "" }).then(
      (r) => live && setInvoices(r.data.filter((i) => i.type === "invoice" && i.due_date)),
      () => {
        // The calendar is about tasks; a failed invoice read just leaves them out.
      },
    );
    return () => {
      live = false;
    };
  }, [canInvoices]);

  const choose = (v: View) => {
    setView(v);
    try {
      localStorage.setItem(VIEW_KEY, v);
    } catch {
      // Remembering is a convenience.
    }
  };

  const put = (task: Task) =>
    setTasks((list) =>
      list
        ? list.some((t) => t.id === task.id)
          ? list.map((t) => (t.id === task.id ? task : t))
          : [...list, task]
        : list,
    );
  const saved = (task: Task, next: Task | null) => {
    put(task);
    if (next) put(next);
  };

  /** Flip at once, put back if the save fails. */
  async function change(task: Task, patch: Partial<Task>, send: Parameters<typeof admin.updateTask>[1]) {
    put({ ...task, ...patch });
    try {
      const { task: t, next } = await admin.updateTask(task.id, send);
      saved(t, next);
    } catch (e) {
      put(task);
      toast.error(e, "Could not save that.");
    }
  }

  const place = (task: Task, day: string | null, time: string | null) =>
    change(
      task,
      { due_on: day, due_time: day ? time : null },
      { due_on: day, due_time: day ? time : null },
    );

  const toggle = (task: Task) =>
    change(
      task,
      task.done_at
        ? { done_at: null, status: "todo" }
        : { done_at: new Date().toISOString(), status: "done" },
      { done: !task.done_at },
    );

  const shown = useMemo(() => {
    if (!tasks) return [];
    const needle = q.trim().toLowerCase();
    return sortTasks(
      tasks.filter((t) => {
        if (client === "none" && (t.client_id || t.engagement_id)) return false;
        if (client.startsWith("c:") && t.client_id !== Number(client.slice(2))) return false;
        if (!needle) return true;
        return [t.title, t.notes, t.client, t.work].some((s) => s?.toLowerCase().includes(needle));
      }),
    );
  }, [tasks, client, q]);

  if (error) {
    return (
      <p role="alert" className="text-sm text-[var(--signal-ink)]">
        {error}
      </p>
    );
  }
  if (!tasks) {
    return (
      <PageSkeleton>
        <RowsSkeleton rows={6} />
      </PageSkeleton>
    );
  }

  const now = today();
  const open = shown.filter((t) => !t.done_at);
  const late = open.filter((t) => t.due_on && t.due_on < now);
  const unscheduled = open.filter((t) => !t.due_on);
  const opened = tasks.find((t) => t.id === openId) ?? null;

  const days = daysOf(view, anchor);
  const title = titleOf(view, anchor, days);

  function step(dir: -1 | 1) {
    if (view === "month") setAnchor(new Date(anchor.getFullYear(), anchor.getMonth() + dir, 1, 12));
    else setAnchor(addDays(anchor, dir * (view === "day" ? 1 : view === "3days" ? 3 : 7)));
  }

  const byDay = (day: string) => shown.filter((t) => t.due_on === day);
  const invoicesOn = (day: string) => invoices.filter((i) => i.due_date === day);

  const summary =
    view === "list"
      ? `${open.length} open`
      : view === "month"
        ? `${shown.filter((t) => t.due_on && t.due_on.startsWith(`${anchor.getFullYear()}-${pad(anchor.getMonth() + 1)}`)).length} tasks this month`
        : `${days.reduce((n, d) => n + byDay(ymd(d)).length, 0)} tasks in view`;

  /** A tap on an empty hour: place the waiting task there, or start a new one. */
  function tapSlot(day: string, minutes: number | null) {
    const time = minutes === null ? null : hhmm(minutes);
    if (placing) {
      place(placing, day, time);
      toast.success(`Placed - ${when(day).label}${time ? ` at ${time}` : ""}`);
      setPlacing(null);
      return;
    }
    setAddStart({ due_on: day, due_time: time });
  }

  const taskTone = (t: Task) =>
    t.done_at
      ? "border-[var(--hairline)] border-l-[var(--fg-faint)] bg-[var(--color-ink-wash)] text-[var(--fg-faint)] line-through"
      : t.due_on && t.due_on < now
        ? "border-[var(--color-signal)] border-l-[var(--color-signal)] bg-[var(--color-signal-wash)]"
        : t.status === "waiting"
          ? "border-[var(--hairline)] border-l-[var(--color-signal)] bg-[var(--panel)]"
          : "border-[var(--color-jx)] border-l-[var(--color-jx-deep)] bg-[var(--color-jx-wash)]";

  /* ---------- views ---------- */

  const dragProps = (t: Task) => ({
    draggable: true,
    onDragStart: (e: React.DragEvent) => {
      e.dataTransfer.setData("text/jx-task", String(t.id));
      e.dataTransfer.effectAllowed = "move";
    },
  });
  const dropTask = (e: React.DragEvent) => {
    const id = Number(e.dataTransfer.getData("text/jx-task"));
    return tasks.find((t) => t.id === id) ?? null;
  };

  function AllDayStrip({ ds }: { ds: Date[] }) {
    const any = ds.some((d) => {
      const k = ymd(d);
      return byDay(k).some((t) => !t.due_time) || invoicesOn(k).length > 0;
    });
    return (
      <div className={`flex overflow-hidden border-b border-[var(--hairline)] [scrollbar-gutter:stable] ${any || placing ? "min-h-11" : "min-h-3"}`}>
        <div className="w-11 shrink-0" />
        {ds.map((d) => {
          const k = ymd(d);
          return (
            <div
              key={k}
              onClick={() => placing && tapSlot(k, null)}
              onDragOver={(e) => {
                e.preventDefault();
                setDragOver(`strip-${k}`);
              }}
              onDragLeave={() => setDragOver(null)}
              onDrop={(e) => {
                e.preventDefault();
                setDragOver(null);
                const t = dropTask(e);
                if (t) place(t, k, null);
              }}
              className={`min-w-0 flex-1 space-y-1 border-l border-[var(--hairline)] p-1 ${
                dragOver === `strip-${k}` || placing ? "bg-[var(--color-jx-wash)]" : ""
              }`}
            >
              {byDay(k)
                .filter((t) => !t.due_time)
                .map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    title={[t.due_time?.slice(0, 5), t.title, linkLabel(t)].filter(Boolean).join(" · ")}
                    {...dragProps(t)}
                    onClick={(e) => {
                      e.stopPropagation();
                      setOpenId(t.id);
                    }}
                    className={`flex min-h-11 w-full items-center truncate rounded-[3px] border border-l-[3px] px-1.5 text-left text-[0.75rem] md:min-h-7 ${taskTone(t)}`}
                  >
                    <ClientMark id={t.client_id} name={t.client} size="xs" className="mr-1.5 max-md:hidden" />
                    <span className="truncate">{t.title}</span>
                  </button>
                ))}
              {invoicesOn(k).map((i) => (
                <Link
                  key={`inv-${i.id}`}
                  href={i.client_id ? `/admin/clients/${i.client_id}` : "/admin/invoices"}
                  onClick={(e) => e.stopPropagation()}
                  className="flex min-h-11 w-full items-center truncate rounded-[3px] border border-[var(--color-signal)] bg-[var(--color-signal-wash)] px-1.5 text-[0.75rem] md:min-h-7"
                  title="Opens the client"
                >
                  {(view === "day" || view === "week") && (
                    <ClientMark id={i.client_id} name={i.client} size="xs" className="mr-1.5" />
                  )}
                  <span className="truncate">
                    ▤ {i.number ?? "Invoice"} due{view === "day" || view === "week" ? ` · ${i.client ?? i.bill_to ?? ""}` : ""}
                  </span>
                </Link>
              ))}
            </div>
          );
        })}
      </div>
    );
  }

  function Timeline({ ds }: { ds: Date[] }) {
    const timed = ds.flatMap((d) => byDay(ymd(d)).filter((t) => t.due_time));
    const mins = timed.map((t) => minutesOf(t.due_time as string));
    const from = Math.min(7, ...mins.map((m) => Math.floor(m / 60)));
    const to = Math.max(20, ...mins.map((m) => Math.floor(m / 60) + 1));
    const HH = view === "day" ? 88 : 64;
    const height = (to - from) * HH;
    const nowMin = new Date().getHours() * 60 + new Date().getMinutes();
    const y = (m: number) => ((m - from * 60) / 60) * HH;

    // Open on the first task of the visible days, or on the current hour, not on 07:00.
    const focusMin = mins.length ? Math.min(...mins) : nowMin;
    const focusY = Math.max(0, y(focusMin) - HH);
    const seen = `${view}|${ymd(ds[0])}`;

    return (
      <div className="relative flex">
        <span
          aria-hidden
          className="pointer-events-none absolute left-0 w-px"
          style={{ top: focusY, height: 1 }}
          ref={(el) => {
            if (el && scrolledFor.current !== seen) {
              scrolledFor.current = seen;
              // The hours scroll, never the page: its title and buttons stay in view.
              const hours = el.closest<HTMLElement>("[data-hours]");
              if (hours) hours.scrollTop = focusY;
            }
          }}
        />
        <div className="relative w-11 shrink-0" style={{ height }}>
          {Array.from({ length: to - from }, (_, i) => (
            <span
              key={i}
              className="absolute left-0 -translate-y-1/2 pl-1 font-mono text-[0.75rem] tracking-normal text-[var(--fg-faint)]"
              style={{ top: i * HH + (i === 0 ? 8 : 0) }}
            >
              {pad(from + i)}:00
            </span>
          ))}
        </div>
        {ds.map((d) => {
          const k = ymd(d);
          const items = byDay(k)
            .filter((t) => t.due_time)
            .map((t) => ({ t, start: minutesOf(t.due_time as string) }));
          const lane = lanes(items.map((x) => ({ id: x.t.id, start: x.start })));
          return (
            <div
              key={k}
              className="relative min-w-0 flex-1 border-l border-[var(--hairline)]"
              style={{ height }}
              onClick={(e) => {
                const r = e.currentTarget.getBoundingClientRect();
                const m = Math.floor(((e.clientY - r.top) / HH) * 2) * 30 + from * 60;
                tapSlot(k, Math.max(0, Math.min(23 * 60 + 30, m)));
              }}
              onDragOver={(e) => {
                e.preventDefault();
                setDragOver(`col-${k}`);
              }}
              onDragLeave={() => setDragOver(null)}
              onDrop={(e) => {
                e.preventDefault();
                setDragOver(null);
                const t = dropTask(e);
                if (!t) return;
                const r = e.currentTarget.getBoundingClientRect();
                const m = Math.floor(((e.clientY - r.top) / HH) * 2) * 30 + from * 60;
                place(t, k, hhmm(Math.max(0, Math.min(23 * 60 + 30, m))));
              }}
            >
              {Array.from({ length: to - from }, (_, i) => (
                <div
                  key={i}
                  className={`absolute inset-x-0 border-t border-[var(--hairline)] ${placing ? "bg-[color-mix(in_oklab,var(--color-jx)_4%,transparent)]" : ""}`}
                  style={{ top: i * HH, height: HH }}
                />
              ))}
              {dragOver === `col-${k}` && <div className="pointer-events-none absolute inset-0 bg-[var(--color-jx-wash)]/60" />}
              {k === now && nowMin >= from * 60 && nowMin <= to * 60 && (
                <div className="pointer-events-none absolute inset-x-0 z-10 flex items-center" style={{ top: y(nowMin) }}>
                  <span className="-ml-1 h-2 w-2 rounded-full bg-[var(--color-signal)]" />
                  <span className="h-px flex-1 bg-[var(--color-signal)]" />
                </div>
              )}
              {items.map(({ t, start }) => {
                const l = lane.get(t.id) ?? { lane: 0, of: 1 };
                const h = (SLOT / 60) * HH;
                return (
                  <button
                    key={t.id}
                    type="button"
                    title={[t.due_time?.slice(0, 5), t.title, linkLabel(t)].filter(Boolean).join(" · ")}
                    {...dragProps(t)}
                    onClick={(e) => {
                      e.stopPropagation();
                      setOpenId(t.id);
                    }}
                    className={`absolute z-[5] flex flex-col justify-center overflow-hidden rounded-[4px] border border-l-[3px] px-1.5 text-left ${taskTone(t)}`}
                    style={{
                      top: y(start) + 1,
                      height: Math.max(h - 2, 30),
                      left: `calc(${(l.lane / l.of) * 100}% + 2px)`,
                      width: `calc(${100 / l.of}% - 4px)`,
                    }}
                  >
                    <span className={`truncate font-medium ${view === "day" ? "text-[0.82rem]" : "text-[0.75rem]"}`}>
                      {view !== "day" && l.of === 1 && (
                        <ClientMark id={t.client_id} name={t.client} size="xs" className="mr-1.5 max-md:hidden" />
                      )}
                      {t.title}
                    </span>
                    {view === "day" && (
                      <span className="truncate font-mono text-[0.75rem] uppercase tracking-[0.1em] text-[var(--fg-faint)]">
                        <ClientMark id={t.client_id} name={t.client} size="xs" className="mr-1.5" />
                        {t.due_time?.slice(0, 5)} · {linkLabel(t) || "No client"}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          );
        })}
      </div>
    );
  }

  function GridView() {
    return (
      <div className="rounded-[6px] border border-[var(--hairline)] bg-[var(--panel)]">
        {/* The same gutter as the hours below, so each day sits over its own column. */}
        <div className="flex overflow-hidden border-b border-[var(--hairline)] [scrollbar-gutter:stable]">
          <div className="w-11 shrink-0" />
          {days.map((d) => {
            const k = ymd(d);
            const isToday = k === now;
            return (
              <button
                key={k}
                type="button"
                onClick={() => {
                  setAnchor(d);
                  setSelected(k);
                  if (view === "week") choose("day");
                }}
                className={`min-w-0 flex-1 border-l border-[var(--hairline)] py-2 text-center ${isToday ? "bg-[var(--color-jx-wash)]" : ""}`}
              >
                <span className="block font-mono text-[0.75rem] uppercase tracking-[0.14em] text-[var(--fg-faint)]">
                  {wd(d)}
                </span>
                <span className={`font-display text-lg font-bold ${isToday ? "text-[var(--color-jx-deep)]" : ""}`}>
                  {d.getDate()}
                </span>
              </button>
            );
          })}
        </div>
        {AllDayStrip({ ds: days })}
        <div
          data-hours
          className="max-h-[calc(100dvh-22rem)] min-h-[24rem] overflow-y-auto [scrollbar-gutter:stable] md:max-h-[calc(100dvh-20rem)]"
        >
          {Timeline({ ds: days })}
        </div>
      </div>
    );
  }

  function MonthView() {
    const sel = byDay(selected);
    const inv = invoicesOn(selected);
    return (
      <div>
        <div className="rounded-[6px] border border-[var(--hairline)] bg-[var(--panel)] p-2">
          <div className="grid grid-cols-7 text-center">
            {WD.map((d) => (
              <span key={d} className="pb-1 font-mono text-[0.75rem] uppercase tracking-[0.14em] text-[var(--fg-faint)]">
                {d.slice(0, 1)}
                <span className="hidden md:inline">{d.slice(1)}</span>
              </span>
            ))}
            {days.map((d) => {
              const k = ymd(d);
              const inMonth = d.getMonth() === anchor.getMonth();
              const ts = byDay(k);
              const iv = invoicesOn(k);
              const isSel = k === selected;
              return (
                <button
                  key={k}
                  type="button"
                  onClick={() => setSelected(k)}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    const t = dropTask(e);
                    if (t) place(t, k, t.due_time);
                  }}
                  aria-label={`${d.getDate()} ${MONTHS_LONG[d.getMonth()]}, ${ts.length} tasks`}
                  className={`flex h-14 flex-col items-center justify-center rounded-[4px] md:h-20 md:items-start md:justify-start md:px-2 md:pt-1.5 ${
                    isSel ? "bg-[var(--fg)] text-white" : k === now ? "bg-[var(--color-jx-wash)]" : ""
                  } ${inMonth ? "" : "opacity-40"}`}
                >
                  <span className={`text-sm ${k === now ? "font-bold" : ""}`}>{d.getDate()}</span>
                  <span className="mt-0.5 flex gap-0.5">
                    {ts.slice(0, 3).map((t) => (
                      <i
                        key={t.id}
                        className={`h-1.5 w-1.5 rounded-full ${t.due_on && t.due_on < now && !t.done_at ? "bg-[var(--color-signal)]" : "bg-[var(--color-jx)]"}`}
                      />
                    ))}
                    {iv.length > 0 && <i className="h-1.5 w-1.5 rounded-full border border-[var(--color-signal)] bg-white" />}
                    {ts.length > 3 && <span className="font-mono text-[0.75rem]">+{ts.length - 3}</span>}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
        <p className="mb-2 mt-5 font-mono text-[0.75rem] uppercase tracking-[0.14em] text-[var(--fg-faint)]">
          {wd(parse(selected))} {parse(selected).getDate()} {MONTHS[parse(selected).getMonth()]} · {sel.length + inv.length} items
        </p>
        {sel.length + inv.length === 0 ? (
          <p className="rounded-[4px] border border-dashed border-[var(--hairline)] px-5 py-8 text-center text-sm text-[var(--fg-faint)]">
            Nothing planned. Tap + to add a task for this day.
          </p>
        ) : (
          <ul className="rounded-[4px] border border-[var(--hairline)] bg-[var(--panel)]">
            {sel.map((t) => (
              <TaskRow key={t.id} task={t} showLink onToggle={() => toggle(t)} onOpen={() => setOpenId(t.id)} />
            ))}
            {inv.map((i) => (
              <li key={i.id} className="border-t border-[var(--hairline)]">
                <Link
                  href={i.client_id ? `/admin/clients/${i.client_id}` : "/admin/invoices"}
                  className="flex min-h-14 items-center gap-3 px-4 py-2"
                >
                  <span className="h-8 w-[3px] rounded bg-[var(--color-signal)]" />
                  <ClientMark id={i.client_id} name={i.client} />
                  <span>
                    <span className="block text-sm font-medium">
                      {i.number ?? "Invoice"} due · {i.client ?? i.bill_to}
                    </span>
                    <span className="font-mono text-[0.75rem] uppercase tracking-[0.12em] text-[var(--fg-faint)]">
                      Opens the client
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    );
  }

  function ListView() {
    const groups = [
      { key: "late", title: "Late", rows: open.filter((t) => t.due_on && daysUntil(t.due_on) < 0) },
      { key: "today", title: "Today", rows: open.filter((t) => t.due_on && daysUntil(t.due_on) === 0) },
      { key: "week", title: "This week", rows: open.filter((t) => t.due_on && daysUntil(t.due_on) > 0 && daysUntil(t.due_on) <= 7) },
      { key: "later", title: "Later", rows: open.filter((t) => t.due_on && daysUntil(t.due_on) > 7) },
      { key: "some", title: "Unscheduled", rows: open.filter((t) => !t.due_on) },
    ].filter((g) => g.rows.length);
    if (!groups.length) {
      return (
        <p className="rounded-[4px] border border-dashed border-[var(--hairline)] px-5 py-10 text-center text-sm text-[var(--fg-faint)]">
          {q || client !== "all" ? "No task matches." : "Nothing to do. Tap + to add a task."}
        </p>
      );
    }
    return (
      <div className="space-y-6">
        {groups.map((g) => (
          <section key={g.key}>
            <h2
              className={`mb-2 font-mono text-[0.75rem] uppercase tracking-[0.14em] ${g.key === "late" ? "text-[var(--signal-ink)]" : "text-[var(--fg-faint)]"}`}
            >
              {g.title} <span className="ml-1">{g.rows.length}</span>
            </h2>
            <ul className="rounded-[4px] border border-[var(--hairline)] bg-[var(--panel)]">
              {g.rows.map((t) => (
                <TaskRow key={t.id} task={t} showLink onToggle={() => toggle(t)} onOpen={() => setOpenId(t.id)} />
              ))}
            </ul>
          </section>
        ))}
      </div>
    );
  }

  /** Late and Unscheduled rows: open it, tick it, or send it somewhere. */
  function Pickable({ t, actions }: { t: Task; actions: React.ReactNode }) {
    return (
      <li className="flex min-h-14 items-center gap-2 border-t border-[var(--hairline)] first:border-t-0">
        <button
          type="button"
          onClick={() => toggle(t)}
          aria-label="Mark done"
          className="flex h-11 w-11 shrink-0 items-center justify-center"
        >
          <span className="h-5 w-5 rounded-[3px] border border-[var(--fg-faint)]" />
        </button>
        <button type="button" {...dragProps(t)} onClick={() => setOpenId(t.id)} className="min-w-0 flex-1 py-2 text-left">
          <span className="block truncate text-sm font-medium">{t.title}</span>
          <span className="block truncate font-mono text-[0.75rem] uppercase tracking-[0.1em] text-[var(--fg-faint)]">
            {t.due_on && t.due_on < now ? <span className="text-[var(--signal-ink)]">{when(t.due_on).label} · </span> : null}
            <ClientMark id={t.client_id} name={t.client} size="xs" className="mr-1.5" />
            {linkLabel(t) || "No client"}
          </span>
        </button>
        <span className="flex shrink-0 gap-1 pr-2">{actions}</span>
      </li>
    );
  }
  const miniBtn =
    "flex h-11 items-center rounded-[4px] border border-[var(--color-jx)] px-3 font-mono text-[0.75rem] uppercase tracking-[0.1em] text-[var(--color-jx-deep)] md:h-9";

  const tomorrow = ymd(addDays(parse(now), 1));

  return (
    <div className="w-full">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow text-[var(--fg-faint)]">
            {view === "list" ? "Every task, in order" : "Tasks and invoices, by day"}
          </p>
          <h1 className="page-title mt-1.5">{title}</h1>
          <p className="mt-2 text-sm text-[var(--fg-dim)]">{summary}</p>
        </div>
        <div className="flex items-center gap-2">
          {view !== "list" && (
            <>
              <button
                type="button"
                onClick={() => {
                  setAnchor(parse(now));
                  setSelected(now);
                }}
                className={`${chip} border-[var(--hairline)] bg-[var(--panel)] text-[var(--fg-dim)]`}
              >
                Today
              </button>
              <button type="button" aria-label="Previous" onClick={() => step(-1)} className={`${chip} w-11 justify-center border-[var(--hairline)] bg-[var(--panel)] md:w-9`}>
                ‹
              </button>
              <button type="button" aria-label="Next" onClick={() => step(1)} className={`${chip} w-11 justify-center border-[var(--hairline)] bg-[var(--panel)] md:w-9`}>
                ›
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => setAddStart({ due_on: view === "list" ? null : selected === now ? now : selected })}
            className="btn-primary hidden md:inline-flex"
          >
            + Task
          </button>
        </div>
      </header>

      <div className="mt-5 inline-flex rounded-[4px] border border-[var(--hairline)] bg-[var(--panel)] p-0.5" role="tablist" aria-label="View">
        {VIEWS.map((v) => (
          <button
            key={v.key}
            type="button"
            role="tab"
            aria-selected={view === v.key}
            onClick={() => choose(v.key)}
            className={`flex h-11 items-center px-3 font-mono text-[0.75rem] uppercase tracking-[0.12em] md:h-9 ${
              view === v.key ? "rounded-[3px] bg-[var(--fg)] text-white" : "text-[var(--fg-dim)]"
            }`}
          >
            {v.label}
          </button>
        ))}
      </div>

      <div className="-mx-4 mt-3 flex items-center gap-2 overflow-x-auto px-4 pb-1 md:mx-0 md:px-0">
        <button
          type="button"
          onClick={() => setLateOpen(true)}
          disabled={late.length === 0}
          className={`${chip} ${late.length ? "border-[var(--color-signal)] bg-[var(--color-signal-wash)] text-[var(--signal-ink)]" : "border-[var(--hairline)] text-[var(--fg-faint)]"}`}
        >
          Late {late.length}
        </button>
        <button
          type="button"
          onClick={() => setTrayOpen(true)}
          className={`${chip} border-[var(--color-jx)] bg-[var(--color-jx-wash)] text-[var(--color-jx-deep)] lg:hidden`}
        >
          Unscheduled {unscheduled.length}
        </button>
        <button
          type="button"
          onClick={() => setSearching((s) => !s)}
          aria-pressed={searching || !!q}
          className={`${chip} ${q ? "border-[var(--fg)] text-[var(--fg)]" : "border-[var(--hairline)] bg-[var(--panel)] text-[var(--fg-dim)]"}`}
        >
          ⌕ Search{q ? ": " + q : ""}
        </button>
        <select
          value={client}
          onChange={(e) => setClient(e.target.value)}
          aria-label="Client"
          className={`${chip} border-[var(--hairline)] bg-[var(--panel)] pr-2 normal-case tracking-normal text-[var(--fg-dim)]`}
        >
          <option value="all">All clients</option>
          <option value="none">Not linked</option>
          {links.map((c) => (
            <option key={c.id} value={`c:${c.id}`}>
              {c.name}
            </option>
          ))}
        </select>
      </div>
      {searching && (
        <input
          autoFocus
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search tasks"
          aria-label="Search tasks"
          className="mt-2 h-11 w-full rounded-[4px] border border-[var(--hairline)] bg-[var(--panel)] px-3 text-sm md:max-w-sm"
        />
      )}

      {placing && (
        <div className="mt-3 flex items-center justify-between gap-3 rounded-[4px] border border-[var(--color-jx)] bg-[var(--color-jx-wash)] px-3 py-2 text-sm">
          <span>
            Tap a day or an hour for <strong className="font-medium">{placing.title}</strong>.
          </span>
          <button type="button" onClick={() => setPlacing(null)} className="h-11 px-2 font-mono text-[0.75rem] uppercase tracking-[0.1em]">
            Cancel
          </button>
        </div>
      )}

      <div className="mt-4 flex items-start gap-4">
        <div className="min-w-0 flex-1">
          {view === "month" ? MonthView() : view === "list" ? ListView() : GridView()}
        </div>

        {/* On a wide screen the tray is always there to drag from. */}
        {view !== "list" && (
          <aside
            className="hidden w-72 shrink-0 rounded-[6px] border border-[var(--hairline)] bg-[var(--panel)] lg:block"
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              const t = dropTask(e);
              if (t && t.due_on) place(t, null, null);
            }}
          >
            <div className="border-b border-[var(--hairline)] px-4 py-3">
              <h2 className="h-display text-lg">Unscheduled</h2>
              <p className="mt-1 text-xs text-[var(--fg-dim)]">Drag a task into a day or an hour. Drop one back here to take it off the calendar.</p>
            </div>
            <ul className="max-h-[calc(100dvh-20rem)] overflow-y-auto">
              {unscheduled.length === 0 && <li className="px-4 py-6 text-center text-sm text-[var(--fg-faint)]">Everything has a day.</li>}
              {unscheduled.map((t) => (
                <Pickable
                  key={t.id}
                  t={t}
                  actions={
                    <button type="button" className={miniBtn} onClick={() => setPlacing(t)}>
                      Place
                    </button>
                  }
                />
              ))}
            </ul>
          </aside>
        )}
      </div>

      {/* The phone's way to add: one button, a modal. */}
      <button
        type="button"
        aria-label="Add a task"
        onClick={() => setAddStart({ due_on: view === "list" ? null : selected === now ? now : selected })}
        className="fixed bottom-[4.75rem] right-4 z-30 flex h-14 w-14 items-center justify-center rounded-[6px] bg-[var(--fg)] text-2xl text-white md:hidden"
      >
        +
      </button>

      <Sheet open={lateOpen} onClose={() => setLateOpen(false)} title={`Late · ${late.length}`} note="Oldest first. Send each one to a day, or all of them to today.">
        <ul className="rounded-[4px] border border-[var(--hairline)]">
          {late.map((t) => (
            <Pickable
              key={t.id}
              t={t}
              actions={
                <>
                  <button type="button" className={miniBtn} onClick={() => place(t, now, t.due_time)}>
                    Today
                  </button>
                  <button type="button" className={miniBtn} onClick={() => place(t, tomorrow, t.due_time)}>
                    Tomorrow
                  </button>
                </>
              }
            />
          ))}
        </ul>
        {late.length > 1 && (
          <button
            type="button"
            onClick={() => {
              late.forEach((t) => place(t, now, t.due_time));
              setLateOpen(false);
              toast.success(`${late.length} tasks moved to today.`);
            }}
            className="btn-primary mt-3 flex h-11 w-full"
          >
            Move all to today
          </button>
        )}
      </Sheet>

      <Sheet open={trayOpen} onClose={() => setTrayOpen(false)} title={`Unscheduled · ${unscheduled.length}`} note="Tap Place, then tap a day or an hour.">
        <ul className="rounded-[4px] border border-[var(--hairline)]">
          {unscheduled.length === 0 && <li className="px-4 py-6 text-center text-sm text-[var(--fg-faint)]">Everything has a day.</li>}
          {unscheduled.map((t) => (
            <Pickable
              key={t.id}
              t={t}
              actions={
                <button
                  type="button"
                  className={miniBtn}
                  onClick={() => {
                    setPlacing(t);
                    setTrayOpen(false);
                  }}
                >
                  Place
                </button>
              }
            />
          ))}
        </ul>
      </Sheet>

      <NewTask
        open={!!addStart}
        links={links}
        start={{ due_on: addStart?.due_on ?? null, due_time: addStart?.due_time ?? null }}
        onClose={() => setAddStart(null)}
        onUseTemplate={() => {
          setAddStart(null);
          setTplOpen(true);
        }}
        onAdd={async (input) => {
          const task = await admin.createTask(null, input);
          put(task);
          setAddStart(null);
          toast.success(task.due_on ? `Added - ${when(task.due_on).label}` : "Added - Unscheduled");
        }}
      />
      <UseTemplate open={tplOpen} onClose={() => setTplOpen(false)} initialId={null} links={links} onApplied={(made) => setTasks((l) => [...(l ?? []), ...made])} />

      <TaskDrawer
        task={opened}
        links={links}
        onSaved={saved}
        onDeleted={(task) => {
          setOpenId(null);
          setTasks((l) => l?.filter((t) => t.id !== task.id) ?? l);
        }}
        onClose={() => setOpenId(null)}
      />
    </div>
  );
}
