"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { useAdminUser } from "@/app/admin/(panel)/layout";
import { ClientPickerModal } from "@/components/admin/client-picker-modal";
import { MoneyTabs } from "@/components/admin/money-tabs";
import { QuickInvoiceModal } from "@/components/admin/quick-invoice-modal";
import { PanelsSkeleton } from "@/components/admin/skeleton";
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

const STATE: Record<InvoiceState, { label: string; cls: string }> = {
  late: { label: "Late", cls: "border-[var(--color-signal)] bg-[var(--color-signal-wash)] text-[var(--color-signal-dim)]" },
  waiting: { label: "Waiting", cls: "border-[var(--hairline)] text-[var(--fg-dim)]" },
  paid: { label: "Paid", cls: "border-[var(--link)] bg-[var(--color-jx-wash)] text-[var(--link)]" },
  draft: { label: "Draft", cls: "border-[var(--hairline)] text-[var(--fg-faint)]" },
  quote: { label: "Quote", cls: "border-[var(--hairline)] text-[var(--fg-dim)]" },
  credit_note: { label: "Credit note", cls: "border-[var(--hairline)] text-[var(--fg-dim)]" },
  cancelled: { label: "Cancelled", cls: "border-[var(--hairline)] text-[var(--fg-faint)] line-through" },
};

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

  const key = `${status}|${q}|${clientId}|${from}|${to}|${tick}`;
  const [data, setData] = useState<{ key: string; list: InvoiceList } | null>(null);
  const [failed, setFailed] = useState<{ key: string; message: string } | null>(null);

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
    <div className="pb-28 sm:pb-8">
      <MoneyTabs />
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight">Invoices</h1>
          <p className="mt-1.5 max-w-[60ch] text-sm text-[var(--fg-dim)]">
            Every quote, invoice and credit note in one list, for clients and for people who are not.
          </p>
        </div>
        {mayManage && (
          <div className="fixed inset-x-0 bottom-0 z-20 flex gap-2 border-t border-[var(--hairline)] bg-[var(--ground)] p-3 sm:static sm:z-auto sm:border-0 sm:bg-transparent sm:p-0">
            <button
              type="button"
              onClick={() => setQuick(true)}
              className="min-h-11 flex-1 rounded-[6px] border border-[var(--hairline)] bg-[var(--panel)] px-4 text-sm font-medium sm:flex-none"
            >
              + Quick invoice
            </button>
            <button
              type="button"
              onClick={() => setPicking(true)}
              className="min-h-11 flex-1 rounded-[6px] bg-[var(--fg)] px-4 text-sm font-medium text-[var(--ground)] sm:flex-none"
            >
              + Invoice
            </button>
          </div>
        )}
      </div>

      {s && (
        <div className={`mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4 ${loading ? "opacity-60" : ""}`}>
          <Kpi label="Owed" value={s.owed} note={`${s.owed_count} open`} />
          <Kpi label="Late" value={s.late} note={`${s.late_count} past due`} hot={s.late_count > 0} />
          <Kpi label="Paid this month" value={s.paid_month} note={`${s.paid_month_count} ${s.paid_month_count === 1 ? "invoice" : "invoices"}`} />
          <Kpi label="Drafts" value={s.drafts} note={`${s.draft_count} not sent`} />
        </div>
      )}

      <div className="-mx-1 mt-5 flex gap-1.5 overflow-x-auto px-1 pb-1" role="radiogroup" aria-label="Status">
        {CHIPS.map(([k, label]) => (
          <button
            key={k}
            type="button"
            role="radio"
            aria-checked={status === k}
            onClick={() => setStatus(k)}
            className={`min-h-11 shrink-0 rounded-[6px] border px-3.5 text-sm font-medium ${
              status === k
                ? "border-[var(--link)] bg-[var(--color-jx-wash)] text-[var(--link)]"
                : "border-[var(--hairline)] bg-[var(--panel)] text-[var(--fg-dim)]"
            }`}
          >
            {label}
            {list && <span className="ml-1.5 font-mono text-xs opacity-70">{list.meta.counts[k]}</span>}
          </button>
        ))}
      </div>

      <div className="mt-3 flex flex-wrap gap-3">
        <input
          type="search"
          aria-label="Search invoices"
          placeholder="Search number, client or title"
          className="admin-input min-h-11 min-w-0 flex-1 basis-56"
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
        />
        <select
          aria-label="Client"
          className="admin-input min-h-11 min-w-0 flex-1 basis-44"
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
        <div className="grid w-full grid-cols-2 gap-3 sm:flex sm:w-auto">
          <input type="date" aria-label="From" className="admin-input min-h-11 min-w-0 tabular-nums" value={from} onChange={(e) => setFrom(e.target.value)} />
          <input type="date" aria-label="To" className="admin-input min-h-11 min-w-0 tabular-nums" value={to} onChange={(e) => setTo(e.target.value)} />
        </div>
      </div>

      {error && (
        <p role="alert" className="mt-5 text-sm text-[var(--color-signal)]">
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
        <div className={`mt-4 rounded-[6px] border border-[var(--hairline)] bg-[var(--panel)] ${loading ? "opacity-60" : ""}`}>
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
            <ul>
              {list.data.map((r) => (
                <Row key={r.id} r={r} />
              ))}
            </ul>
          )}
        </div>
      ) : null}

      <QuickInvoiceModal open={quick} onClose={() => setQuick(false)} onCreated={reload} />
      <ClientPickerModal open={picking} onClose={() => setPicking(false)} />
    </div>
  );
}

function Kpi({ label, value, note, hot }: { label: string; value: string; note: string; hot?: boolean }) {
  return (
    <div className={`rounded-[6px] border bg-[var(--panel)] p-4 ${hot ? "border-[var(--color-signal)]" : "border-[var(--hairline)]"}`}>
      <p className="text-xs text-[var(--fg-faint)]">{label}</p>
      <p className="mt-1.5 font-display text-2xl font-bold tabular-nums">
        {whole(Number(value))} <small className="font-mono text-xs font-medium text-[var(--fg-faint)]">MAD</small>
      </p>
      <p className={`mt-0.5 font-mono text-xs tabular-nums ${hot ? "text-[var(--color-signal-dim)]" : "text-[var(--fg-faint)]"}`}>{note}</p>
    </div>
  );
}

function Row({ r }: { r: InvoiceRow }) {
  const st = STATE[r.state];
  const noClient = !r.client_id;
  const who = noClient ? r.bill_to || "" : r.client || "";
  const sub = [
    r.subject,
    r.state === "late" ? `${r.days_late} days late` : r.due_date && r.state === "waiting" ? `due ${day(r.due_date)}` : day(r.issue_date),
  ]
    .filter(Boolean)
    .join(" · ");
  const body = (
    <>
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="font-mono text-sm font-medium">{r.number ?? "Draft"}</span>
          <span className={`rounded-[4px] border px-1.5 text-xs ${st.cls}`}>{st.label}</span>
          {noClient && (
            <span className="rounded-[4px] border border-dashed border-[var(--fg-faint)] px-1.5 text-xs text-[var(--fg-dim)]">
              No client
            </span>
          )}
        </span>
        <span className="mt-0.5 block truncate text-sm">{who}</span>
        <span className="block truncate text-xs text-[var(--fg-faint)]">{sub}</span>
      </span>
      <span className="shrink-0 text-right">
        <span className="block font-display text-base font-bold tabular-nums">
          {amount(r.total)} <small className="font-mono text-xs font-medium text-[var(--fg-faint)]">{r.currency}</small>
        </span>
        {Number(r.balance) > 0 && r.state !== "draft" && r.state !== "quote" && (
          <span className="block font-mono text-xs tabular-nums text-[var(--fg-faint)]">{amount(r.balance)} left</span>
        )}
      </span>
    </>
  );
  const cls = "flex min-h-16 items-center justify-between gap-4 px-4 py-2.5 hover:bg-[var(--color-ink-wash)]";
  return (
    <li className="border-b border-[var(--hairline)] last:border-b-0">
      {noClient ? (
        <a href={admin.documentPdf(r.id)} target="_blank" rel="noreferrer" className={cls} aria-label={`Open PDF of ${r.number ?? "draft"}`}>
          {body}
        </a>
      ) : (
        <Link href={`/admin/clients/${r.client_id}`} className={cls}>
          {body}
        </Link>
      )}
    </li>
  );
}
