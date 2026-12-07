"use client";

import { useCallback, useEffect, useState } from "react";

import { ExpenseModal } from "@/components/admin/expense-modal";
import { admin, type Client, type Expense } from "@/lib/admin/client";

const mad = (n: string | number) =>
  `${Number(n).toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} MAD`;

/** Costs that belong to this client's works, with a button to add one. */
export function WorkExpenses({ client, canManage }: { client: Client; canManage: boolean }) {
  const [rows, setRows] = useState<Expense[] | null>(null);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Expense | null>(null);
  const works = (client.engagements ?? []).map((e) => ({ id: e.id, title: e.title }));

  const load = useCallback(() => {
    admin.clientExpenses(client.id).then(setRows).catch(() => setRows([]));
  }, [client.id]);
  useEffect(load, [load]);

  if (rows === null || (rows.length === 0 && !canManage)) return null;

  return (
    <section className="mt-6 border border-[var(--hairline)] bg-[var(--panel)]">
      <header className="flex flex-wrap items-baseline justify-between gap-3 border-b border-[var(--hairline)] px-5 py-3.5">
        <h2 className="font-mono text-[0.6875rem] uppercase tracking-[0.14em] text-[var(--fg-dim)]">Costs of the work</h2>
        {canManage && works.length > 0 && (
          <button
            type="button"
            onClick={() => {
              setEditing(null);
              setOpen(true);
            }}
            className="min-h-11 font-mono text-[0.6875rem] uppercase tracking-[0.12em] text-[var(--link)] lg:min-h-6"
          >
            + Expense
          </button>
        )}
      </header>
      {rows.length === 0 ? (
        <p className="px-5 py-6 text-sm text-[var(--fg-faint)]">No costs on this client&apos;s works yet.</p>
      ) : (
        <ul>
          {rows.map((x) => (
            <li key={x.id} className="border-b border-[var(--hairline)] last:border-b-0">
              <button
                type="button"
                disabled={!canManage}
                onClick={() => {
                  setEditing(x);
                  setOpen(true);
                }}
                className="flex min-h-14 w-full items-center justify-between gap-3 px-5 py-2 text-left"
              >
                <span className="min-w-0">
                  <span className="block truncate text-sm">
                    {x.title}{" "}
                    <span className="rounded-[4px] bg-[var(--color-ink-wash)] px-1.5 font-mono text-[0.6875rem] text-[var(--fg-dim)]">
                      {x.engagement_title}
                    </span>
                  </span>
                  <span className="block text-xs text-[var(--fg-dim)]">
                    {x.spent_on} · {x.category_label}
                  </span>
                </span>
                <span className="shrink-0 font-mono text-sm tabular-nums text-[var(--signal-ink)]">- {mad(x.amount)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <ExpenseModal
        open={open}
        expense={editing}
        works={works}
        defaultWork={works[0]?.id ?? null}
        onClose={() => setOpen(false)}
        onSaved={load}
      />
    </section>
  );
}
