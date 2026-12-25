"use client";

import { useEffect, useMemo, useState } from "react";

import { DateInput } from "@/components/admin/date-input";
import { ClientMark } from "@/components/admin/client-mark";
import { useAdminUser } from "@/app/admin/(panel)/layout";
import { MoneyTabs } from "@/components/admin/money-tabs";
import { ExpenseModal } from "@/components/admin/expense-modal";
import { ReportLinesModal, type LinesTarget } from "@/components/admin/report-lines-modal";
import { PanelsSkeleton } from "@/components/admin/skeleton";
import { useToast } from "@/components/admin/toast";
import { TrendChart, type TrendMonth } from "@/components/admin/trend-chart";
import {
  admin,
  can,
  EXPENSE_CATEGORIES,
  isSignedOut,
  type Expense,
  type RevenueReport,
} from "@/lib/admin/client";

/**
 * Money in, money out, and what is left, over any stretch of time.
 *
 * Billed is what issued documents say for the period; a credit note counts
 * against the month it was written. Collected is what actually arrived, on
 * the day it arrived. Expenses are what was paid out, in MAD, with the VAT
 * inside each one. Profit here is cash: collected less expenses.
 *
 * The headline figures are in MAD, the currency expenses are kept in; any
 * other currency stays in the month and client rows below.
 *
 * The CSV is the invoices as a file, one row per document, for the
 * accountant or a spreadsheet.
 */

const num = (n: string | number | undefined) => Number(n ?? 0);
const whole = (n: number) => n.toLocaleString("en-GB", { maximumFractionDigits: 0 });
const cents = (n: number | string) =>
  num(n).toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const monthName = (ym: string) =>
  new Date(`${ym}-01T00:00:00`).toLocaleDateString("en-GB", { month: "long", year: "numeric" });
const dayName = (d: string) =>
  new Date(`${d}T00:00:00`).toLocaleDateString("en-GB", { day: "2-digit", month: "short" });

// The calendar day as the person sees it, not the UTC day.
const iso = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

type PeriodKey = "month" | "quarter" | "year" | "last-year" | "custom";
const PERIODS: [PeriodKey, string][] = [
  ["month", "This month"],
  ["quarter", "This quarter"],
  ["year", "This year"],
  ["last-year", "Last year"],
  ["custom", "Custom dates"],
];

function rangeFor(key: PeriodKey, now = new Date()): [string, string] {
  const y = now.getFullYear();
  const m = now.getMonth();
  if (key === "month") return [iso(new Date(y, m, 1)), iso(now)];
  if (key === "quarter") return [iso(new Date(y, m - (m % 3), 1)), iso(now)];
  if (key === "last-year") return [iso(new Date(y - 1, 0, 1)), iso(new Date(y - 1, 11, 31))];
  return [iso(new Date(y, 0, 1)), iso(now)];
}

/** Every month from the first date to the last, so a quiet month still shows. */
function monthsBetween(from: string, to: string): string[] {
  const out: string[] = [];
  const end = to.slice(0, 7);
  let [y, m] = from.slice(0, 7).split("-").map(Number);
  while (`${y}-${String(m).padStart(2, "0")}` <= end && out.length < 60) {
    out.push(`${y}-${String(m).padStart(2, "0")}`);
    m += 1;
    if (m > 12) {
      m = 1;
      y += 1;
    }
  }
  return out;
}

export default function ReportsPage() {
  const user = useAdminUser();
  const mayManage = can(user, "money.manage");
  const toast = useToast();

  const [period, setPeriod] = useState<PeriodKey>("year");
  const [[from, to], setRange] = useState<[string, string]>(() => rangeFor("year"));
  const [category, setCategory] = useState("");
  const [tick, setTick] = useState(0);
  // The answer carries the question it answers, so "loading" is simply
  // that the shown answer is for an older question; the old figures stay
  // on screen, dimmed, until the new ones land.
  const key = `${from}|${to}|${category}|${tick}`;
  const [data, setData] = useState<{ key: string; report: RevenueReport; expenses: { rows: Expense[]; total: number } } | null>(null);
  const [failed, setFailed] = useState<{ key: string; message: string } | null>(null);
  const [editing, setEditing] = useState<{ expense: Expense | null } | null>(null);
  const [lines, setLines] = useState<LinesTarget | null>(null);

  useEffect(() => {
    let live = true;
    Promise.all([admin.revenueReport(from, to), admin.expenses(from, to, category)]).then(
      ([r, e]) => {
        if (live) setData({ key, report: r, expenses: { rows: e.data, total: e.meta.total } });
      },
      (e) => {
        if (live && !isSignedOut(e)) setFailed({ key, message: e.message });
      },
    );
    return () => {
      live = false;
    };
  }, [key, from, to, category]);

  const report = data?.report ?? null;
  const expenses = data?.expenses ?? null;
  const loading = !data || data.key !== key;
  const error = failed?.key === key ? failed.message : null;
  const reload = () => setTick((t) => t + 1);

  function pick(key: PeriodKey) {
    setPeriod(key);
    if (key !== "custom") setRange(rangeFor(key));
  }

  function setDate(which: 0 | 1, value: string) {
    const next: [string, string] = which === 0 ? [value, to] : [from, value];
    if (!next[0] || !next[1]) return;
    if (next[0] > next[1]) {
      toast.error("The first date is after the last.");
      return;
    }
    setRange(next);
  }

  async function csv() {
    try {
      await admin.downloadInvoicesCsv(from, to);
    } catch (e) {
      toast.error(e, "The export failed.");
    }
  }

  const s = report?.summary;
  const trend: TrendMonth[] = useMemo(() => {
    if (!report) return [];
    const collected = new Map<string, number>();
    for (const r of report.by_month) {
      if (r.currency === "MAD") collected.set(r.month, num(r.collected));
    }
    const spent = new Map(report.expenses.by_month.map((m) => [m.month, num(m.amount)]));
    return monthsBetween(from, to).map((month) => ({
      month,
      collected: collected.get(month) ?? 0,
      expenses: spent.get(month) ?? 0,
    }));
  }, [report, from, to]);

  const hasVat = !!s && s.registered;
  const noData = !!s && num(s.billed) === 0 && num(s.collected) === 0 && num(s.expenses) === 0;

  return (
    <div className="pb-40 sm:pb-8">
      <MoneyTabs />
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="page-title">Reports</h1>
          <p className="mt-1.5 max-w-[60ch] text-sm text-[var(--fg-dim)]">
            Money in, money out, and what is left. A credit note counts against the month it was
            written.
          </p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={csv}
            className="hidden min-h-11 rounded-[6px] border border-[var(--hairline)] bg-[var(--panel)] px-4 text-sm font-medium sm:inline-flex sm:items-center"
          >
            Download CSV
          </button>
          {mayManage && (
            <button
              type="button"
              onClick={() => setEditing({ expense: null })}
              className="btn-primary hidden sm:inline-flex sm:items-center"
            >
              + Expense
            </button>
          )}
        </div>
      </div>

      <div className="-mx-1 mt-5 flex gap-1.5 overflow-x-auto px-1 pb-1" role="radiogroup" aria-label="Period">
        {PERIODS.map(([key, label]) => (
          <button
            key={key}
            type="button"
            role="radio"
            aria-checked={period === key}
            onClick={() => pick(key)}
            className={`min-h-11 shrink-0 rounded-[6px] border px-3.5 text-sm font-medium ${
              period === key
                ? "border-[var(--link)] bg-[var(--color-jx-wash)] text-[var(--link)]"
                : "border-[var(--hairline)] bg-[var(--panel)] text-[var(--fg-dim)]"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {period === "custom" && (
        <div className="mt-3 flex flex-wrap gap-3">
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-[var(--fg-faint)]">From</span>
            <DateInput className="admin-input min-h-11 tabular-nums" value={from} onChange={(e) => setDate(0, e.target.value)} />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-[var(--fg-faint)]">To</span>
            <DateInput className="admin-input min-h-11 tabular-nums" value={to} onChange={(e) => setDate(1, e.target.value)} />
          </label>
        </div>
      )}

      {error && (
        <p role="alert" className="mt-5 text-sm text-[var(--signal-ink)]">
          {error}{" "}
          <button type="button" className="underline" onClick={reload}>
            Try again
          </button>
        </p>
      )}

      {!report && loading ? (
        <div className="mt-6">
          <PanelsSkeleton panels={2} />
        </div>
      ) : report && s ? (
        <div className={`mt-4 transition-opacity ${loading ? "opacity-60" : ""}`}>
          <div className={`grid grid-cols-2 gap-3 ${num(s.team_paid) > 0 ? "lg:grid-cols-5" : "lg:grid-cols-4"}`}>
            <Kpi label="Billed" value={s.billed} prev={s.previous.billed} />
            <Kpi label="Collected" value={s.collected} prev={s.previous.collected} />
            {/* Shares paid to the team came in from the client but are not yours. */}
            {num(s.team_paid) > 0 && (
              <Kpi label="Paid to the team" value={s.team_paid} prev={s.previous.team_paid ?? "0"} costly />
            )}
            <Kpi label="Expenses" value={s.expenses} prev={s.previous.expenses} costly />
            <div className="rounded-[6px] border border-[var(--fg)] bg-[var(--fg)] p-4 text-[var(--ground)]">
              <p className="text-xs text-[color-mix(in_oklab,var(--ground)_65%,transparent)]">
                {s.registered
                  ? "Profit (VAT left out)"
                  : num(s.team_paid) > 0
                    ? "Profit (collected − team − expenses)"
                    : "Profit (collected − expenses)"}
              </p>
              <p className="mt-1.5 font-display text-2xl font-bold tabular-nums">
                {whole(num(s.profit))} <small className="font-mono text-xs font-medium opacity-60">MAD</small>
              </p>
              <p className="mt-0.5 font-mono text-xs tabular-nums text-[#9cc7e6]">
                Still owed to you: {whole(num(s.owed))} MAD
              </p>
            </div>
          </div>

          {s.other_currencies.length > 0 && (
            <p className="mt-2 text-xs text-[var(--fg-faint)]">
              Totals are in MAD. {s.other_currencies.join(", ")} are in the month and client lists below only.
            </p>
          )}

          {hasVat && (
            <div className="mt-3 flex flex-wrap items-center gap-x-6 gap-y-1 rounded-[6px] border border-[var(--hairline)] bg-[var(--panel)] px-4 py-3 text-sm tabular-nums">
              <span className="font-medium">VAT</span>
              <span className="text-[var(--fg-dim)]">In what you collected {cents(s.tva_collected)}</span>
              <span className="text-[var(--fg-dim)]">Deductible on expenses {cents(s.tva_paid)}</span>
              <span className="font-medium">
                {num(s.tva_due) >= 0 ? "To pay" : "To recover"} {cents(Math.abs(num(s.tva_due)))} MAD
              </span>
            </div>
          )}

          {noData && (
            <p className="mt-4 rounded-[6px] border border-dashed border-[var(--hairline)] px-4 py-6 text-center text-sm text-[var(--fg-dim)]">
              Nothing billed, collected or spent in this stretch.
            </p>
          )}

          <div className="mt-3 grid grid-cols-[minmax(0,1fr)] gap-3 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
            <Card title="Monthly trend" hint="Are you spending more than you collect?">
              <TrendChart months={trend} />
            </Card>
            <Card title="Where the money goes" hint="Biggest categories first.">
              <Categories report={report} />
            </Card>
          </div>

          <Card
            className="mt-3"
            title="Expenses"
            hint={expenses && expenses.total > expenses.rows.length ? `Latest ${expenses.rows.length} of ${expenses.total}` : undefined}
            action={
              <select
                aria-label="Category"
                className="admin-input min-h-11 w-auto max-w-[11rem]"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
              >
                <option value="">All categories</option>
                {EXPENSE_CATEGORIES.map(([k, l]) => (
                  <option key={k} value={k}>
                    {l}
                  </option>
                ))}
              </select>
            }
          >
            {expenses && expenses.rows.length === 0 ? (
              <div className="py-6 text-center">
                <p className="text-sm text-[var(--fg-dim)]">
                  {category ? "No expense in this category for this stretch." : "No expenses recorded for this stretch."}
                </p>
                {mayManage && !category && (
                  <button
                    type="button"
                    onClick={() => setEditing({ expense: null })}
                    className="btn-primary mt-3"
                  >
                    Add your first expense
                  </button>
                )}
              </div>
            ) : (
              <ul>
                {expenses?.rows.map((e) => (
                  <li key={e.id} className="border-b border-[var(--hairline)] last:border-b-0">
                    <button
                      type="button"
                      disabled={!mayManage}
                      onClick={() => setEditing({ expense: e })}
                      className="grid min-h-14 w-full grid-cols-[3.75rem_minmax(0,1fr)_auto] items-center gap-3 py-2 text-left enabled:hover:bg-[var(--color-ink-wash)]"
                    >
                      <span className="font-mono text-xs text-[var(--fg-faint)]">{dayName(e.spent_on)}</span>
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-medium">{e.title}</span>
                        <span
                          className={`mt-0.5 inline-block rounded-[4px] border px-2 text-xs ${
                            e.repeats
                              ? "border-[#cfe1f0] bg-[var(--color-jx-wash)] text-[var(--link)]"
                              : "border-[var(--hairline)] bg-[var(--ground)] text-[var(--fg-dim)]"
                          }`}
                        >
                          {e.category_label}
                          {e.repeats ? " · monthly" : ""}
                          {num(e.tva_rate) > 0 ? ` · VAT ${num(e.tva_rate)}%${e.tva_deductible ? "" : " not deducted"}` : ""}
                        </span>
                      </span>
                      <span className="font-mono text-sm tabular-nums">−{cents(e.amount)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <div className="mt-3 grid grid-cols-[minmax(0,1fr)] gap-3 lg:grid-cols-2">
            <Card title="By month" hint="Tap a month to see its invoices.">
              {report.by_month.length === 0 ? (
                <p className="py-4 text-sm text-[var(--fg-dim)]">Nothing billed in this stretch.</p>
              ) : (
                <ul>
                  {report.by_month.map((row) => (
                    <Line
                      key={`${row.month}-${row.currency}`}
                      title={monthName(row.month)}
                      billed={`${cents(row.billed)} ${row.currency}`}
                      collected={`${cents(row.collected)} ${row.currency}`}
                      onOpen={() => setLines({ title: monthName(row.month), month: row.month })}
                    />
                  ))}
                </ul>
              )}
            </Card>
            <Card title="By client" hint="Tap a client to see what they owe.">
              {report.by_client.length === 0 ? (
                <p className="py-4 text-sm text-[var(--fg-dim)]">Nothing billed in this stretch.</p>
              ) : (
                <ul>
                  {report.by_client.map((row) => (
                    <Line
                      key={`${row.client_id}-${row.currency}`}
                      mark={<ClientMark id={row.client_id} name={row.client} />}
                      title={row.client || "No client"}
                      billed={`${cents(row.billed)} ${row.currency}`}
                      collected={`${cents(row.collected)} ${row.currency}`}
                      onOpen={() => setLines({ title: row.client || "No client", clientId: row.client_id })}
                    />
                  ))}
                </ul>
              )}
            </Card>
          </div>
        </div>
      ) : null}

      {/* On a phone the add button stays in reach, above the bottom tab bar (which would otherwise cover it). */}
      {mayManage && (
        <div className="fixed inset-x-0 bottom-[calc(3.5rem+env(safe-area-inset-bottom))] z-20 border-t border-[var(--hairline)] bg-[var(--ground)] p-3 sm:hidden">
          <button
            type="button"
            onClick={() => setEditing({ expense: null })}
            className="btn-primary min-h-12 w-full"
          >
            + Expense
          </button>
        </div>
      )}

      <ExpenseModal
        open={!!editing}
        expense={editing?.expense ?? null}
        onClose={() => setEditing(null)}
        onSaved={reload}
      />
      <ReportLinesModal target={lines} from={from} to={to} onClose={() => setLines(null)} />
    </div>
  );
}

function change(now: number, before: number) {
  if (before === 0) return null;
  return Math.round(((now - before) * 100) / Math.abs(before));
}

function Kpi({ label, value, prev, costly }: { label: string; value: string; prev: string; costly?: boolean }) {
  const pct = change(num(value), num(prev));
  // More spending is the thing to notice; more income is plain good news.
  const warn = pct !== null && (costly ? pct > 0 : pct < 0);
  return (
    <div className="rounded-[6px] border border-[var(--hairline)] bg-[var(--panel)] p-4">
      <p className="text-xs text-[var(--fg-dim)]">{label}</p>
      <p className="mt-1.5 font-display text-2xl font-bold tabular-nums">
        {whole(num(value))} <small className="font-mono text-xs font-medium text-[var(--fg-faint)]">MAD</small>
      </p>
      <p className={`mt-0.5 font-mono text-xs tabular-nums ${warn ? "text-[var(--signal-ink)]" : "text-[var(--link)]"}`}>
        {pct === null ? "No earlier figure" : `${pct > 0 ? "+" : ""}${pct}% vs previous period`}
      </p>
    </div>
  );
}

function Categories({ report }: { report: RevenueReport }) {
  const all = report.expenses.by_category;
  if (all.length === 0) {
    return <p className="py-4 text-sm text-[var(--fg-dim)]">No spending to split yet.</p>;
  }
  // Six rows at most; the rest fold into one grey line.
  const top = all.slice(0, 6);
  const rest = all.slice(6);
  const restAmount = rest.reduce((n, c) => n + num(c.amount), 0);
  const restShare = rest.reduce((n, c) => n + c.share, 0);
  const biggest = Math.max(...all.map((c) => num(c.amount)), 1);
  return (
    <div>
      {top.map((c) => (
        <CatRow key={c.category} label={c.label} amount={num(c.amount)} share={c.share} width={(num(c.amount) / biggest) * 100} />
      ))}
      {rest.length > 0 && (
        <CatRow label={`Other (${rest.length})`} amount={restAmount} share={restShare} width={(restAmount / biggest) * 100} grey />
      )}
    </div>
  );
}

function CatRow({ label, amount, share, width, grey }: { label: string; amount: number; share: number; width: number; grey?: boolean }) {
  return (
    <div className="grid min-h-9 grid-cols-[6.5rem_minmax(0,1fr)_4rem] items-center gap-2.5 py-0.5 sm:grid-cols-[8.5rem_1fr_5.5rem]">
      <span className="text-sm leading-tight">{label}</span>
      <span className="h-2.5 overflow-hidden rounded-[3px] bg-[var(--hairline)]">
        <i
          className="block h-full"
          style={{ width: `${Math.max(width, 2)}%`, background: grey ? "#aeb2b8" : "var(--color-jx)" }}
        />
      </span>
      <span className="text-right font-mono text-[0.8125rem] tabular-nums">
        {whole(amount)}
        <em className="ml-1.5 hidden font-normal not-italic text-[var(--fg-faint)] sm:inline">{Math.round(share)}%</em>
      </span>
    </div>
  );
}

function Card({
  title,
  hint,
  action,
  className = "",
  children,
}: {
  title: string;
  hint?: string;
  action?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <section className={`rounded-[6px] border border-[var(--hairline)] bg-[var(--panel)] p-4 ${className}`}>
      <header className="mb-2 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-base font-bold">{title}</h2>
          {hint && <p className="text-[0.8125rem] text-[var(--fg-dim)]">{hint}</p>}
        </div>
        {action}
      </header>
      {children}
    </section>
  );
}

/** Billed on top, collected quietly below; the pair belongs together. */
function Line({ mark, title, billed, collected, onOpen }: { mark?: React.ReactNode; title: string; billed: string; collected: string; onOpen: () => void }) {
  return (
    <li className="border-b border-[var(--hairline)] last:border-b-0">
      <button
        type="button"
        onClick={onOpen}
        className="flex min-h-14 w-full items-center justify-between gap-4 py-2 text-left hover:bg-[var(--color-ink-wash)]"
      >
        <span className="flex min-w-0 items-center gap-2.5">
          {mark}
          <span className="min-w-0 truncate text-sm">{title}</span>
        </span>
        <span className="shrink-0 text-right">
          <span className="block font-mono text-sm tabular-nums">{billed}</span>
          <span className="block font-mono text-xs tabular-nums text-[var(--fg-faint)]">{collected} in</span>
        </span>
      </button>
    </li>
  );
}
