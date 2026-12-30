"use client";

import { useCallback, useEffect, useState } from "react";

import { ExpenseModal } from "@/components/admin/expense-modal";
import { admin, type Client, type Expense } from "@/lib/admin/client";

const mad = (n: string | number) =>
  `${Number(n).toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} MAD`;

const day = (iso: string) =>
  new Date(`${iso.slice(0, 10)}T00:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });

/** Costs that belong to this client's works, with a button to add one. */
export function WorkExpenses({ client, canManage }: { client: Client; canManage: boolean }) {
  const [rows, setRows] = useState<Expense[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Expense | null>(null);
  const works = (client.engagements ?? []).map((e) => ({ id: e.id, title: e.title }));

  const load = useCallback(() => {
    admin.clientExpenses(client.id).then(
      (next) => {
        setRows(next);
        setFailed(false);
      },
      () => setFailed(true),
    );
  }, [client.id]);
  useEffect(load, [load]);

  if (failed && rows === null) {
    return (
      <p role="alert" className="mt-6 text-sm text-[var(--fg-dim)]">
        The costs did not load.{" "}
        <button type="button" onClick={load} className="link-action">
          Try again
        </button>
      </p>
    );
  }
  if (rows === null || (rows.length === 0 && !canManage)) return null;

  return (
    <section className="mt-6 border border-[var(--hairline)] bg-[var(--panel)]">
      <header className="flex flex-wrap items-baseline justify-between gap-3 border-b border-[var(--hairline)] px-5 py-3.5">
        <h2 className="panel-title">Costs of the work</h2>
        {canManage && works.length > 0 && (
          <button
            type="button"
            onClick={() => {
              setEditing(null);
              setOpen(true);
            }}
            className="link-action min-h-11 lg:min-h-6"
          >
            + Expense
          </button>
        )}
      </header>
      {rows.length === 0 ? (
        <p className="px-5 py-6 text-sm text-[var(--fg-faint)]">
          {works.length > 0 ? "No costs yet." : "Costs are kept on a piece of work: add the work first."}
        </p>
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
                    <span className="rounded-[4px] bg-[var(--color-ink-wash)] px-1.5 font-mono text-[0.75rem] text-[var(--fg-dim)]">
                      {x.engagement_title}
                    </span>
                  </span>
                  <span className="block text-xs text-[var(--fg-dim)]">
                    {day(x.spent_on)} · {x.category_label}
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
