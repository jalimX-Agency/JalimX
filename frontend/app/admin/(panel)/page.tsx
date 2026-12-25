"use client";
/*
 * Today - the working surface (direction "Soft workspace", identity MACHINED).
 *
 * A greeting with one summary sentence, four figures that still open the
 * MoneyDetailModal, then "Needs attention": the money waiting (late invoices,
 * unbilled months, unsent drafts) with quick actions that hit the real API
 * behind a short confirm, the tasks due this week, and the new enquiries.
 * When nothing is waiting the page says so and stops talking.
 */
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

import { ClientMark } from "@/components/admin/client-mark";
import { MoneyDetailModal } from "@/components/admin/money-detail";
import { RecordPaymentModal, type PayTarget } from "@/components/admin/record-payment";
import { ActionButton, Card, Tag } from "@/components/admin/surface";
import { STATUS_LABEL } from "@/components/admin/lead-status";
import { PageSkeleton, RowsSkeleton } from "@/components/admin/skeleton";
import { useConfirm } from "@/components/admin/confirm";
import { createDocumentGuarded } from "@/components/admin/guarded-create";
import { useToast } from "@/components/admin/toast";
import { useInboxPulse } from "@/components/admin/inbox-pulse";
import { useAdminUser } from "@/app/admin/(panel)/layout";
import {
  admin,
  can,
  isSignedOut,
  peek,
  type InvoicingSettings,
  type MoneyKind,
  type Overview,
  type SchedulerStatus,
} from "@/lib/admin/client";

const money = (amount: string, currency: string) =>
  `${Number(amount).toLocaleString("en-GB", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} ${currency}`;

const monthName = (iso: string) =>
  new Date(`${iso}T00:00:00`).toLocaleDateString("en-GB", { month: "long", year: "numeric" });

const day = (iso: string) =>
  new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short" });

/** Same date the payments and the month names use. */
const TODAY = new Date().toISOString().slice(0, 10);

export default function OverviewPage() {
  const user = useAdminUser();
  const pulse = useInboxPulse();
  const toast = useToast();
  const ask = useConfirm();
  const [data, setData] = useState<Overview | null>(() => peek<Overview>("overview"));
  const [error, setError] = useState<string | null>(null);
  const [scheduler, setScheduler] = useState<SchedulerStatus | null>(null);
  const [automation, setAutomation] = useState<InvoicingSettings | null>(null);
  /** The invoice a payment is being recorded on. */
  const [paying, setPaying] = useState<PayTarget | null>(null);
  const [showAll, setShowAll] = useState(false);
  const [detail, setDetail] = useState<MoneyKind | null>(null);
  /** Key of the quick action currently in flight, so its button shows "…". */
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(() => {
    admin.overview().then(
      (o) => {
        setData(o);
        setError(null);
      },
      (e) => !isSignedOut(e) && setError(e.message),
    );
    // The automation notice is for whoever may change the settings; where
    // those reads are refused, the page simply stays quiet about it.
    admin.invoicingSettings().then(setAutomation, () => {});
    admin.schedulerStatus().then(setScheduler, () => {});
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  /** Run a quick action: busy marker, error toast, reload on success. */
  async function run(key: string, work: () => Promise<string | null>) {
    setBusy(key);
    try {
      const done = await work();
      if (done) toast.success(done);
      load();
    } catch (e) {
      toast.error(e, "That did not go through. Nothing was changed.");
    } finally {
      setBusy(null);
    }
  }

  async function remind(row: Overview["overdue"][number]) {
    if (
      !(await ask({
        title: `Remind ${row.client}?`,
        body: [
          `One overdue reminder on WhatsApp about ${row.number ?? "the invoice"} (${money(row.due, row.currency)}).`,
          "Send it only if the client has agreed to get WhatsApp messages from you.",
        ],
        confirmLabel: "Send reminder",
      }))
    )
      return;
    await run(`remind-${row.id}`, async () => {
      await admin.remindDocument(row.id);
      return `Reminder sent to ${row.client}.`;
    });
  }

  async function issueRetainer(row: Overview["unbilled"][number]) {
    if (
      !(await ask({
        title: `Issue the ${monthName(row.period)} invoice?`,
        body: [
          `${row.client} - ${row.title}: ${row.amount === null ? "no price set on the engagement" : money(row.amount, row.currency)}.`,
          "A draft for the month is written, then issued right away: it gets a number and a due date.",
        ],
        confirmLabel: "Issue invoice",
      }))
    )
      return;
    await run(`issue-${row.engagement_id}-${row.period}`, async () => {
      const doc = await createDocumentGuarded(ask, row.client_id, {
        type: "invoice",
        engagement_id: row.engagement_id,
        preset: "month",
        period: row.period,
      });
      if (!doc) return "Nothing was made.";
      const issued = await admin.issueDocument(doc.id);
      return `Invoice ${issued.number ?? ""} issued for ${row.client}.`;
    });
  }

  async function sendDraft(row: Overview["drafts"][number]) {
    const isInvoice = row.type === "invoice";
    if (
      !(await ask({
        title: `${isInvoice ? "Send the invoice" : "Issue the quote"} to ${row.client}?`,
        body: [
          `${money(row.total, row.currency)}${row.subject ? ` - ${row.subject}` : ""}.`,
          isInvoice
            ? "It is issued (number + date) and sent on WhatsApp with the PDF. Send it only if the client agreed to WhatsApp messages."
            : "It is issued (number + date). WhatsApp sending is for invoices only - send the quote from the client page.",
        ],
        confirmLabel: isInvoice ? "Send" : "Issue",
      }))
    )
      return;
    await run(`send-${row.id}`, async () => {
      const issued = await admin.issueDocument(row.id);
      if (!isInvoice) return `${issued.number ?? "Quote"} issued.`;
      try {
        const sent = await admin.sendInvoiceWhatsApp(row.id);
        return `${issued.number ?? "Invoice"} sent to ${sent.sent_to} on WhatsApp.`;
      } catch {
        return `${issued.number ?? "Invoice"} issued - the WhatsApp message was not sent.`;
      }
    });
  }

  if (error) {
    return (
      <p role="alert" className="text-sm text-[var(--signal-ink)]">
        {error}
      </p>
    );
  }

  if (!data) {
    return (
      <PageSkeleton>
        <RowsSkeleton rows={5} />
      </PageSkeleton>
    );
  }

  const firstName = user?.name.split(" ")[0] ?? "there";
  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
  const dateLine = new Date().toLocaleDateString("en-GB", {
    weekday: "long",
    day: "2-digit",
    month: "short",
    year: "numeric",
  });

  const nMessages = can(user, "inbox.view") ? (pulse.conversations ?? pulse.unread) : 0;

  const quiet =
    data.tasks.length === 0 &&
    data.overdue.length === 0 &&
    data.unbilled.length === 0 &&
    data.drafts.length === 0 &&
    data.leads.unread === 0 &&
    nMessages === 0;

  const nLate = data.overdue.length;
  const nUnbilled = data.unbilled.length;
  const nDrafts = data.drafts.length;
  const moneyTotal = nLate + nUnbilled + nDrafts;
  const lateTasks = data.tasks.filter((t) => t.days < 0);
  const aheadTasks = data.tasks.filter((t) => t.days >= 0);
  const nToday = aheadTasks.filter((t) => t.days === 0).length;
  const nLeads = data.leads.unread;
  const summaryTotal = moneyTotal + lateTasks.length + nToday + nLeads + nMessages;

  const automationOn = !!automation && (automation.auto_drafts || automation.reminders_enabled);
  const schedulerDown = automationOn && !!scheduler && !scheduler.running;

  const moneyWaiting = moneyTotal > 0;

  /*
   * One entry per client, the latest money first: what each owes, is not
   * billed for yet, or has waiting as a draft, opened when it is wanted.
   */
  const byClient = new Map<number, Group>();
  const group = (row: { client_id: number; client: string; currency: string }, amount: string | null) => {
    const g: Group = byClient.get(row.client_id) ?? {
      id: row.client_id,
      name: row.client,
      late: 0,
      unbilled: 0,
      drafts: 0,
      sums: new Map(),
      rows: [],
    };
    g.sums.set(row.currency, (g.sums.get(row.currency) ?? 0) + Number(amount ?? 0));
    byClient.set(row.client_id, g);
    return g;
  };
  for (const row of data.overdue) {
    const g = group(row, row.due);
    g.late++;
    g.rows.push(
      <ActionRow
        key={`od-${row.id}`}
        href={`/admin/clients/${row.client_id}?doc=${row.id}`}
        title={row.number ?? "Invoice"}
        note={`due ${row.due_date ? day(row.due_date) : "-"}, ${row.days_late} ${row.days_late === 1 ? "day" : "days"} late`}
        right={money(row.due, row.currency)}
        alarm
        tag={{ text: "Late", tone: "signal" }}
        actions={
          <>
            <ActionButton primary onClick={() => setPaying(row)}>
              Record payment
            </ActionButton>
            <ActionButton busy={busy === `remind-${row.id}`} onClick={() => remind(row)}>
              Remind
            </ActionButton>
          </>
        }
      />,
    );
  }
  for (const row of data.unbilled) {
    const g = group(row, row.amount);
    g.unbilled++;
    g.rows.push(
      <ActionRow
        key={`ub-${row.engagement_id}-${row.period}`}
        href={`/admin/clients/${row.client_id}`}
        title={monthName(row.period)}
        note={`${row.title}${row.prorated ? " - part of the month" : ""} - not invoiced yet`}
        right={row.amount ? money(row.amount, row.currency) : "No price set"}
        tag={{ text: "Unbilled", tone: "dim" }}
        actions={
          <ActionButton
            busy={busy === `issue-${row.engagement_id}-${row.period}`}
            onClick={() => issueRetainer(row)}
          >
            Issue invoice
          </ActionButton>
        }
      />,
    );
  }
  for (const row of data.drafts) {
    const g = group(row, row.total);
    g.drafts++;
    g.rows.push(
      <ActionRow
        key={`dr-${row.id}`}
        href={`/admin/clients/${row.client_id}?doc=${row.id}`}
        title={row.type === "invoice" ? "Invoice" : "Quote"}
        note={
          (row.auto
            ? `Written automatically${row.subject ? ` - ${row.subject}` : ""} - never sent on its own`
            : `${row.subject ?? "No subject"} - not sent yet`)
        }
        right={money(row.total, row.currency)}
        tag={{ text: row.auto ? "Auto-draft" : "Draft", tone: "blue" }}
        actions={
          <>
            <ActionButton busy={busy === `send-${row.id}`} primary onClick={() => sendDraft(row)}>
              {row.type === "invoice" ? "Send" : "Issue"}
            </ActionButton>
            <Link
              href={`/admin/clients/${row.client_id}?doc=${row.id}`}
              className="btn-secondary px-3 py-1.5 text-xs"
            >
              Edit
            </Link>
          </>
        }
      />,
    );
  }
  const groups = [...byClient.values()];
  const hasSide = data.tasks.length > 0 || data.leads.recent.length > 0;

  return (
    <div className="w-full">
      {/* Greeting + one-line summary of what needs attention today. */}
      <header>
        <p className="font-mono text-[0.75rem] uppercase tracking-[0.18em] text-[var(--fg-faint)]">
          {dateLine}
        </p>
        <h1 className="page-title mt-2">
          {greeting}, {firstName}
        </h1>
        {!quiet && summaryTotal > 0 && (
          <p className="mt-2 text-sm text-[var(--fg-dim)]">
            <strong className="font-semibold text-[var(--fg)]">
              {summaryTotal} {summaryTotal === 1 ? "thing needs" : "things need"} you
            </strong>
            {" - "}
            {[
              nLate > 0 && (
                <span key="late" className="font-medium text-[var(--signal-ink)]">
                  {nLate} late {nLate === 1 ? "invoice" : "invoices"}
                </span>
              ),
              nUnbilled > 0 && `${nUnbilled} unbilled ${nUnbilled === 1 ? "month" : "months"}`,
              nDrafts > 0 && `${nDrafts} ${nDrafts === 1 ? "draft" : "drafts"} to send`,
              lateTasks.length > 0 && (
                <Link key="tasks" href="/admin/calendar?view=list" className="font-medium text-[var(--signal-ink)] hover:underline">
                  {lateTasks.length} late {lateTasks.length === 1 ? "task" : "tasks"}
                </Link>
              ),
              nToday > 0 && (
                <Link key="today" href="/admin/calendar?view=list" className="hover:underline">
                  {nToday} {nToday === 1 ? "task" : "tasks"} due today
                </Link>
              ),
              nLeads > 0 && (
                <Link key="leads" href="/admin/leads" className="text-[var(--link)] hover:underline">
                  {nLeads} new {nLeads === 1 ? "lead" : "leads"}
                </Link>
              ),
              nMessages > 0 && (
                <Link key="inbox" href="/admin/inbox" className="text-[var(--link)] hover:underline">
                  {nMessages} {nMessages === 1 ? "conversation" : "conversations"} to answer
                </Link>
              ),
            ]
              .filter(Boolean)
              .map((part, i) => (
                <span key={i}>
                  {i > 0 && ", "}
                  {part}
                </span>
              ))}
            .
          </p>
        )}
      </header>

      {schedulerDown && (
        <p
          role="alert"
          className="mt-4 max-w-[70ch] rounded-[6px] border border-[var(--hairline)] bg-[var(--panel)] px-5 py-3.5 text-sm text-[var(--signal-ink)]"
        >
          Automatic drafts and reminders are switched on, but they have stopped
          {scheduler?.last_heartbeat
            ? ` since ${new Date(scheduler.last_heartbeat).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}`
            : ""}
          . Until they start again, write your invoices and send your reminders
          by hand.{" "}
          <Link href="/admin/settings/invoicing" className="font-medium underline underline-offset-4">
            See the details in Settings
          </Link>
        </p>
      )}

      {/* The money line first, because it is the reason this exists. One
          row per currency; almost always one row. */}
      {data.money.length > 0 && (
        <div className="mt-6 grid grid-cols-2 gap-2.5 md:gap-3 lg:grid-cols-4">
          {data.money.map((m) => (
            <Figure
              key={`${m.currency}-owed`}
              label="Money you are waiting for"
              value={money(m.outstanding, m.currency)}
              note={
                Number(m.overdue) > 0
                  ? `${money(m.overdue, m.currency)} of it late`
                  : "Nothing late"
              }
              alarm={Number(m.overdue) > 0}
              onOpen={() => setDetail("owed")}
            />
          ))}
          {data.money.map((m) => (
            <Figure
              key={`${m.currency}-in`}
              label="Money that came in"
              value={money(m.paid_this_month, m.currency)}
              note={
                Number(m.team_paid ?? 0) > 0
                  ? `${monthName(TODAY.slice(0, 7))} · after ${money(m.team_paid ?? "0", m.currency)} paid to the team`
                  : monthName(TODAY.slice(0, 7))
              }
              onOpen={() => setDetail("came-in")}
            />
          ))}
          {data.money.map((m) => (
            <Figure
              key={`${m.currency}-rec`}
              label="Money every month"
              value={money(m.recurring, m.currency)}
              note="From work that runs on"
              onOpen={() => setDetail("monthly")}
            />
          ))}
          {data.counts && (
            <Figure
              label="Clients"
              value={String(data.counts.clients)}
              note={
                data.counts.clients_without_ice > 0
                  ? `${data.counts.clients_without_ice} without an ICE`
                  : `${data.counts.active_work} jobs running`
              }
              alarm={data.counts.clients_without_ice > 0}
              href="/admin/clients"
            />
          )}
        </div>
      )}

      {quiet && (
        <div className="mt-8 max-w-[70ch] rounded-[6px] border border-[var(--hairline)] bg-[var(--panel)] px-5 py-6">
          <p className="font-display text-xl font-semibold tracking-tight">Nothing needs you.</p>
          <p className="mt-2 text-sm text-[var(--fg-dim)]">
            No money waiting, nothing due, no new enquiries.{" "}
            <Link href="/admin/clients/new" className="text-[var(--link)] hover:underline">
              Bring in a new client &rarr;
            </Link>
          </p>
        </div>
      )}

      <div className={`mt-8 grid items-start gap-4 ${moneyWaiting && hasSide ? "xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]" : ""}`}>
        {!quiet && moneyWaiting && (
          <Card title="Money waiting" hint={`${groups.length} ${groups.length === 1 ? "client" : "clients"}, ${moneyTotal} open`}>
            {(showAll ? groups : groups.slice(0, FIRST)).map((g) => (
              <ClientGroup key={g.id} group={g} />
            ))}
            {groups.length > FIRST && (
              <li>
                <button
                  type="button"
                  aria-expanded={showAll}
                  onClick={() => setShowAll((v) => !v)}
                  className="min-h-11 w-full px-5 text-left text-sm text-[var(--link)] hover:underline"
                >
                  {showAll ? "Show fewer" : `Show ${groups.length - FIRST} more`}
                </button>
              </li>
            )}
          </Card>
        )}

        {hasSide && (
        <div className={`grid items-start gap-4 ${moneyWaiting ? "lg:max-xl:grid-cols-2" : "lg:grid-cols-2"}`}>
        {data.tasks.length > 0 && (
          <div className="grid gap-4">
            {lateTasks.length > 0 && <Due title="Late tasks" tasks={lateTasks} first={FIRST_LATE} />}
            {aheadTasks.length > 0 && <Due title="Due this week" tasks={aheadTasks} first={FIRST_TASKS} />}
          </div>
        )}

        {data.leads.recent.length > 0 && (
          <Card
            title="Enquiries"
            hint={data.leads.unread > 0 ? `${data.leads.unread} not opened yet` : "All read"}
            action={{ href: "/admin/leads", label: "All enquiries" }}
          >
            {data.leads.recent.map((lead) => (
              <li
                key={lead.id}
                className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-[var(--hairline)] px-5 py-3.5 last:border-b-0"
              >
                <Link href={`/admin/leads/${lead.id}`} className="group min-w-0 flex-1">
                  <span className="block text-sm font-medium group-hover:text-[var(--link)]">
                    {lead.company ? `${lead.name} · ${lead.company}` : lead.name}
                  </span>
                  <span className="mt-0.5 block truncate text-xs text-[var(--fg-faint)]">
                    {STATUS_LABEL[lead.status]} - {day(lead.created_at)}
                  </span>
                </Link>
                {!lead.is_read && <Tag text="New" tone="blue" />}
                <Link
                  href={`/admin/leads/${lead.id}`}
                  className="btn-secondary px-3 py-1.5 text-xs"
                >
                  Reply
                </Link>
              </li>
            ))}
          </Card>
        )}
        </div>
        )}
      </div>

      <RecordPaymentModal target={paying} onClose={() => setPaying(null)} onDone={load} />
      {detail && <MoneyDetailModal kind={detail} onClose={() => setDetail(null)} />}
    </div>
  );
}

/* ---------------------------------------------------------------- pieces */

/** Clients shown before "Show more". */
const FIRST = 6;
/** Tasks shown before "Show more". */
const FIRST_TASKS = 7;
const FIRST_LATE = 4;

type Group = {
  id: number;
  name: string;
  late: number;
  unbilled: number;
  drafts: number;
  /** Per currency: dirhams and euros do not add up. */
  sums: Map<string, number>;
  rows: React.ReactNode[];
};

function ClientGroup({ group: g }: { group: Group }) {
  const [open, setOpen] = useState(false);
  return (
    <li className="border-b border-[var(--hairline)] last:border-b-0">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="flex min-h-14 w-full flex-wrap items-center gap-x-3 gap-y-1 px-5 py-3 text-left hover:bg-[color-mix(in_oklab,var(--link)_4%,var(--panel))]"
      >
        <svg
          width="12"
          height="12"
          viewBox="0 0 12 12"
          aria-hidden="true"
          className={`shrink-0 text-[var(--fg-faint)] transition-transform ${open ? "rotate-90" : ""}`}
        >
          <path d="m4 2 4 4-4 4" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        <ClientMark id={g.id} name={g.name} />
        <span className="min-w-0 flex-1 truncate text-sm font-medium">{g.name}</span>
        <span className="flex flex-wrap gap-1.5 max-sm:order-last max-sm:w-full max-sm:pl-6">
          {g.late > 0 && <Tag text={`${g.late} late`} tone="signal" />}
          {g.unbilled > 0 && <Tag text={`${g.unbilled} unbilled`} tone="dim" />}
          {g.drafts > 0 && <Tag text={`${g.drafts} ${g.drafts === 1 ? "draft" : "drafts"}`} tone="blue" />}
        </span>
        <span
          className={`text-right text-sm tabular-nums sm:min-w-28 ${g.late > 0 ? "font-semibold text-[var(--signal-ink)]" : ""}`}
        >
          {[...g.sums].map(([currency, sum]) => money(String(sum), currency)).join(" + ")}
        </span>
      </button>
      {open && <ul className="border-t border-[var(--hairline)] bg-[var(--ground)]">{g.rows}</ul>}
    </li>
  );
}

function ActionRow({
  href,
  title,
  note,
  right,
  alarm,
  tag,
  actions,
}: {
  href: string;
  title: string;
  note: string;
  right: string;
  alarm?: boolean;
  tag: { text: string; tone: "signal" | "dim" | "blue" };
  actions: React.ReactNode;
}) {
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-[var(--hairline)] py-3 pl-11 pr-5 last:border-b-0">
      <Link href={href} className="group min-w-0 flex-1 basis-44">
        <span className="flex flex-wrap items-center gap-2 text-sm font-medium group-hover:text-[var(--link)]">
          {title}
          <Tag text={tag.text} tone={tag.tone} />
        </span>
        <span className="mt-0.5 block text-xs text-[var(--fg-dim)]">{note}</span>
      </Link>
      <span className={`text-sm tabular-nums ${alarm ? "font-semibold text-[var(--signal-ink)]" : ""}`}>{right}</span>
      <div className="flex flex-wrap gap-2 max-sm:w-full">{actions}</div>
    </li>
  );
}

function Figure({
  label,
  value,
  note,
  alarm,
  onOpen,
  href,
}: {
  label: string;
  value: string;
  note?: string;
  alarm?: boolean;
  /** Or the page that lists it. */
  href?: string;
  /** Opens where the figure comes from, row by row. */
  onOpen?: () => void;
}) {
  const body = (
    <>
      <p className="font-mono text-[0.75rem] uppercase tracking-[0.14em] text-[var(--fg-faint)]">{label}</p>
      <p className={`mt-2 font-display text-2xl tabular-nums md:text-[1.7rem] ${alarm ? "text-[var(--signal-ink)]" : ""}`}>
        {value}
      </p>
      <p className="mt-1 text-xs text-[var(--fg-faint)]">
        {note}
        {href && <span className="text-[var(--link)]"> &middot; See them &rarr;</span>}
        {onOpen && <span className="text-[var(--link)]"> &middot; Where from &rarr;</span>}
      </p>
    </>
  );
  const cls =
    "rounded-[6px] border border-[var(--hairline)] bg-[var(--panel)] px-4 py-4 text-left transition-colors";
  if (href) {
    return (
      <Link href={href} className={`${cls} block hover:border-[var(--fg-faint)]`}>
        {body}
      </Link>
    );
  }
  return onOpen ? (
    <button type="button" onClick={onOpen} className={`${cls} hover:border-[var(--fg-faint)]`}>
      {body}
    </button>
  ) : (
    <div className={cls}>{body}</div>
  );
}

/**
 * Late tasks, or the ones due this week, across every client, ticked off in place.
 *
 * A ticked row stays where it is, struck through, until the page is next
 * opened: a list that reshuffles under the cursor makes you tick the
 * wrong line.
 */
function Due({ title, tasks, first }: { title: string; tasks: Overview["tasks"]; first: number }) {
  const [done, setDone] = useState<Set<number>>(new Set());
  const [all, setAll] = useState(false);
  const toast = useToast();

  const left = tasks.filter((t) => !done.has(t.id)).length;

  async function toggle(id: number) {
    const now = !done.has(id);
    setDone((s) => {
      const next = new Set(s);
      if (now) next.add(id);
      else next.delete(id);
      return next;
    });
    try {
      await admin.updateTask(id, { done: now });
    } catch (e) {
      // Put the box back the way the server still has it.
      setDone((s) => {
        const next = new Set(s);
        if (now) next.delete(id);
        else next.add(id);
        return next;
      });
      toast.error(e, "Could not save that.");
    }
  }

  const label = (days: number) =>
    days < 0
      ? `${-days} ${days === -1 ? "day" : "days"} late`
      : days === 0
        ? "Today"
        : days === 1
          ? "Tomorrow"
          : `In ${days} days`;

  return (
    <Card
      title={title}
      hint={left > 0 ? `${left} to do` : "All done"}
      action={{ href: "/admin/calendar", label: "Calendar" }}
    >
      {(all ? tasks : tasks.slice(0, first)).map((task) => {
        const isDone = done.has(task.id);
        return (
          <li
            key={task.id}
            className="flex items-start gap-3 border-b border-[var(--hairline)] px-5 py-3 last:border-b-0"
          >
            <label className="-m-3 flex shrink-0 cursor-pointer items-start p-3 md:m-0 md:p-0">
              <input
                type="checkbox"
                className="mt-1 h-5 w-5 shrink-0 accent-[var(--color-jx)] md:h-4 md:w-4"
                checked={isDone}
                onChange={() => toggle(task.id)}
                aria-label={`Mark "${task.title}" as ${isDone ? "not done" : "done"}`}
              />
            </label>
            {/* A task about a client opens the client; one of its own
                opens the Tasks page. */}
            <Link
              href={task.client_id ? `/admin/clients/${task.client_id}` : "/admin/calendar"}
              className="group min-w-0 flex-1 max-md:-my-1 max-md:py-1.5"
            >
              <span
                className={`block truncate text-sm ${
                  isDone ? "text-[var(--fg-faint)] line-through" : "group-hover:text-[var(--link)]"
                }`}
              >
                {task.priority === "high" && !isDone && (
                  <span className="mr-1.5 font-mono font-bold text-[var(--signal-ink)]">!</span>
                )}
                {task.title}
              </span>
              <span className="mt-0.5 block truncate text-xs text-[var(--fg-faint)]">
                <ClientMark id={task.client_id} name={task.client} size="xs" className="mr-1.5" />
                {[task.client, task.work].filter(Boolean).join(" · ") || "Not linked"}
                {!isDone && task.status === "waiting" && " · waiting"}
                {!isDone && task.progress > 0 && ` · ${task.progress}%`}
              </span>
            </Link>
            <span
              className={`shrink-0 font-mono text-[0.75rem] uppercase tracking-[0.12em] ${
                isDone
                  ? "text-[var(--fg-faint)]"
                  : task.days < 0
                    ? "text-[var(--signal-ink)]"
                    : task.days <= 1
                      ? "text-[var(--link)]"
                      : "text-[var(--fg-faint)]"
              }`}
            >
              {isDone ? "Done" : label(task.days)}
            </span>
          </li>
        );
      })}
      {tasks.length > first && (
        <li>
          <button
            type="button"
            aria-expanded={all}
            onClick={() => setAll((v) => !v)}
            className="min-h-11 w-full px-5 text-left text-sm text-[var(--link)] hover:underline"
          >
            {all ? "Show fewer" : `Show ${tasks.length - first} more`}
          </button>
        </li>
      )}
    </Card>
  );
}
