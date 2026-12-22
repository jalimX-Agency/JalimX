"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { ClientMark } from "@/components/admin/client-mark";
import { Modal } from "@/components/admin/modal";
import { admin, isSignedOut, type ReportLine } from "@/lib/admin/client";

/**
 * The invoices behind one month or one client on Reports, so a figure can
 * be followed to the paper that made it. Each line opens the client.
 */

const money = (amount: string, currency: string) =>
  `${Number(amount).toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${currency}`;

const day = (iso: string | null) =>
  iso ? new Date(`${iso}T00:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short" }) : "";

export type LinesTarget = { title: string; month?: string; clientId?: number };

export function ReportLinesModal({
  target,
  from,
  to,
  onClose,
}: {
  target: LinesTarget | null;
  from: string;
  to: string;
  onClose: () => void;
}) {
  const key = target ? `${target.month ?? ""}|${target.clientId ?? ""}|${from}|${to}` : "";
  const [answer, setAnswer] = useState<{ key: string; rows?: ReportLine[]; error?: string } | null>(null);

  useEffect(() => {
    if (!key || !target) return;
    let live = true;
    admin.reportLines(from, to, { month: target.month, clientId: target.clientId }).then(
      (rows) => live && setAnswer({ key, rows }),
      (e) => {
        if (live && !isSignedOut(e)) setAnswer({ key, error: e.message });
      },
    );
    return () => {
      live = false;
    };
  }, [key, target, from, to]);

  const current = answer?.key === key ? answer : null;
  const rows = current?.rows ?? null;
  const error = current?.error ?? null;

  return (
    <Modal open={!!target} onClose={onClose} label={target?.title ?? "Invoices"} wide>
      <div className="px-5 pt-5 pb-2 sm:px-6">
        <h2 className="font-display text-xl font-bold tracking-tight">{target?.title}</h2>
        <p className="mt-1 text-sm text-[var(--fg-dim)]">Issued invoices and credit notes in this stretch.</p>
      </div>
      <div className="max-h-[calc(100dvh-14rem)] overflow-y-auto px-5 pb-2 sm:px-6">
        {error ? (
          <p role="alert" className="py-4 text-sm text-[var(--signal-ink)]">
            {error}
          </p>
        ) : !rows ? (
          <p className="py-6 text-sm text-[var(--fg-faint)]">Loading…</p>
        ) : rows.length === 0 ? (
          <p className="py-6 text-sm text-[var(--fg-dim)]">Nothing was issued here.</p>
        ) : (
          <ul>
            {rows.map((r) => (
              <li key={r.id} className="border-b border-[var(--hairline)] last:border-b-0">
                <Link
                  href={r.client_id ? `/admin/clients/${r.client_id}` : "/admin/invoices"}
                  className="flex min-h-14 items-center justify-between gap-4 py-2 hover:bg-[var(--color-ink-wash)]"
                >
                  <ClientMark id={r.client_id} name={r.client} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">
                      {r.number ?? "Draft"}
                      {r.type === "credit_note" && (
                        <span className="ml-2 rounded-[4px] border border-[var(--hairline)] px-1.5 text-xs font-normal text-[var(--fg-dim)]">
                          Credit note
                        </span>
                      )}
                    </span>
                    <span className="block truncate text-xs text-[var(--fg-faint)]">
                      {day(r.issue_date)} · {r.client || "No client"}
                    </span>
                  </span>
                  <span className="shrink-0 text-right">
                    <span className="block text-sm tabular-nums">{money(r.total, r.currency)}</span>
                    {Number(r.balance) > 0 && (
                      <span className="block text-xs tabular-nums text-[var(--signal-ink)]">
                        {money(r.balance, r.currency)} owed
                      </span>
                    )}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
      <div className="flex justify-end border-t border-[var(--hairline)] px-5 py-3 sm:px-6">
        <button
          type="button"
          onClick={onClose}
          className="min-h-11 rounded-[6px] border border-[var(--hairline)] px-4 text-sm"
        >
          Close
        </button>
      </div>
    </Modal>
  );
}
