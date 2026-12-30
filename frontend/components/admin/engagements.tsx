"use client";

import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";

import { DateInput } from "@/components/admin/date-input";
import { Attachments } from "@/components/admin/attachments";
import { Modal, ModalClose, ModalFoot } from "@/components/admin/modal";
import { useConfirm } from "@/components/admin/confirm";
import { billedOn } from "@/components/admin/billed";
import { createDocumentGuarded } from "@/components/admin/guarded-create";
import { Field } from "@/components/admin/fields";
import { Bar, COLUMN_HEAD, Icon, PANEL, ROW, RowChevron } from "@/components/admin/client-parts";
import { Tag } from "@/components/admin/surface";
import { Tasks, sortTasks } from "@/components/admin/tasks";
import { useToast } from "@/components/admin/toast";
import { AvatarStack, MyShareLine, WorkTeamPanel } from "@/components/admin/work-team";
import { useAdminUser } from "@/app/admin/(panel)/layout";
import {
  admin,
  can,
  ApiError,
  BILLINGS,
  emptyEngagement,
  ENGAGEMENT_STATUSES,
  type Billing,
  type PaymentTiming,
  type BillingDocument,
  type Client,
  type Engagement,
  type EngagementInput,
  type EngagementStatus,
  type WorkTeam,
  type WorkType,
} from "@/lib/admin/client";
import { decimal } from "@/lib/admin/decimal";

/**
 * The work done for one client, edited in place.
 *
 * No page of its own per piece of work, and no list of everyone's work: a
 * project only makes sense next to the client paying for it, so it opens
 * as a row on their page and closes again there.
 */

const STATUS_LABEL: Record<EngagementStatus, string> = {
  planned: "Planned",
  active: "Active",
  paused: "Paused",
  done: "Done",
  cancelled: "Cancelled",
};

/** Only the states that want the eye get a colour; the rest stay quiet. */
const STATUS_TAG: Record<EngagementStatus, "blue" | "dim" | "signal" | "green"> = {
  planned: "dim",
  active: "blue",
  paused: "signal",
  done: "green",
  cancelled: "dim",
};

/** The list lines up in columns once there is room for them. */
const WORK_COLUMNS = "gap-x-4 xl:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_9rem_8rem] xl:gap-x-6";

const BILLING_LABEL: Record<Billing, string> = {
  one_off: "One-off",
  monthly: "Monthly",
};

function money(amount: string | null, currency: string): string | null {
  if (amount === null) return null;
  const n = Number(amount);
  if (!Number.isFinite(n)) return `${amount} ${currency}`;
  return `${n.toLocaleString("en-GB", { minimumFractionDigits: n % 1 ? 2 : 0 })} ${currency}`;
}

const day = (iso: string | null) =>
  iso
    ? new Date(`${iso}T00:00:00`).toLocaleDateString("en-GB", {
        day: "numeric",
        month: "short",
        year: "numeric",
      })
    : null;

const openTasks = (e: Engagement) => e.tasks.filter((t) => !t.done_at).length;

function span(from: string | null, to: string | null): string | null {
  const a = day(from);
  const b = day(to);
  if (a && b) return `${a} → ${b}`;
  if (a) return `From ${a}`;
  if (b) return `Due ${b}`;
  return null;
}

/**
 * What the choice means for this work, in its own dates: months run from
 * the day it started, so begun on the 27th, each month is paid on the 27th.
 */
function timingHint(startsOn: string | null, timing: PaymentTiming): string {
  const day = startsOn ? Number(startsOn.slice(8, 10)) : null;
  if (!day) {
    return timing === "end"
      ? "Due on the last day of each month. Set “Running since” to bill from that day instead."
      : "Due on the 1st of each month. Set “Running since” to bill from that day instead.";
  }
  const nth = `${day}${[1, 21, 31].includes(day) ? "st" : [2, 22].includes(day) ? "nd" : [3, 23].includes(day) ? "rd" : "th"}`;
  return timing === "end"
    ? `Months run from the ${nth}; each invoice is due on the ${nth} that closes its month.`
    : `Months run from the ${nth}; each invoice is due on the ${nth} that opens its month.`;
}

const ACT =
  "btn-secondary";
const ACT_PRIMARY =
  "btn-primary";

const inputFrom = (e: Engagement): EngagementInput => ({
  title: e.title,
  status: e.status,
  billing: e.billing,
  payment_timing: e.payment_timing,
  budget: e.budget,
  starts_on: e.starts_on,
  ends_on: e.ends_on,
  description: e.description,
  work_type_ids: e.work_types.map((t) => t.id),
});

/** What runs comes first; what is over goes last. */
const STATUS_ORDER: EngagementStatus[] = ["active", "planned", "paused", "done", "cancelled"];
const over = (e: Engagement) => e.status === "done" || e.status === "cancelled";

const lateTasks = (e: Engagement) => {
  const today = new Date().toLocaleDateString("en-CA");
  return over(e) ? 0 : e.tasks.filter((t) => !t.done_at && t.due_on && t.due_on < today).length;
};

const nextTask = (e: Engagement) => sortTasks(e.tasks).find((t) => !t.done_at) ?? null;

/** One line that says where this work stands, task-first. */
function workSentence(e: Engagement): { head: string; tail: string | null } {
  if (e.status === "cancelled") return { head: "Cancelled.", tail: null };
  const todo = e.tasks.filter((t) => !t.done_at);
  if (e.status === "done") {
    return {
      head: `Marked done${e.ends_on ? ` - finished ${day(e.ends_on)}` : ""}.`,
      tail: null,
    };
  }
  if (todo.length === 0) {
    return { head: "No tasks left.", tail: "Details and files are inside." };
  }
  const next = todo[0];
  const bits = [
    next.status !== "todo" ? next.status : null,
    next.due_on ? `due ${day(next.due_on)}` : null,
  ]
    .filter(Boolean)
    .join(", ");
  return {
    head: `${todo.length} ${todo.length === 1 ? "task" : "tasks"} left`,
    tail: `- next: ${next.title}${bits ? `, ${bits}` : ""}.`,
  };
}

export function Engagements({
  client,
  signalNew,
  onRows,
  onInvoiced,
}: {
  client: Client;
  signalNew?: number;
  /** Tells the page the work changed: "+ Invoice" and Logins read from it. */
  onRows?: (rows: Engagement[]) => void;
  onInvoiced?: (doc: BillingDocument) => void;
}) {
  const [rows, setRows] = useState<Engagement[]>(client.engagements ?? []);
  useEffect(() => onRows?.(rows), [rows, onRows]);
  const [open, setOpen] = useState<number | "new" | null>(null);
  const [types, setTypes] = useState<WorkType[]>([]);
  const user = useAdminUser();
  const mayManage = can(user, "clients.manage");
  // The API leaves prices out for a role without money: that is not "no price".
  const seesMoney = can(user, "money.view");
  const sorted = [...rows].sort((a, b) => STATUS_ORDER.indexOf(a.status) - STATUS_ORDER.indexOf(b.status));

  /* The page's "+ Work" quick action bumps this after switching tabs. */
  const [seenSignal, setSeenSignal] = useState(0);
  if (signalNew && signalNew !== seenSignal) {
    setSeenSignal(signalNew);
    setOpen("new");
  }

  // Fetched when the first dialog opens, not on page load: most visits to
  // a client are to read, and only the editor needs the list.
  useEffect(() => {
    if (open === null || types.length) return;
    let live = true;
    admin.workTypes().then(
      (t) => live && setTypes(t),
      () => {},
    );
    return () => {
      live = false;
    };
  }, [open, types.length]);

  const opened = typeof open === "number" ? rows.find((r) => r.id === open) ?? null : null;

  return (
    <>
      <section aria-label="Work" className={PANEL}>
        {rows.length === 0 ? (
          <div className="flex flex-col items-center px-5 py-12 text-center">
            <span className="grid size-11 place-items-center rounded-full bg-[var(--color-jx-wash)] text-[var(--link)]">
              <Icon name="work" className="size-5" />
            </span>
            <p className="mt-3 text-sm font-medium">No work yet</p>
            {mayManage && (
              <>
                <p className="mt-1 text-sm text-[var(--fg-dim)]">A name is enough to start.</p>
                <button type="button" onClick={() => setOpen("new")} className="btn-primary mt-4">
                  Add the first work
                </button>
              </>
            )}
          </div>
        ) : (
          <>
            <div aria-hidden="true" className={`hidden xl:grid ${WORK_COLUMNS} ${COLUMN_HEAD}`}>
              <span>Work</span>
              <span>Tasks</span>
              <span className="text-right">{seesMoney && "Price"}</span>
              <span>Status</span>
            </div>
            <ul>
              {sorted.map((row) => {
                const left = over(row) ? 0 : openTasks(row);
                const late = lateTasks(row);
                const next = left > 0 ? nextTask(row) : null;
                const doneCount = row.tasks.length - openTasks(row);
                const price = money(row.budget, client.currency);
                return (
                  <li key={row.id} className="border-t border-[var(--hairline)] first:border-t-0">
                    <button
                      type="button"
                      onClick={() => setOpen(row.id)}
                      className={`grid grid-cols-[minmax(0,1fr)_auto] items-center gap-y-2.5 ${WORK_COLUMNS} ${ROW}`}
                    >
                      <span className="min-w-0">
                        <span className={`block truncate text-sm font-medium ${over(row) ? "text-[var(--fg-dim)]" : ""}`}>
                          {row.title}
                        </span>
                        <span className="mt-0.5 block text-xs text-[var(--fg-dim)]">
                          {price && (
                            <span className="tabular-nums xl:hidden">
                              {price}
                              {row.billing === "monthly" ? " a month" : ""} ·{" "}
                            </span>
                          )}
                          {[
                            row.work_types.map((t) => t.name).join(", ") || null,
                            row.billing === "monthly"
                              ? row.starts_on
                                ? `Monthly since ${day(row.starts_on)}`
                                : "Monthly"
                              : (span(row.starts_on, row.ends_on) ?? "One-off"),
                            row.attachments.length
                              ? `${row.attachments.length} ${row.attachments.length === 1 ? "file" : "files"}`
                              : null,
                          ]
                            .filter(Boolean)
                            .join(" · ")}
                        </span>
                      </span>

                      {/* How far along, and what comes next. */}
                      <span className="min-w-0 text-xs text-[var(--fg-dim)] max-xl:order-last max-xl:col-span-2">
                        {row.tasks.length === 0 ? (
                          <span className="text-[var(--fg-faint)] max-xl:hidden">No tasks</span>
                        ) : (
                          <>
                            <span className="flex items-center gap-2.5 whitespace-nowrap">
                              <Bar
                                value={doneCount}
                                of={row.tasks.length}
                                done={doneCount === row.tasks.length}
                                className="w-24 shrink-0"
                              />
                              <span className="tabular-nums">
                                {doneCount} of {row.tasks.length} done
                              </span>
                              {late > 0 && (
                                <span className="font-medium text-[var(--signal-ink)]">{late} late</span>
                              )}
                            </span>
                            {next && <span className="mt-1 block truncate">Next: {next.title}</span>}
                          </>
                        )}
                      </span>

                      <span className="hidden text-right text-sm tabular-nums xl:block">
                        {price ?? (seesMoney && <span className="text-[var(--fg-faint)]">No price</span>)}
                        {price && row.billing === "monthly" && (
                          <span className="block text-xs text-[var(--fg-dim)]">a month</span>
                        )}
                      </span>
                      <span className="flex items-center justify-between gap-3">
                        <Tag text={STATUS_LABEL[row.status]} tone={STATUS_TAG[row.status]} />
                        <RowChevron />
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </section>

      {/* A piece of work opens as a dialog, never as an expanding row: the
          list stays the list, and the work gets the whole stage. */}
      <Modal
        open={open !== null}
        onClose={() => setOpen(null)}
        label={open === "new" ? "New work" : (opened?.title ?? "Work")}
        wide
        huge={open !== "new"}
        guard
      >
        {open === "new" ? (
          <div>
            <div className="max-h-[calc(100dvh-10rem)] overflow-y-auto px-6 pt-6 pb-4">
              <p className="font-mono text-[0.75rem] uppercase tracking-[0.14em] text-[var(--fg-faint)]">
                New work
              </p>
              <div className="mt-4">
                <DetailsForm
                  client={client}
                  types={types}
                  value={emptyEngagement()}
                  onCancel={() => setOpen(null)}
                  onSave={async (input) => {
                    const created = await admin.createEngagement(client.id, { ...input, budget: input.budget ? decimal(input.budget) : null });
                    setRows((r) => [created, ...r]);
                    setOpen(null);
                  }}
                />
              </div>
            </div>
            <ModalFoot />
          </div>
        ) : (
          opened && (
            <WorkModal
              client={client}
              engagement={opened}
              types={types}
              onInvoiced={(doc) => {
                setOpen(null);
                onInvoiced?.(doc);
              }}
              onChanged={(next) => setRows((r) => r.map((x) => (x.id === next.id ? next : x)))}
              onDeleted={async () => {
                await admin.removeEngagement(opened.id);
                setRows((r) => r.filter((x) => x.id !== opened.id));
                setOpen(null);
              }}
            />
          )
        )}
      </Modal>
    </>
  );
}

/**
 * The dialog for one piece of work, with a sidebar that is the section
 * navigation: Tasks, Details and price, Files. The sidebar also carries
 * what is always true about the work — its name, status, price, dates —
 * and the state actions, so the wide panel only ever holds one section.
 *
 * On a phone the dialog is the whole screen: the sections live behind a
 * drawer, the close stays in the top bar, and the panel shows one
 * section at a time, same as desktop.
 */
type WorkSection = "tasks" | "details" | "files" | "team";

/* Line icons for the section navigation: always next to the label, never
   alone - an icon reinforces the word, it does not replace it. */
const NAV_ICON = "h-3.5 w-3.5 shrink-0";
const iconProps = {
  viewBox: "0 0 16 16",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.5,
  strokeLinecap: "round",
  strokeLinejoin: "round",
  className: NAV_ICON,
  "aria-hidden": true,
} as const;
const TasksIcon = () => (
  <svg {...iconProps}>
    <rect x="1.5" y="1.5" width="13" height="13" rx="2" />
    <path d="M5 8.2l2 2 4-4.4" />
  </svg>
);
const DetailsIcon = () => (
  <svg {...iconProps}>
    <path d="M2.5 2.5h5l6 6-5 5-6-6v-5z" />
    <circle cx="6" cy="6" r="1.1" fill="currentColor" stroke="none" />
  </svg>
);
const TeamIcon = () => (
  <svg {...iconProps}>
    <circle cx="6" cy="5.5" r="2.2" />
    <path d="M1.8 13c0-2.3 1.9-3.8 4.2-3.8s4.2 1.5 4.2 3.8" />
    <circle cx="11.5" cy="6.2" r="1.7" />
    <path d="M11.5 9.6c1.7 0 2.9 1.1 2.9 2.9" />
  </svg>
);
const FilesIcon = () => (
  <svg {...iconProps}>
    <path d="M2 4.5a1 1 0 0 1 1-1h3.2l1.6 1.8H13a1 1 0 0 1 1 1V11a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V4.5z" />
  </svg>
);

function WorkModal({
  client,
  engagement,
  types,
  onChanged,
  onInvoiced,
  onDeleted,
}: {
  client: Client;
  engagement: Engagement;
  types: WorkType[];
  onChanged: (next: Engagement) => void;
  onInvoiced?: (doc: BillingDocument) => void;
  onDeleted: () => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  const [section, setSection] = useState<WorkSection>("tasks");
  const [navOpen, setNavOpen] = useState(false);
  const [detailsDirty, setDetailsDirty] = useState(false);
  // The team is only for people who manage the team; others never see the section.
  const adminUser = useAdminUser();
  const canManage = can(adminUser, "clients.manage");
  const canInvoice = can(adminUser, "money.manage");
  const canTeam = !!adminUser?.permissions?.includes("team.manage");
  const [team, setTeam] = useState<WorkTeam | null>(null);
  const [teamError, setTeamError] = useState<string | null>(null);
  useEffect(() => {
    if (!canTeam || !engagement.id) return;
    let live = true;
    admin
      .workTeam(engagement.id)
      .then((t) => live && setTeam(t))
      .catch(() => live && setTeamError("Could not load the team."));
    return () => {
      live = false;
    };
  }, [canTeam, engagement.id]);
  const ask = useConfirm();
  const toast = useToast();
  const sentence = workSentence(engagement);

  async function saveStatus(status: EngagementStatus, done: string) {
    setBusy(true);
    try {
      onChanged(await admin.updateEngagement(engagement.id, { ...inputFrom(engagement), status }));
      toast.success(done);
    } catch (e) {
      toast.error(e, "That did not work.");
    } finally {
      setBusy(false);
    }
  }

  async function newInvoice() {
    // Making one leaves this dialog, and what was typed in the details with it.
    if (
      detailsDirty &&
      !(await ask({
        title: "Leave the details unsaved?",
        body: "What you changed under Details and price is not saved yet.",
        confirmLabel: "Leave them",
        cancelLabel: "Go back",
      }))
    ) {
      return;
    }
    // What is already billed on it decides the next invoice: the rest, never the whole again.
    const { billed, left, full, invoices } = billedOn(engagement, client.documents ?? []);
    const oneOff = engagement.billing === "one_off";
    if (oneOff && full) {
      const sure = await ask({
        title: "Everything on this work is already billed",
        body: `${money(String(billed), client.currency)} is on ${invoices.map((d) => d.number ?? "a draft").join(", ")}. A new invoice starts empty, for something extra.`,
        confirmLabel: "Start an empty one",
      });
      if (!sure) return;
    }
    setBusy(true);
    try {
      const made = await createDocumentGuarded(ask, client.id, {
        type: "invoice",
        engagement_id: engagement.id,
        preset: !oneOff ? "month" : full ? undefined : billed > 0 ? "balance" : "full",
      });
      if (!made) return;
      onInvoiced?.(made);
      toast.success(
        oneOff && billed > 0 && !full
          ? `Draft invoice made for the ${money(String(left), client.currency)} left.`
          : "Draft invoice made.",
        "Check it, then issue it.",
      );
    } catch (e) {
      toast.error(e, "Could not start the invoice.");
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (
      !(await ask({
        title: `Delete "${engagement.title || "this work"}"?`,
        body: "Its files go with it. Work that has been quoted or invoiced cannot be deleted — mark it cancelled instead.",
        confirmLabel: "Delete",
        tone: "danger",
      }))
    ) {
      return;
    }
    setBusy(true);
    try {
      await onDeleted();
      toast.success(`“${engagement.title.trim() || "The work"}” deleted.`);
    } catch (e) {
      toast.error(e, "Could not delete it.");
      setBusy(false);
    }
  }

  const kinds = engagement.work_types.map((t) => t.name).join(", ");
  const todo = openTasks(engagement);
  const monthly = engagement.billing === "monthly";

  /* The moves the work can make from where it stands now. */
  const stateActions: { label: string; run: () => void }[] =
    engagement.status === "active"
      ? [
          { label: "Pause", run: () => saveStatus("paused", "Paused.") },
          { label: "Mark done", run: () => saveStatus("done", "Marked done.") },
        ]
      : engagement.status === "paused"
        ? [
            { label: "Resume", run: () => saveStatus("active", "Running again.") },
            { label: "Mark done", run: () => saveStatus("done", "Marked done.") },
          ]
        : engagement.status === "planned"
          ? [{ label: "Start", run: () => saveStatus("active", "Started.") }]
          : [{ label: "Reopen", run: () => saveStatus("active", "Running again.") }];

  const navItem = (key: WorkSection, label: string, icon: ReactNode, meta?: string) => {
    const active = section === key;
    return (
      <button
        key={key}
        type="button"
        aria-current={active ? "page" : undefined}
        onClick={() => {
          setSection(key);
          setNavOpen(false);
        }}
        className={`flex w-full items-center gap-2.5 border-b border-[var(--hairline)] border-l-2 px-3 py-2.5 text-left text-sm transition-colors ${
          active
            ? "border-l-[var(--link)] bg-[var(--panel)] font-medium text-[var(--fg)]"
            : "border-l-transparent text-[var(--fg-dim)] hover:text-[var(--fg)]"
        }`}
      >
        <span className={active ? "text-[var(--link)]" : undefined}>{icon}</span>
        <span className="min-w-0 flex-1">{label}</span>
        {meta && (
          <span
            className={`shrink-0 font-mono text-[0.75rem] uppercase tracking-[0.12em] ${
              active ? "text-[var(--link)]" : "text-[var(--fg-faint)]"
            }`}
          >
            {meta}
          </span>
        )}
      </button>
    );
  };

  /* The sidebar is the section navigation only: what the work is lives
     in the navbar above, what it costs and when it started too. */
  const sideNav = (
    <div className="flex h-full flex-col p-4">
      <nav aria-label="Work sections" className="border-t border-[var(--hairline)]">
        {navItem("tasks", "Tasks", <TasksIcon />, todo > 0 ? `${todo} left` : undefined)}
        {canManage && navItem("details", "Details and price", <DetailsIcon />, detailsDirty ? "Unsaved" : undefined)}
        {navItem(
          "files",
          "Files",
          <FilesIcon />,
          engagement.attachments.length ? String(engagement.attachments.length) : undefined,
        )}
        {canTeam && navItem("team", "Team", <TeamIcon />, team ? String(team.team.length) : undefined)}
      </nav>

      <div className="mt-4 space-y-2">
        {canManage && stateActions.map((a) => (
          <button
            key={a.label}
            type="button"
            disabled={busy}
            className={`${ACT} w-full`}
            onClick={a.run}
          >
            {a.label}
          </button>
        ))}
      </div>

      {canManage && (
        <div className="mt-auto pt-6">
          <button
            type="button"
            disabled={busy}
            onClick={remove}
            className="tap-link text-xs text-[var(--fg-dim)] hover:text-[var(--signal-ink)]"
          >
            Delete this work
          </button>
        </div>
      )}
    </div>
  );

  const charging = [
    BILLING_LABEL[engagement.billing],
    engagement.budget !== null
      ? `${money(engagement.budget, client.currency)}${monthly ? " a month" : ""}`
      : null,
  ]
    .filter(Boolean)
    .join(" · ");
  const started = engagement.starts_on ? day(engagement.starts_on) : "Not set";

  return (
    <div className="relative flex h-full flex-col sm:h-[min(42rem,calc(100dvh-4rem))]">
      {/* The desktop navbar: what this work is, its price and its dates,
          full width above the two areas below. */}
      <div className="hidden items-center gap-4 border-b border-[var(--hairline)] px-6 py-3 sm:flex">
        <div className="min-w-0">
          <p className="font-mono text-[0.75rem] uppercase tracking-[0.14em] text-[var(--fg-faint)]">
            Work{kinds ? ` · ${kinds}` : ""}
          </p>
          <h3 className="mt-0.5 flex items-center gap-2.5 font-display text-lg font-semibold tracking-[-0.01em]">
            <span className="truncate">{engagement.title}</span>
            <Tag text={STATUS_LABEL[engagement.status]} tone={STATUS_TAG[engagement.status]} />
          </h3>
        </div>
        <div className="ml-auto flex shrink-0 items-center gap-7">
          {!canTeam && engagement.id ? <MyShareLine workId={engagement.id} /> : null}
          {canTeam && (
            <span>
              <span className="block font-mono text-[0.75rem] uppercase tracking-[0.14em] text-[var(--fg-faint)]">Team</span>
              <span className="-ml-1.5 mt-0.5 block">
                <AvatarStack team={team} onOpen={() => setSection("team")} />
              </span>
            </span>
          )}
          <span>
            <span className="block font-mono text-[0.75rem] uppercase tracking-[0.14em] text-[var(--fg-faint)]">
              Charging
            </span>
            <span className="mt-0.5 block text-sm tabular-nums">{charging}</span>
          </span>
          <span>
            <span className="block font-mono text-[0.75rem] uppercase tracking-[0.14em] text-[var(--fg-faint)]">
              {monthly ? "Running since" : "Started"}
            </span>
            <span className="mt-0.5 block text-sm text-[var(--fg-dim)]">{started}</span>
          </span>
        </div>
      </div>

      {/* The phone top bar: sections behind a drawer, close always here. */}
      <div className="flex items-center gap-3 border-b border-[var(--hairline)] px-4 py-3 sm:hidden">
        <button
          type="button"
          onClick={() => setNavOpen(true)}
          aria-expanded={navOpen}
          aria-label="Sections"
          className="grid size-11 shrink-0 place-items-center rounded-md border border-[var(--hairline)] text-lg leading-none text-[var(--fg-dim)]"
        >
          ☰
        </button>
        <span className="min-w-0 flex-1 truncate text-sm font-medium">{engagement.title}</span>
        <Tag text={STATUS_LABEL[engagement.status]} tone={STATUS_TAG[engagement.status]} />
        <ModalClose className="grid size-11 shrink-0 place-items-center rounded-md border border-[var(--hairline)] text-sm leading-none text-[var(--fg-dim)] hover:text-[var(--fg)]" />
      </div>

      {/* The phone's fact line: the navbar's facts, one quiet row. */}
      <p className="border-b border-[var(--hairline)] px-4 py-1.5 font-mono text-[0.75rem] uppercase tracking-[0.1em] text-[var(--fg-faint)] sm:hidden">
        {charging} · {monthly ? "Running since" : "Started"} {started}
      </p>

      <div className="relative flex min-h-0 flex-1">
        <aside className="hidden w-56 shrink-0 overflow-y-auto border-r border-[var(--hairline)] bg-[var(--color-ink-wash)] sm:block">
          {sideNav}
        </aside>

        <div className="flex min-w-0 flex-1 flex-col overflow-hidden bg-[var(--ground)]">
          {section === "tasks" && (
            <div className="flex-1 overflow-y-auto px-5 py-5 sm:px-6">
              <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
                <p className="text-sm leading-relaxed">
                  <span className="font-medium">{sentence.head}</span>
                  {sentence.tail ? (
                    <span className="text-[var(--fg-dim)]"> {sentence.tail}</span>
                  ) : null}
                </p>
                {canInvoice && (
                  <button type="button" disabled={busy} className={ACT} onClick={newInvoice}>
                    New invoice for this work
                  </button>
                )}
              </div>
              <div className="mt-4">
                <Tasks engagement={engagement} onChanged={onChanged} />
              </div>
            </div>
          )}

          {/* Kept while another section is open, so nothing typed is lost. */}
          {canManage && (
            <DetailsForm
              hidden={section !== "details"}
              onDirtyChange={setDetailsDirty}
              client={client}
              types={types}
              engagement={engagement}
              value={inputFrom(engagement)}
              wide
              onChanged={onChanged}
              onSave={async (input) => {
                onChanged(await admin.updateEngagement(engagement.id, { ...input, budget: input.budget ? decimal(input.budget) : null }));
              }}
            />
          )}

          {section === "team" && canTeam && (
            <WorkTeamPanel workId={engagement.id} team={team} error={teamError} onChange={setTeam} />
          )}

          {section === "files" && (
            <div className="flex-1 overflow-y-auto px-5 py-5 sm:px-6">
              <Attachments engagement={engagement} onChanged={onChanged} />
            </div>
          )}
        </div>

        {/* The phone's section drawer: the same sidebar over the panel,
            under the top bar, whose close stays reachable. */}
        {navOpen && (
          <div className="absolute inset-0 z-10 sm:hidden">
            <div
              className="absolute inset-0 bg-[color-mix(in_oklab,var(--ground)_45%,transparent)]"
              onClick={() => setNavOpen(false)}
            />
            <div className="absolute inset-y-0 left-0 w-[85%] overflow-y-auto border-r border-[var(--hairline)] bg-[var(--color-ink-wash)]">
              <div className="border-b border-[var(--hairline)] px-4 py-3">
                <button
                  type="button"
                  onClick={() => setNavOpen(false)}
                  className="link-action"
                >
                  ← Back
                </button>
              </div>
              {sideNav}
            </div>
          </div>
        )}
      </div>

      <ModalFoot className="hidden sm:flex" />
    </div>
  );
}

/**
 * The details form for a piece of work. Used on its own when adding, and
 * inside the "Details and price" fold once the work exists.
 */
function DetailsForm({
  client,
  types,
  engagement,
  value,
  onSave,
  onCancel,
  onChanged,
  onDirtyChange,
  hidden,
  wide,
}: {
  client: Client;
  types: WorkType[];
  engagement?: Engagement;
  value: EngagementInput;
  onSave: (input: EngagementInput) => Promise<void>;
  onCancel?: () => void;
  onChanged?: (next: Engagement) => void;
  /** Lets the section list say something here is not saved. */
  onDirtyChange?: (dirty: boolean) => void;
  hidden?: boolean;
  /** In the wide dialog panel the fields spread over three columns. */
  wide?: boolean;
}) {
  const [input, setInput] = useState<EngagementInput>(value);
  /*
   * The work can change while this stays open: Pause and Mark done sit beside
   * it. What was not touched here follows; what was typed stays typed.
   */
  const [base, setBase] = useState<EngagementInput>(value);
  const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
  if (engagement && !same(base, value)) {
    setBase(value);
    setInput((i) =>
      Object.fromEntries(
        (Object.keys(value) as (keyof EngagementInput)[]).map((k) => [k, same(i[k], base[k]) ? value[k] : i[k]]),
      ) as EngagementInput,
    );
  }
  const dirty = !same(input, base);
  useEffect(() => onDirtyChange?.(dirty), [dirty, onDirtyChange]);
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [busy, setBusy] = useState(false);
  const toast = useToast();

  const err = (key: string) => errors[key]?.[0];
  const set = (key: keyof EngagementInput, v: string) =>
    setInput((i) => ({ ...i, [key]: v === "" ? null : v }));

  const monthly = input.billing === "monthly";

  const toggleType = (id: number) =>
    setInput((i) => ({
      ...i,
      work_type_ids: i.work_type_ids.includes(id)
        ? i.work_type_ids.filter((n) => n !== id)
        : [...i.work_type_ids, id],
    }));

  /* A retired kind still shows when this work already carries it. */
  const offered = types.filter((t) => t.is_active || input.work_type_ids.includes(t.id));

  async function submit() {
    setBusy(true);
    // Cleared before the request, not after: leaving the last rejection
    // under a field you have since fixed reads as a fresh complaint.
    setErrors({});
    try {
      await onSave(input);
      // What was sent is the new baseline, even where the server writes it its own way (2500 → 2500.00).
      setBase(input);
      toast.success(`“${input.title.trim() || "The work"}” saved.`);
    } catch (e) {
      if (e instanceof ApiError && e.status === 422) setErrors(e.errors);
      toast.error(e, "Saving failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      hidden={hidden}
      data-guard={dirty ? "dirty" : "clean"}
      className={wide ? "flex h-full min-h-0 flex-col [&[hidden]]:hidden" : undefined}
    >
      <div className={wide ? "flex-1 overflow-y-auto px-5 py-5 sm:px-6" : undefined}>
      <div className={`grid gap-5 sm:grid-cols-2 ${wide ? "lg:grid-cols-3" : ""}`}>
        <Field label="What is it" hint="A name you would say on the phone" error={err("title")}>
          <input
            className="admin-input"
            maxLength={160}
            value={input.title}
            aria-invalid={!!err("title")}
            onChange={(e) => setInput((i) => ({ ...i, title: e.target.value }))}
          />
        </Field>

        <Field label="Status" error={err("status")}>
          <select
            className="admin-input"
            value={input.status}
            onChange={(e) =>
              setInput((i) => ({ ...i, status: e.target.value as EngagementStatus }))
            }
          >
            {ENGAGEMENT_STATUSES.map((s) => (
              <option key={s} value={s}>
                {STATUS_LABEL[s]}
              </option>
            ))}
          </select>
        </Field>

        <div className={`sm:col-span-2 ${wide ? "lg:col-span-3" : ""}`}>
          <span className="mb-1.5 block font-mono text-[0.75rem] uppercase tracking-[0.14em] text-[var(--fg-faint)]">
            Kind of work
          </span>
          {offered.length === 0 ? (
            <p className="text-xs text-[var(--fg-faint)]">
              None set up yet —{" "}
              <Link
                href="/admin/settings/work-types"
                className="text-[var(--link)] hover:underline"
              >
                add them in Settings
              </Link>
              .
            </p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {offered.map((t) => {
                const on = input.work_type_ids.includes(t.id);
                return (
                  <button
                    key={t.id}
                    type="button"
                    aria-pressed={on}
                    onClick={() => toggleType(t.id)}
                    title={t.description ?? undefined}
                    data-ai-description={t.description ?? undefined}
                    className={`border px-3 py-1.5 text-sm transition-colors ${
                      on
                        ? "border-[var(--fg)] bg-[var(--fg)] text-[var(--ground)]"
                        : "border-[var(--hairline)] text-[var(--fg-dim)] hover:text-[var(--fg)]"
                    }`}
                  >
                    {t.name}
                  </button>
                );
              })}
            </div>
          )}
          <span className="mt-1.5 block text-[0.75rem] text-[var(--fg-faint)]">
            One job can be more than one — social media and platforms together,
            for instance.
          </span>
        </div>

        {/* How it is charged decides what the money and the dates mean, so
            it sits above both. */}
        <Field label="How it is charged" error={err("billing")}>
          <select
            className="admin-input"
            value={input.billing}
            onChange={(e) =>
              setInput((i) => ({ ...i, billing: e.target.value as Billing }))
            }
          >
            {BILLINGS.map((b) => (
              <option key={b} value={b}>
                {BILLING_LABEL[b]}
              </option>
            ))}
          </select>
        </Field>

        <Field
          label={monthly ? `Each month (${client.currency})` : `Budget (${client.currency})`}
          hint={monthly ? "What they pay every month, before tax" : "Agreed total, before tax"}
          error={err("budget")}
        >
          <input
            inputMode="decimal"
            className="admin-input tabular-nums"
            value={input.budget ?? ""}
            aria-invalid={!!err("budget")}
            onChange={(e) => set("budget", e.target.value.trim())}
          />
        </Field>

        <Field label={monthly ? "Running since" : "Starts"} error={err("starts_on")}>
          <DateInput
            className="admin-input"
            value={input.starts_on ?? ""}
            onChange={(e) => set("starts_on", e.target.value)}
          />
        </Field>
        <Field
          label={monthly ? "Stopped" : "Ends"}
          hint={monthly ? "Leave empty while it runs" : undefined}
          error={err("ends_on")}
        >
          <DateInput
            className="admin-input"
            value={input.ends_on ?? ""}
            aria-invalid={!!err("ends_on")}
            onChange={(e) => set("ends_on", e.target.value)}
          />
        </Field>

        {monthly && (
          <Field
            label="Each month is paid"
            hint={timingHint(input.starts_on, input.payment_timing)}
            error={err("payment_timing")}
          >
            <select
              className="admin-input"
              value={input.payment_timing}
              onChange={(e) =>
                setInput((i) => ({ ...i, payment_timing: e.target.value as PaymentTiming }))
              }
            >
              <option value="end">At the end of the month (after the work)</option>
              <option value="start">At the start of the month (in advance)</option>
            </select>
          </Field>
        )}

        <div className={`sm:col-span-2 ${wide ? "lg:col-span-3" : ""}`}>
          <Field label="What it covers" hint="Only you see this" error={err("description")}>
            <textarea
              rows={3}
              maxLength={5000}
              className="admin-input resize-y leading-relaxed"
              value={input.description ?? ""}
              onChange={(e) => set("description", e.target.value)}
            />
          </Field>
        </div>
      </div>
      </div>

      {/* In the wide panel the actions pin to the bottom, always reachable
          without scrolling the form. */}
      <div
        className={`flex flex-wrap items-center justify-between gap-3 ${
          wide
            ? "border-t border-[var(--hairline)] bg-[var(--panel)] px-6 py-3.5"
            : "mt-5"
        }`}
      >
        {/* The case study is written about work that happened, so it is
            started from here rather than picked from a list. */}
        {engagement ? (
          engagement.case_study ? (
            <span className="flex items-center gap-2 text-sm">
              <span className="text-[var(--fg-faint)]">Case study:</span>
              <Link
                href={`/admin/settings/case-studies/${engagement.case_study.slug}`}
                className="text-[var(--link)] underline-offset-4 hover:underline"
              >
                {engagement.case_study.title} ↗
              </Link>
              <span className="font-mono text-[0.75rem] uppercase tracking-[0.12em] text-[var(--fg-faint)]">
                {engagement.case_study.is_published ? "Published" : "Draft"}
              </span>
            </span>
          ) : (
            <CaseStudyStarter engagement={engagement} onChanged={onChanged} />
          )
        ) : (
          <span />
        )}
        <span className="flex items-center gap-3">
          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              disabled={busy}
              className="px-3 py-2 text-sm text-[var(--fg-dim)] hover:text-[var(--fg)]"
            >
              Cancel
            </button>
          )}
          <button
            type="button"
            onClick={submit}
            disabled={busy || !input.title.trim() || (!!engagement && !dirty)}
            className={ACT_PRIMARY}
          >
            {busy ? "Saving…" : engagement && !dirty ? "Saved" : "Save"}
          </button>
        </span>
      </div>
    </div>
  );
}

/** Starts the public page about this work and links the two. */
function CaseStudyStarter({
  engagement,
  onChanged,
}: {
  engagement: Engagement;
  onChanged?: (next: Engagement) => void;
}) {
  const toast = useToast();
  const [writing, setWriting] = useState(false);
  return (
    <span className="flex flex-wrap items-center gap-3">
      <button
        type="button"
        disabled={writing}
        onClick={async () => {
          setWriting(true);
          try {
            onChanged?.(await admin.createCaseStudy(engagement.id));
            toast.success("Case study started.");
          } catch (e) {
            toast.error(e, "Could not start it.");
          } finally {
            setWriting(false);
          }
        }}
        className={ACT}
      >
        {writing ? "Starting…" : "Write a case study"}
      </button>
      <span className="text-xs text-[var(--fg-faint)]">
        Starts a hidden page on the site, with the client and the name already filled in.
      </span>
    </span>
  );
}
