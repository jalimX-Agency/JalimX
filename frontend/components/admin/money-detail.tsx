"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";

import { ClientMark } from "@/components/admin/client-mark";
import { admin, isSignedOut, type MoneyDetail, type MoneyKind, type MoneyRow } from "@/lib/admin/client";

/**
 * Where each figure on Today comes from, one row at a time, in a window
 * over the Today page so there is nothing to navigate back from.
 *
 * The total on top is the card's own figure; the rows are what it is made
 * of. A row opens the client, so a wrong figure can be followed to the
 * invoice, payment or work that made it.
 */

const money = (amount: string | undefined, currency: string) =>
  `${Number(amount ?? 0).toLocaleString("en-GB", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} ${currency}`;

const date = (iso?: string | null) =>
  iso ? new Date(`${iso}T00:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "";

const KINDS: Record<MoneyKind, { title: string; intro: string; amount: (r: MoneyRow) => string | undefined }> = {
  owed: {
    title: "Owed to you",
    intro: "Every issued invoice that still has a balance, after payments and credit notes. The total is the card on Today.",
    amount: (r) => r.balance,
  },
  "came-in": {
    title: "Came in this month",
    intro: "Every payment received this month, on the invoice it paid, less the team shares you paid out this month. Cancelled invoices are left out, as on the card.",
    amount: (r) => r.amount,
  },
  monthly: {
    title: "Every month",
    intro: "Each piece of work that runs on and is active, with its monthly amount. The total is what comes in each month if nothing changes.",
    amount: (r) => r.amount,
  },
};

export function MoneyDetailModal({ kind, onClose }: { kind: MoneyKind; onClose: () => void }) {
  const meta = KINDS[kind];
  const dialog = useRef<HTMLDialogElement>(null);
  const [data, setData] = useState<MoneyDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [client, setClient] = useState("");
  const [grouped, setGrouped] = useState(false);

  useEffect(() => {
    const el = dialog.current;
    if (el && !el.open) el.showModal();
  }, []);

  useEffect(() => {
    let live = true;
    admin.moneyDetail(kind).then(
      (d) => live && setData(d),
      (e) => live && !isSignedOut(e) && setError(e.message),
    );
    return () => {
      live = false;
    };
  }, [kind]);

  const clients = useMemo(() => {
    const seen = new Map<number, string>();
    data?.rows.forEach((r) => r.client_id && seen.set(r.client_id, r.client));
    return [...seen.entries()].sort((a, b) => a[1].localeCompare(b[1]));
  }, [data]);

  const rows = useMemo(
    () => (data?.rows ?? []).filter((r) => !client || String(r.client_id) === client),
    [data, client],
  );

  const groups = useMemo(() => {
    const map = new Map<string, MoneyRow[]>();
    rows.forEach((r) => map.set(r.client, [...(map.get(r.client) ?? []), r]));
    return [...map.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  }, [rows]);

  const sums = (list: MoneyRow[]) => {
    const by = new Map<string, number>();
    list.forEach((r) => by.set(r.currency, (by.get(r.currency) ?? 0) + Math.round(Number(meta.amount(r) ?? 0) * 100)));
    return (
      [...by.entries()].map(([c, v]) => money((v / 100).toFixed(2), c)).join(" · ") ||
      money("0", data?.totals[0]?.currency ?? "MAD")
    );
  };

  const line = (r: MoneyRow) => (
    <Row
      key={`${r.document_id ?? ""}-${r.payment_id ?? ""}-${r.engagement_id ?? ""}-${r.user_id ?? ""}`}
      kind={kind}
      row={r}
      amount={money(meta.amount(r), r.currency)}
      showClient={!grouped}
    />
  );

  return (
    <dialog
      ref={dialog}
      aria-labelledby="money-title"
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.preventDefault();
          onClose();
        }
      }}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      // A click on the backdrop lands on the dialog element itself.
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="m-auto max-h-[calc(100dvh-2rem)] w-[min(44rem,calc(100vw-1.5rem))] overflow-y-auto rounded-[6px] border border-[var(--hairline)] bg-[var(--panel)] p-0 text-[var(--fg)] shadow-[0_24px_60px_-20px_rgb(0_0_0/0.45)] backdrop:bg-[color-mix(in_oklab,var(--ground)_30%,transparent)] backdrop:backdrop-blur-[3px]"
    >
      <div className="rounded-t-[5px] border-t-2 border-[var(--link)]">
        <header className="sticky top-0 z-10 flex items-start justify-between gap-4 border-b border-[var(--hairline)] bg-[var(--panel)] px-5 py-4">
          <div>
            <h2 id="money-title" className="font-display text-xl font-semibold tracking-tight">
              {meta.title}
            </h2>
            <p className="mt-1 max-w-[56ch] text-xs text-[var(--fg-dim)]">{meta.intro}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="-mr-2 shrink-0 px-3 py-1 text-xl leading-none text-[var(--fg-dim)] hover:text-[var(--fg)]"
          >
            ×
          </button>
        </header>

        {error ? (
          <p role="alert" className="px-5 py-6 text-sm text-[var(--signal-ink)]">
            {error}
          </p>
        ) : !data ? (
          <p className="px-5 py-6 text-sm text-[var(--fg-dim)]">Loading…</p>
        ) : (
          <div className="p-5">
            <dl className="grid grid-cols-3 gap-px overflow-hidden rounded-[6px] border border-[var(--hairline)] bg-[var(--hairline)]">
              <div className="col-span-2 bg-[var(--panel)] px-4 py-3">
                <dt className="font-mono text-[0.75rem] uppercase tracking-[0.14em] text-[var(--fg-faint)]">
                  {client ? "For this client" : "Total"}
                </dt>
                <dd className="mt-1 font-display text-xl tabular-nums">{sums(rows)}</dd>
              </div>
              <div className="bg-[var(--panel)] px-4 py-3">
                <dt className="font-mono text-[0.75rem] uppercase tracking-[0.14em] text-[var(--fg-faint)]">Lines</dt>
                <dd className="mt-1 font-display text-xl tabular-nums">{rows.length}</dd>
              </div>
            </dl>

            <div className="mt-4 flex flex-wrap items-center gap-4">
              <label className="block">
                <span className="sr-only">Client</span>
                <select className="admin-input" value={client} onChange={(e) => setClient(e.target.value)}>
                  <option value="">All clients</option>
                  {clients.map(([id, name]) => (
                    <option key={id} value={id}>
                      {name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex cursor-pointer items-center gap-2 text-sm text-[var(--fg-dim)]">
                <input type="checkbox" checked={grouped} onChange={(e) => setGrouped(e.target.checked)} />
                Group by client
              </label>
            </div>

            <section className="mt-4 border border-[var(--hairline)]">
              {rows.length === 0 ? (
                <p className="px-5 py-6 text-sm text-[var(--fg-dim)]">Nothing here.</p>
              ) : grouped ? (
                groups.map(([name, list]) => (
                  <div key={name}>
                    <div className="flex items-center justify-between border-b border-[var(--hairline)] bg-[color-mix(in_oklab,var(--fg)_3%,transparent)] px-5 py-2.5">
                      <span className="flex items-center gap-2.5 font-mono text-[0.75rem] uppercase tracking-[0.14em]">
                        <ClientMark id={list[0]?.client_id} name={name} />
                        {name}
                      </span>
                      <span className="text-sm tabular-nums">{sums(list)}</span>
                    </div>
                    <ul>{list.map(line)}</ul>
                  </div>
                ))
              ) : (
                <ul>{rows.map(line)}</ul>
              )}
            </section>
          </div>
        )}
      </div>
    </dialog>
  );
}

function Row({ kind, row, amount, showClient }: { kind: MoneyKind; row: MoneyRow; amount: string; showClient: boolean }) {
  let title = "";
  let note = "";
  let right = amount;
  let alarm = false;

  if (kind === "owed") {
    title = `${row.number ?? "Invoice"}${row.subject ? ` · ${row.subject}` : ""}`;
    const parts = [`Total ${money(row.total, row.currency)}`];
    if (Number(row.paid) > 0) parts.push(`paid ${money(row.paid, row.currency)}`);
    if (Number(row.credited) > 0) parts.push(`credited ${money(row.credited, row.currency)}`);
    parts.push(row.due_date ? `due ${date(row.due_date)}` : "no due date");
    if ((row.days_late ?? 0) > 0) {
      parts.push(`${row.days_late} ${row.days_late === 1 ? "day" : "days"} late`);
      alarm = true;
    }
    note = parts.join(" · ");
  } else if (kind === "came-in" && row.team_payout) {
    title = `${date(row.paid_on)} · paid out to the team`;
    note = row.subject ?? "";
  } else if (kind === "came-in") {
    title = `${date(row.paid_on)} · paid ${row.number ?? "an invoice"}`;
    note = [row.subject, row.method, row.reference].filter(Boolean).join(" · ");
  } else {
    title = row.title ?? "";
    note = row.starts_on ? `Since ${date(row.starts_on)}` : "";
    right = `${amount} / month`;
  }

  return (
    <li className="border-b border-[var(--hairline)] last:border-b-0">
      <Link
        href={`/admin/clients/${row.client_id}`}
        className="flex flex-wrap items-baseline justify-between gap-x-5 gap-y-1 px-5 py-3.5 hover:bg-[color-mix(in_oklab,var(--fg)_3%,transparent)]"
      >
        <span className="min-w-0">
          <span className="block break-words text-sm">
            {showClient && <ClientMark id={row.client_id} name={row.client} className="mr-2" />}
            {showClient && <span className="text-[var(--fg-dim)]">{row.client} — </span>}
            {title}
          </span>
          <span className="mt-0.5 block truncate text-xs text-[var(--fg-faint)]">{note}</span>
        </span>
        <span className={`shrink-0 text-sm tabular-nums ${alarm ? "text-[var(--signal-ink)]" : "text-[var(--fg-dim)]"}`}>{right}</span>
      </Link>
    </li>
  );
}
