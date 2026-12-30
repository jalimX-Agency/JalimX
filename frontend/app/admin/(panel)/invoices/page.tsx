"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { DateInput } from "@/components/admin/date-input";
import { ClientMark } from "@/components/admin/client-mark";
import { useAdminUser } from "@/app/admin/(panel)/layout";
import { useConfirm } from "@/components/admin/confirm";
import { useToast } from "@/components/admin/toast";
import { ClientPickerModal } from "@/components/admin/client-picker-modal";
import { COLUMN_HEAD, Icon, PANEL, ROW } from "@/components/admin/client-parts";
import { MoneyTabs } from "@/components/admin/money-tabs";
import { chip } from "@/components/admin/modal";
import { MenuIcons, RowMenu, type RowMenuItem } from "@/components/admin/row-menu";
import { QuickInvoiceModal } from "@/components/admin/quick-invoice-modal";
import { RecordPaymentModal, type PayTarget } from "@/components/admin/record-payment";
import { PanelsSkeleton } from "@/components/admin/skeleton";
import { Tag } from "@/components/admin/surface";
import {
  admin,
  can,
  isSignedOut,
  type Client,
  type InvoiceFilter,
  type InvoiceList,
  type InvoiceRow,
  type InvoiceState,
} from "@/lib/admin/client";

const CHIPS: [InvoiceFilter, string][] = [
  ["all", "All"],
  ["late", "Late"],
  ["waiting", "Waiting"],
  ["paid", "Paid"],
  ["draft", "Drafts"],
  ["quotes", "Quotes"],
  ["credit_notes", "Credit notes"],
];

const STATE: Record<InvoiceState, { label: string; tone: "signal" | "dim" | "blue" | "green" }> = {
  late: { label: "Late", tone: "signal" },
  waiting: { label: "Waiting", tone: "blue" },
  paid: { label: "Paid", tone: "green" },
  draft: { label: "Draft", tone: "dim" },
  quote: { label: "Quote", tone: "dim" },
  credit_note: { label: "Credit note", tone: "dim" },
  cancelled: { label: "Cancelled", tone: "dim" },
};

/** The list as a table, where there is room for one. */
const COLUMNS = "xl:grid-cols-[minmax(0,1fr)_6.5rem_7.5rem_9rem_7rem] xl:gap-x-5";

const whole = (n: number) => Math.round(n).toLocaleString("en-GB");
const amount = (v: string) =>
  Number(v).toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const day = (d: string | null) =>
  d ? new Date(`${d}T00:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "";

export default function InvoicesPage() {
  const user = useAdminUser();
  const mayManage = can(user, "money.manage");

  const [status, setStatus] = useState<InvoiceFilter>("all");
  const [q, setQ] = useState("");
  const [typed, setTyped] = useState("");
  const [clientId, setClientId] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [tick, setTick] = useState(0);
  const [clients, setClients] = useState<Client[]>([]);
  const [quick, setQuick] = useState(false);
  const [picking, setPicking] = useState(false);
  const [paying, setPaying] = useState<PayTarget | null>(null);
  /** On a phone the less used filters wait behind a button; the list comes first. */
  const [more, setMore] = useState(false);

  const key = `${status}|${q}|${clientId}|${from}|${to}|${tick}`;
  const [data, setData] = useState<{ key: string; list: InvoiceList } | null>(null);
  const [failed, setFailed] = useState<{ key: string; message: string } | null>(null);

  // Arrived from the search box with something to look for.
  useEffect(() => {
    const asked = new URLSearchParams(window.location.search).get("q");
    if (!asked) return;
    const t = setTimeout(() => setTyped(asked), 0);
    return () => clearTimeout(t);
  }, []);

  // Search waits for a pause in typing.
  useEffect(() => {
    const t = setTimeout(() => setQ(typed.trim()), 250);
    return () => clearTimeout(t);
  }, [typed]);

  useEffect(() => {
    admin.clients().then(setClients, () => {});
  }, []);

  useEffect(() => {
    let live = true;
    admin.invoices({ status, q, clientId, from, to }).then(
      (list) => live && setData({ key, list }),
      (e) => {
        if (live && !isSignedOut(e)) setFailed({ key, message: e.message });
      },
    );
    return () => {
      live = false;
    };
  }, [key, status, q, clientId, from, to]);

  const list = data?.list ?? null;
  const loading = !data || data.key !== key;
  const error = failed?.key === key ? failed.message : null;
  const reload = () => setTick((t) => t + 1);
  const s = list?.summary;
  const filtered = status !== "all" || !!q || !!clientId || !!from || !!to;

  return (
    <div className="pb-28 md:pb-8">
      <MoneyTabs />
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="page-title">Invoices</h1>
          <p className="mt-1.5 max-w-[60ch] text-sm text-[var(--fg-dim)] max-sm:hidden">
            Every quote, invoice and credit note in one list, for clients and for people who are not.
          </p>
        </div>
        {mayManage && (
          <div className="fixed inset-x-0 bottom-[calc(3.5rem+env(safe-area-inset-bottom))] z-20 flex gap-2 border-t border-[var(--hairline)] bg-[var(--ground)] p-3 md:static md:z-auto md:border-0 md:bg-transparent md:p-0">
            <button
              type="button"
              onClick={() => setQuick(true)}
              className="min-h-11 flex-1 rounded-[6px] border border-[var(--hairline)] bg-[var(--panel)] px-4 text-sm font-medium md:flex-none"
            >
              + Quick invoice
            </button>
            <button
              type="button"
              onClick={() => setPicking(true)}
              className="btn-primary min-h-11 flex-1 md:flex-none"
            >
              + Invoice
            </button>
          </div>
        )}
      </div>

      {s && (
        <div className={`mt-4 grid grid-cols-2 gap-px overflow-hidden rounded-[6px] border border-[var(--hairline)] bg-[var(--hairline)] sm:mt-5 lg:grid-cols-4 ${loading ? "opacity-60" : ""}`}>
          <Kpi label="Owed" value={s.owed} note={`${s.owed_count} open`} on={status === "owed"} onPick={() => setStatus(status === "owed" ? "all" : "owed")} />
          <Kpi label="Late" value={s.late} note={`${s.late_count} past due`} hot={s.late_count > 0} on={status === "late"} onPick={() => setStatus(status === "late" ? "all" : "late")} />
          <Kpi label="Paid this month" value={s.paid_month} note={`${s.paid_month_count} ${s.paid_month_count === 1 ? "invoice" : "invoices"}`} on={status === "paid"} onPick={() => setStatus(status === "paid" ? "all" : "paid")} />
          <Kpi label="Drafts" value={s.drafts} note={`${s.draft_count} not sent`} on={status === "draft"} onPick={() => setStatus(status === "draft" ? "all" : "draft")} />
        </div>
      )}

      <div className="-mx-1 mt-3 flex gap-2 overflow-x-auto px-1 pb-1 sm:mt-5" role="radiogroup" aria-label="Status">
        {CHIPS.map(([k, label]) => (
          <button
            key={k}
            type="button"
            role="radio"
            aria-checked={status === k}
            onClick={() => setStatus(k)}
            className={`${chip(status === k)} shrink-0 max-sm:min-h-11`}
          >
            {label}
            {list && <span className="ml-1.5 tabular-nums opacity-70">{list.meta.counts[k]}</span>}
          </button>
        ))}
      </div>

      <div className="mt-3 flex flex-wrap gap-3">
        <input
          type="search"
          aria-label="Search invoices"
          placeholder="Search number, client or title"
          className="admin-input min-h-11 w-auto min-w-0 flex-1 basis-40 sm:basis-56"
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
        />
        <button
          type="button"
          aria-expanded={more}
          onClick={() => setMore((v) => !v)}
          className="btn-secondary min-h-11 sm:hidden"
        >
          Filters
          {(clientId || from || to) && <span aria-label="on" className="h-2 w-2 rounded-full bg-[var(--link)]" />}
        </button>
        <select
          aria-label="Client"
          className={`admin-input min-h-11 min-w-0 flex-1 basis-44 ${more ? "" : "max-sm:hidden"}`}
          value={clientId}
          onChange={(e) => setClientId(e.target.value)}
        >
          <option value="">All clients</option>
          <option value="0">No client</option>
          {clients.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <div className={`grid w-full grid-cols-2 gap-3 sm:flex sm:w-auto ${more ? "" : "max-sm:hidden"}`}>
          <DateInput aria-label="From" placeholder="From" className="admin-input min-h-11 min-w-0 tabular-nums sm:w-40" value={from} onChange={(e) => setFrom(e.target.value)} />
          <DateInput aria-label="To" placeholder="To" className="admin-input min-h-11 min-w-0 tabular-nums sm:w-40" value={to} onChange={(e) => setTo(e.target.value)} />
        </div>
      </div>

      {error && (
        <p role="alert" className="mt-5 text-sm text-[var(--signal-ink)]">
          {error}{" "}
          <button type="button" className="underline" onClick={reload}>
            Try again
          </button>
        </p>
      )}

      {!list && loading ? (
        <div className="mt-6">
          <PanelsSkeleton panels={1} />
        </div>
      ) : list ? (
        <div className={`mt-4 ${PANEL} ${loading ? "opacity-60" : ""}`}>
          {list.data.length === 0 ? (
            <div className="px-5 py-10 text-center">
              <p className="text-sm text-[var(--fg-dim)]">
                {filtered ? "Nothing matches these filters." : "No invoices yet."}
              </p>
              {filtered ? (
                <button
                  type="button"
                  className="mt-2 min-h-11 text-sm text-[var(--link)] underline"
                  onClick={() => {
                    setStatus("all");
                    setTyped("");
                    setClientId("");
                    setFrom("");
                    setTo("");
                  }}
                >
                  Clear filters
                </button>
              ) : (
                mayManage && (
                  <button type="button" className="mt-2 min-h-11 text-sm text-[var(--link)] underline" onClick={() => setQuick(true)}>
                    Make a quick invoice
                  </button>
                )
              )}
            </div>
          ) : (
            <>
            <div aria-hidden="true" className={`hidden pr-[4.25rem] xl:grid ${COLUMNS} ${COLUMN_HEAD}`}>
              <span>Client</span>
              <span>Issued</span>
              <span>Due</span>
              <span className="text-right">Amount</span>
              <span>Status</span>
            </div>
            <ul>
              {list.data.map((r) => (
                <Row key={r.id} r={r} mayManage={mayManage} onChanged={reload} onPay={setPaying} />
              ))}
            </ul>
            </>
          )}
        </div>
      ) : null}

      <QuickInvoiceModal open={quick} onClose={() => setQuick(false)} onCreated={reload} />
      <RecordPaymentModal target={paying} onClose={() => setPaying(null)} onDone={reload} />
      <ClientPickerModal open={picking} onClose={() => setPicking(false)} />
    </div>
  );
}

function Kpi({
  label,
  value,
  note,
  hot,
  on,
  onPick,
}: {
  label: string;
  value: string;
  note: string;
  hot?: boolean;
  on: boolean;
  onPick: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onPick}
      className={`px-4 py-3 text-left transition-colors focus-visible:-outline-offset-2 sm:px-5 sm:py-4 ${
        on
          ? "bg-[var(--color-jx-wash)] shadow-[inset_0_-2px_var(--link)]"
          : "bg-[var(--panel)] hover:bg-[color-mix(in_oklab,var(--link)_4%,var(--panel))]"
      }`}
    >
      <span className="block text-xs text-[var(--fg-dim)]">{label}</span>
      <span
        className={`mt-1 block font-display text-xl font-semibold leading-tight tabular-nums sm:text-2xl ${hot ? "text-[var(--signal-ink)]" : ""}`}
      >
        {whole(Number(value))}
        <span className="ml-1 font-sans text-xs font-normal text-[var(--fg-dim)]">MAD</span>
      </span>
      <span className="mt-1 block text-xs tabular-nums text-[var(--fg-dim)]">{note}</span>
    </button>
  );
}

/** Whole days from today to a date (negative when it has passed). */
function daysTo(d: string): number {
  const t = new Date();
  const a = Date.UTC(t.getFullYear(), t.getMonth(), t.getDate());
  const [y, m, dd] = d.split("-").map(Number);
  return Math.round((Date.UTC(y, m - 1, dd) - a) / 86_400_000);
}

function dueNote(r: InvoiceRow): { text: string; late: boolean } | null {
  if (!r.due_date || (r.state !== "waiting" && r.state !== "late")) return null;
  const n = daysTo(r.due_date);
  if (n < 0) return { text: `${-n} ${-n === 1 ? "day" : "days"} late`, late: true };
  if (n === 0) return { text: "today", late: false };
  return { text: `in ${n} ${n === 1 ? "day" : "days"}`, late: false };
}

function Row({
  r,
  mayManage,
  onChanged,
  onPay,
}: {
  r: InvoiceRow;
  mayManage: boolean;
  onChanged: () => void;
  onPay: (target: PayTarget) => void;
}) {
  const toast = useToast();
  const ask = useConfirm();
  const router = useRouter();
  const st = STATE[r.state];
  const noClient = !r.client_id;
  const who = noClient ? r.bill_to || "" : r.client || "";
  const due = dueNote(r);
  const partPaid = Number(r.balance) > 0 && Number(r.balance) < Number(r.total) && r.state !== "draft" && r.state !== "quote";
  const href0 = admin.documentPdf(r.id);
  const href = noClient ? href0 : `/admin/clients/${r.client_id}?doc=${r.id}`;
  const body = (
    <>
      <span className="flex min-w-0 items-center gap-3">
        {noClient ? (
          <span className="grid size-9 shrink-0 place-items-center rounded-[4px] border border-dashed border-[var(--hairline)] text-[var(--fg-faint)]">
            <Icon name="person" />
          </span>
        ) : (
          <ClientMark id={r.client_id} name={who} size="md" />
        )}
        <span className="min-w-0">
          <span className="flex items-center gap-2">
            <span className="truncate text-sm font-medium">{who || "No name"}</span>
            {noClient && (
              <span className="shrink-0 rounded-[4px] border border-dashed border-[var(--fg-faint)] px-1.5 text-xs text-[var(--fg-dim)]">
                No client
              </span>
            )}
          </span>
          <span className="mt-0.5 block truncate text-xs tabular-nums text-[var(--fg-dim)]">
            {[r.number ?? "Draft", r.subject].filter(Boolean).join(" · ")}
          </span>
          {due && (
            <span className={`mt-0.5 block text-xs xl:hidden ${due.late ? "text-[var(--signal-ink)]" : "text-[var(--fg-dim)]"}`}>
              Due {day(r.due_date)}, {due.text}
            </span>
          )}
        </span>
      </span>
      <span className="hidden text-sm tabular-nums text-[var(--fg-dim)] xl:block">{day(r.issue_date) || "—"}</span>
      <span className="hidden text-sm tabular-nums text-[var(--fg-dim)] xl:block">
        {due ? (
          <>
            {day(r.due_date)}
            <span className={`block text-xs ${due.late ? "text-[var(--signal-ink)]" : ""}`}>{due.text}</span>
          </>
        ) : (
          "—"
        )}
      </span>
      <span className="text-right text-sm tabular-nums">
        {amount(partPaid ? r.balance : r.total)}
        {/* On a phone the name needs the width; another currency is still said. */}
        <span className={`ml-1 text-xs text-[var(--fg-dim)] ${r.currency === "MAD" ? "max-sm:hidden" : ""}`}>{r.currency}</span>
        {partPaid && <span className="block text-xs text-[var(--fg-dim)]">left of {amount(r.total)}</span>}
        <span className="mt-1 block xl:hidden">
          <Tag text={st.label} tone={st.tone} />
        </span>
      </span>
      <span className="hidden xl:block">
        <Tag text={st.label} tone={st.tone} />
      </span>
    </>
  );
  const linkCls = `grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 max-sm:pr-1 ${COLUMNS} ${ROW}`;

  async function remind() {
    const ok = await ask({
      title: `Remind ${r.client ?? "the client"} on WhatsApp?`,
      body: `A payment reminder for ${r.number} goes out now.`,
      confirmLabel: "Send reminder",
    });
    if (!ok) return;
    try {
      await admin.remindDocument(r.id);
      toast.success("Reminder sent on WhatsApp.");
      onChanged();
    } catch (e) {
      toast.error(e, "Could not send the reminder.");
    }
  }

  // The row's actions in one menu, the one that fits its state first.
  const items: RowMenuItem[] = [];
  const pdf: RowMenuItem = { label: "Open PDF", icon: MenuIcons.file, run: () => window.open(href0, "_blank", "noopener") };
  const client: RowMenuItem = { label: "Open client", icon: MenuIcons.open, run: () => router.push(`/admin/clients/${r.client_id}`) };
  const pay: RowMenuItem = {
    label: "Record payment",
    icon: MenuIcons.coins,
    run: () =>
      onPay({ id: r.id, number: r.number, client_id: r.client_id!, client: r.client ?? "", due: r.balance, currency: r.currency }),
  };
  const nudge: RowMenuItem = { label: "Remind on WhatsApp", icon: MenuIcons.bell, run: remind, hot: r.state === "late" };
  if (noClient) {
    if (r.state !== "cancelled") items.push(pdf);
  } else if (r.state === "late") {
    if (mayManage) items.push({ ...nudge }, pay);
    items.push(client, pdf);
  } else if (r.state === "waiting") {
    if (mayManage) items.push(pay, { ...nudge, hot: false });
    items.push(client, pdf);
  } else if (r.state === "draft") {
    items.push({ ...client, label: "Open draft", run: () => router.push(href) });
  } else if (r.state === "paid" || r.state === "credit_note") {
    items.push(pdf, client);
  } else {
    items.push(client, pdf);
  }

  return (
    <li className="flex items-center gap-1 border-b border-[var(--hairline)] pr-2 sm:pr-3 last:border-b-0">
      {noClient ? (
        <a href={href} target="_blank" rel="noreferrer" className={linkCls} aria-label={`Open PDF of ${r.number ?? "draft"}`}>
          {body}
        </a>
      ) : (
        <Link href={href} className={linkCls}>
          {body}
        </Link>
      )}
      {items.length > 0 && <RowMenu items={items} label={`Actions for ${r.number ?? "draft"}`} />}
    </li>
  );
}
