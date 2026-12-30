"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

import { ClientMark } from "@/components/admin/client-mark";
import { ROW, RowChevron } from "@/components/admin/client-parts";
import { chip, DIALOG, DIALOG_BODY, DialogHead, Modal } from "@/components/admin/modal";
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
  const [data, setData] = useState<MoneyDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [client, setClient] = useState("");
  const [grouped, setGrouped] = useState(false);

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
    <Modal open onClose={onClose} label={meta.title} wide>
      <div className={DIALOG}>
        <DialogHead icon="money" title={meta.title} note={meta.intro} />
        <div className={DIALOG_BODY}>
        {error ? (
          <p role="alert" className="text-sm text-[var(--signal-ink)]">
            {error}
          </p>
        ) : !data ? (
          <p className="text-sm text-[var(--fg-dim)]">Loading…</p>
        ) : (
          <div>
            <p>
              <span className="block font-display text-3xl font-semibold leading-none tabular-nums tracking-[-0.01em]">
                {sums(rows)}
              </span>
              <span className="mt-2 block text-[0.8125rem] tabular-nums text-[var(--fg-dim)]">
                {client ? "For this client" : "In all"} · {rows.length} {rows.length === 1 ? "line" : "lines"}
              </span>
            </p>

            <div className="mt-5 flex flex-wrap items-center gap-2">
              <select
                aria-label="Client"
                className="admin-input min-w-0 flex-1 basis-48"
                value={client}
                onChange={(e) => setClient(e.target.value)}
              >
                <option value="">All clients</option>
                {clients.map(([id, name]) => (
                  <option key={id} value={id}>
                    {name}
                  </option>
                ))}
              </select>
              <button type="button" aria-pressed={grouped} onClick={() => setGrouped((g) => !g)} className={chip(grouped)}>
                Group by client
              </button>
            </div>

            <section className="mt-4 overflow-hidden rounded-[6px] border border-[var(--hairline)]">
              {rows.length === 0 ? (
                <p className="px-5 py-6 text-sm text-[var(--fg-dim)]">Nothing here.</p>
              ) : grouped ? (
                groups.map(([name, list]) => (
                  <div key={name}>
                    <div className="flex items-center justify-between gap-3 border-b border-[var(--hairline)] bg-[var(--ground)] px-4 py-2.5 sm:px-5">
                      <span className="flex min-w-0 items-center gap-2.5 text-[0.8125rem] font-medium">
                        <ClientMark id={list[0]?.client_id} name={name} />
                        {name}
                      </span>
                      <span className="shrink-0 text-[0.8125rem] font-medium tabular-nums">{sums(list)}</span>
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
      </div>
    </Modal>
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
        className={`flex items-center gap-3 ${ROW}`}
      >
        {showClient && <ClientMark id={row.client_id} name={row.client} />}
        <span className="min-w-0 flex-1">
          {showClient && <span className="block truncate text-sm font-medium">{row.client}</span>}
          <span className={`block break-words ${showClient ? "mt-0.5 text-[0.8125rem] text-[var(--fg-dim)]" : "text-sm"}`}>
            {title}
          </span>
          {note && (
            <span className={`mt-0.5 block text-xs ${alarm ? "text-[var(--signal-ink)]" : "text-[var(--fg-faint)]"}`}>{note}</span>
          )}
        </span>
        <span className="shrink-0 text-right text-sm font-medium tabular-nums">{right}</span>
        <RowChevron />
      </Link>
    </li>
  );
}
