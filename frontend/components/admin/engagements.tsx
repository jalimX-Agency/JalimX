"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { DateInput } from "@/components/admin/date-input";
import { Attachments } from "@/components/admin/attachments";
import { chip, DIALOG, DIALOG_BODY, DialogFoot, DialogHead, Modal, ModalClose, QUIET_HOT } from "@/components/admin/modal";
import { useConfirm } from "@/components/admin/confirm";
import { billedOn } from "@/components/admin/billed";
import { createDocumentGuarded } from "@/components/admin/guarded-create";
import { Field } from "@/components/admin/fields";
import { type IconName, Bar, COLUMN_HEAD, Icon, PANEL, ROW, RowChevron } from "@/components/admin/client-parts";
import { RowMenu } from "@/components/admin/row-menu";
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
          <div className={DIALOG}>
            <DialogHead icon="work" title="New work" note={client.name} />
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
 * On a phone the dialog is the whole screen: the sections are tabs under the
 * title, and the state actions sit in the menu beside the close.
 */
type WorkSection = "tasks" | "details" | "files" | "team";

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
  const stateActions: { label: string; icon: IconName; run: () => void }[] =
    engagement.status === "active"
      ? [
          { label: "Pause", icon: "pause", run: () => saveStatus("paused", "Paused.") },
          { label: "Mark done", icon: "check", run: () => saveStatus("done", "Marked done.") },
        ]
      : engagement.status === "paused"
        ? [
            { label: "Resume", icon: "play", run: () => saveStatus("active", "Running again.") },
            { label: "Mark done", icon: "check", run: () => saveStatus("done", "Marked done.") },
          ]
        : engagement.status === "planned"
          ? [{ label: "Start", icon: "play", run: () => saveStatus("active", "Started.") }]
          : [{ label: "Reopen", icon: "play", run: () => saveStatus("active", "Running again.") }];

  const sections: { key: WorkSection; label: string; short?: string; icon: IconName; meta?: string }[] = [
    { key: "tasks", label: "Tasks", icon: "task", meta: todo > 0 ? String(todo) : undefined },
    ...(canManage
      ? [{ key: "details" as const, label: "Details and price", short: "Details", icon: "details" as const, meta: detailsDirty ? "Unsaved" : undefined }]
      : []),
    {
      key: "files",
      label: "Files",
      icon: "file",
      meta: engagement.attachments.length ? String(engagement.attachments.length) : undefined,
    },
    ...(canTeam
      ? [{ key: "team" as const, label: "Team", icon: "team" as const, meta: team ? String(team.team.length) : undefined }]
      : []),
  ];

  const charging = [
    BILLING_LABEL[engagement.billing],
    engagement.budget !== null
      ? `${money(engagement.budget, client.currency)}${monthly ? " a month" : ""}`
      : null,
  ]
    .filter(Boolean)
    .join(" · ");
  const started = engagement.starts_on ? `${monthly ? "since" : "started"} ${day(engagement.starts_on)}` : null;

  return (
    <div className="relative flex h-full flex-col sm:h-[min(42rem,calc(100dvh-4rem))]">
      <header className="flex flex-none items-center gap-3 border-b border-[var(--hairline)] py-3 pl-4 pr-2 sm:pl-6 sm:pr-4">
        <span className="grid size-10 shrink-0 place-items-center rounded-[6px] bg-[var(--color-jx-wash)] text-[var(--link)]">
          <Icon name="work" className="size-[1.125rem]" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="flex items-center gap-2.5 font-display text-lg font-semibold leading-tight tracking-[-0.01em]">
            <span className="truncate">{engagement.title}</span>
            <span className="max-sm:hidden">
              <Tag text={STATUS_LABEL[engagement.status]} tone={STATUS_TAG[engagement.status]} />
            </span>
          </h2>
          <p className="mt-0.5 truncate text-[0.8125rem] tabular-nums text-[var(--fg-dim)]">
            <span className="sm:hidden">{STATUS_LABEL[engagement.status]} · </span>
            {[charging, started, kinds].filter(Boolean).join(" · ")}
          </p>
        </div>
        {!canTeam && engagement.id ? (
          <span className="hidden sm:block">
            <MyShareLine workId={engagement.id} />
          </span>
        ) : null}
        {canTeam && (
          <span className="hidden sm:block">
            <AvatarStack team={team} onOpen={() => setSection("team")} />
          </span>
        )}
        {canManage && (
          <span className="sm:hidden">
            <RowMenu
              label="Actions for this work"
              items={[
                ...stateActions.map((a) => ({ label: a.label, icon: <Icon name={a.icon} />, run: a.run })),
                { label: "Delete this work", icon: <Icon name="remove" />, hot: true, run: remove },
              ]}
            />
          </span>
        )}
        <ModalClose className="grid size-11 shrink-0 place-items-center rounded-[6px] text-[var(--fg-dim)] hover:bg-[var(--color-ink-wash)] hover:text-[var(--fg)] sm:size-9">
          <Icon name="remove" />
        </ModalClose>
      </header>

      {/* The phone's sections: all in sight, one tap each. */}
      <nav aria-label="Work sections" className="flex flex-none border-b border-[var(--hairline)] px-2 sm:hidden">
        {sections.map((x) => (
          <button
            key={x.key}
            type="button"
            aria-current={section === x.key ? "page" : undefined}
            onClick={() => setSection(x.key)}
            className={`-mb-px flex min-h-11 flex-1 items-center justify-center gap-1.5 border-b-2 px-1 text-[0.8125rem] ${
              section === x.key
                ? "border-[var(--link)] font-medium text-[var(--fg)]"
                : "border-transparent text-[var(--fg-dim)]"
            }`}
          >
            {x.short ?? x.label}
            {x.meta && (
              <span
                className={
                  x.meta === "Unsaved"
                    ? "size-1.5 rounded-full bg-[var(--color-signal)]"
                    : "text-xs tabular-nums text-[var(--fg-faint)]"
                }
              >
                {x.meta === "Unsaved" ? <span className="sr-only">Unsaved</span> : x.meta}
              </span>
            )}
          </button>
        ))}
      </nav>

      <div className="flex min-h-0 flex-1">
        <aside className="hidden w-56 shrink-0 flex-col overflow-y-auto border-r border-[var(--hairline)] p-3 sm:flex">
          <nav aria-label="Work sections" className="space-y-0.5">
            {sections.map((x) => (
              <button
                key={x.key}
                type="button"
                aria-current={section === x.key ? "page" : undefined}
                onClick={() => setSection(x.key)}
                className={`flex w-full items-center gap-2.5 rounded-[6px] px-3 py-2 text-left text-sm transition-colors ${
                  section === x.key
                    ? "bg-[var(--color-jx-wash)] font-medium text-[var(--color-jx-deep)]"
                    : "text-[var(--fg-dim)] hover:bg-[var(--color-ink-wash)] hover:text-[var(--fg)]"
                }`}
              >
                <Icon name={x.icon} />
                <span className="min-w-0 flex-1">{x.label}</span>
                {x.meta && (
                  <span
                    className={`shrink-0 text-xs tabular-nums ${x.meta === "Unsaved" ? "font-medium text-[var(--signal-ink)]" : ""}`}
                  >
                    {x.meta}
                  </span>
                )}
              </button>
            ))}
          </nav>
          {canManage && (
            <div className="mt-auto space-y-2 pt-6">
              {stateActions.map((a) => (
                <button key={a.label} type="button" disabled={busy} className={`${ACT} w-full`} onClick={a.run}>
                  <Icon name={a.icon} className="size-3.5" />
                  {a.label}
                </button>
              ))}
              <button type="button" disabled={busy} onClick={remove} className={`${QUIET_HOT} w-full py-1.5 text-center`}>
                Delete this work
              </button>
            </div>
          )}
        </aside>

        <div className="flex min-w-0 flex-1 flex-col overflow-hidden bg-[var(--ground)] [&_.admin-input]:bg-[var(--panel)]">
          {section === "tasks" && (
            <div className="flex-1 overflow-y-auto px-4 py-5 sm:px-6">
              <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
                <p className="text-sm leading-relaxed">
                  <span className="font-medium">{sentence.head}</span>
                  {sentence.tail ? (
                    <span className="text-[var(--fg-dim)]"> {sentence.tail}</span>
                  ) : null}
                </p>
                {canInvoice && (
                  <button type="button" disabled={busy} className={ACT} onClick={newInvoice}>
                    <Icon name="plus" className="size-3.5" />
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

      </div>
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
      className="flex min-h-0 flex-1 flex-col [&[hidden]]:hidden"
    >
      <div className={DIALOG_BODY}>
      <div className={`grid gap-5 sm:grid-cols-2 ${wide ? "lg:grid-cols-3" : ""}`}>
        <div className={wide ? "lg:col-span-2" : undefined}>
        <Field label="What is it" hint="A name you would say on the phone" error={err("title")}>
          <input
            data-start={engagement ? undefined : true}
            className="admin-input"
            maxLength={160}
            value={input.title}
            aria-invalid={!!err("title")}
            onChange={(e) => setInput((i) => ({ ...i, title: e.target.value }))}
          />
        </Field>
        </div>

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
          <span className="mb-1.5 block text-xs font-medium text-[var(--fg-faint)]">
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
                    className={chip(on)}
                  >
                    {t.name}
                  </button>
                );
              })}
            </div>
          )}
          <span className="mt-1.5 block text-[0.75rem] text-[var(--fg-faint)]">
            One or several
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
          <div className={wide ? "lg:col-span-2" : undefined}>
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
          </div>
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

      <DialogFoot
        start={
          // The case study is written about work that happened, so it is
          // started from here rather than picked from a list.
          engagement ? (
          engagement.case_study ? (
            <span className="flex items-center gap-2 text-sm">
              <span className="text-[var(--fg-faint)]">Case study:</span>
              <Link
                href={`/admin/settings/case-studies/${engagement.case_study.slug}`}
                className="text-[var(--link)] underline-offset-4 hover:underline"
              >
                {engagement.case_study.title} ↗
              </Link>
              <span className="text-xs text-[var(--fg-dim)]">
                {engagement.case_study.is_published ? "Published" : "Draft"}
              </span>
            </span>
          ) : (
            <CaseStudyStarter engagement={engagement} onChanged={onChanged} />
          )
          ) : null
        }
      >
          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              disabled={busy}
              className={ACT}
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
      </DialogFoot>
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
      <span className="hidden text-xs text-[var(--fg-faint)] lg:inline">
        Starts a hidden page on the site, with the client and the name already filled in.
      </span>
    </span>
  );
}
