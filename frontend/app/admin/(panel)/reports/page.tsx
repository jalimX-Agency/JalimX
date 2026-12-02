"use client";

import { useCallback, useEffect, useState } from "react";

import { PanelsSkeleton } from "@/components/admin/skeleton";
import { useToast } from "@/components/admin/toast";
import { admin, isSignedOut, type RevenueReport } from "@/lib/admin/client";

/**
 * Money in and out, over any stretch of time.
 *
 * Billed is what issued documents say for the period — a credit note
 * counts against the month it was written, so a corrected month can dip.
 * Collected is what actually arrived, on the day it arrived. The two
 * rarely match inside a month; they meet over a year.
 *
 * The CSV is the same figures as a file, one row per document, for the
 * accountant or a spreadsheet.
 */

const money = (amount: string, currency: string) =>
  `${Number(amount).toLocaleString("en-GB", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} ${currency}`;

const monthName = (ym: string) =>
  new Date(`${ym}-01T00:00:00`).toLocaleDateString("en-GB", { month: "long", year: "numeric" });

// The calendar day as the person sees it, not the UTC day.
const iso = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export default function ReportsPage() {
  const now = new Date();
  const [from, setFrom] = useState(iso(new Date(now.getFullYear(), 0, 1)));
  const [to, setTo] = useState(iso(now));
  const [report, setReport] = useState<RevenueReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const toast = useToast();

  const load = useCallback((f: string, t: string) => {
    setLoading(true);
    admin.revenueReport(f, t).then(
      (r) => {
        setReport(r);
        setError(null);
        setLoading(false);
      },
      (e) => {
        setLoading(false);
        if (!isSignedOut(e)) setError(e.message);
      },
    );
  }, []);

  useEffect(() => {
    // The first load starts from the loading state already, so nothing is
    // set here until the answer comes back.
    admin.revenueReport(from, to).then(
      (r) => {
        setReport(r);
        setLoading(false);
      },
      (e) => {
        setLoading(false);
        if (!isSignedOut(e)) setError(e.message);
      },
    );
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  function apply() {
    if (!from || !to) return;
    if (from > to) {
      toast.error("The first date is after the last.");
      return;
    }
    load(from, to);
  }

  async function csv() {
    try {
      await admin.downloadInvoicesCsv(from, to);
    } catch (e) {
      toast.error(e, "The export failed.");
    }
  }

  return (
    <div>
      <h1 className="font-display text-2xl font-semibold tracking-tight">Reports</h1>
      <p className="mt-2 max-w-[60ch] text-sm text-[var(--fg-dim)]">
        What was billed and what was collected, between two dates. A credit
        note counts against the month it was written, so a corrected month
        can dip below what went out the door.
      </p>

      <div className="mt-8 flex flex-wrap items-end gap-4">
        <label className="block">
          <span className="mb-1.5 block text-xs font-medium text-[var(--fg-faint)]">From</span>
          <input
            type="date"
            className="admin-input tabular-nums"
            value={from}
            onChange={(e) => setFrom(e.target.value)}
          />
        </label>
        <label className="block">
          <span className="mb-1.5 block text-xs font-medium text-[var(--fg-faint)]">To</span>
          <input
            type="date"
            className="admin-input tabular-nums"
            value={to}
            onChange={(e) => setTo(e.target.value)}
          />
        </label>
        <button
          type="button"
          onClick={apply}
          className="bg-[var(--fg)] px-5 py-2.5 text-[0.8125rem] font-medium text-[var(--ground)]"
        >
          Show
        </button>
        <button
          type="button"
          onClick={csv}
          className="border border-[var(--hairline)] px-5 py-2.5 text-[0.8125rem] text-[var(--fg-dim)] hover:text-[var(--fg)]"
        >
          Download the CSV
        </button>
      </div>

      {error && (
        <p role="alert" className="mt-6 text-sm text-[var(--color-signal)]">
          {error}
        </p>
      )}

      {loading && !report ? (
        <div className="mt-8">
          <PanelsSkeleton panels={2} />
        </div>
      ) : report ? (
        <div className="mt-8 grid gap-8 lg:grid-cols-2">
          <Panel
            title="By month"
            hint={
              report.by_month.length > 0
                ? `${report.by_month.length} ${report.by_month.length === 1 ? "month" : "months"}`
                : "Nothing billed in this stretch"
            }
          >
            {report.by_month.length > 0 && (
              <ul>
                {report.by_month.map((row) => (
                  <Line
                    key={`${row.month}-${row.currency}`}
                    title={monthName(row.month)}
                    billed={money(row.billed, row.currency)}
                    collected={money(row.collected, row.currency)}
                  />
                ))}
              </ul>
            )}
          </Panel>

          <Panel
            title="By client"
            hint={
              report.by_client.length > 0
                ? `${report.by_client.length} ${report.by_client.length === 1 ? "client" : "clients"}`
                : "Nothing billed in this stretch"
            }
          >
            {report.by_client.length > 0 && (
              <ul>
                {report.by_client.map((row) => (
                  <Line
                    key={`${row.client_id}-${row.currency}`}
                    title={row.client}
                    billed={money(row.billed, row.currency)}
                    collected={money(row.collected, row.currency)}
                  />
                ))}
              </ul>
            )}
          </Panel>
        </div>
      ) : null}
    </div>
  );
}

function Panel({
  title,
  hint,
  children,
}: {
  title: string;
  hint: string;
  children: React.ReactNode;
}) {
  return (
    <section className="border border-[var(--hairline)] bg-[var(--panel)]">
      <header className="flex flex-wrap items-baseline justify-between gap-3 border-b border-[var(--hairline)] px-5 py-3.5">
        <h2 className="font-mono text-[0.66rem] uppercase tracking-[0.14em]">{title}</h2>
        <p className="text-xs text-[var(--fg-faint)]">{hint}</p>
      </header>
      {children}
    </section>
  );
}

/** Billed on top, collected quietly below — the pair belongs together. */
function Line({ title, billed, collected }: { title: string; billed: string; collected: string }) {
  return (
    <li className="flex flex-wrap items-baseline justify-between gap-x-5 gap-y-1 border-b border-[var(--hairline)] px-5 py-3.5 last:border-b-0">
      <span className="min-w-0 truncate text-sm">{title}</span>
      <span className="shrink-0 text-right">
        <span className="block text-sm tabular-nums">{billed}</span>
        <span className="mt-0.5 block text-xs tabular-nums text-[var(--fg-faint)]">
          {collected} in
        </span>
      </span>
    </li>
  );
}
