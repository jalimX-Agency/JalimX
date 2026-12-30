"use client";

import { useCallback, useEffect, useState } from "react";

import { PANEL, PANEL_HEAD, ROW, RowChevron } from "@/components/admin/client-parts";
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
    <section className={`mt-4 sm:mt-5 ${PANEL}`}>
      <header className={PANEL_HEAD}>
        <h2 className="panel-title">
          Costs of the work
          {rows.length > 0 && (
            <span className="ml-2 font-normal tabular-nums text-[var(--fg-dim)]">
              {mad(rows.reduce((sum, x) => sum + Number(x.amount), 0))}
            </span>
          )}
        </h2>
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
        <p className="px-4 py-5 text-sm text-[var(--fg-dim)] sm:px-5">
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
                className={`flex items-center justify-between gap-4 ${ROW}`}
              >
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium">{x.title}</span>
                  <span className="mt-0.5 block text-xs text-[var(--fg-dim)]">
                    {[day(x.spent_on), x.category_label, x.engagement_title].filter(Boolean).join(" · ")}
                  </span>
                </span>
                <span className="flex shrink-0 items-center gap-3 text-sm tabular-nums">
                  {mad(x.amount)}
                  {canManage && <RowChevron />}
                </span>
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
