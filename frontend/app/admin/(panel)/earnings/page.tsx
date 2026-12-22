"use client";

import { useEffect, useState } from "react";

import { ClientMark } from "@/components/admin/client-mark";
import { admin, type Earnings } from "@/lib/admin/client";

const money = (n: number) => n.toLocaleString("en-GB", { maximumFractionDigits: 2 });

const PILL: Record<string, { label: string; cls: string }> = {
  owed: { label: "Owed", cls: "border-[var(--color-signal)] bg-[color-mix(in_oklab,var(--color-signal)_10%,transparent)] text-[var(--signal-ink)]" },
  waiting: { label: "Waiting for the client", cls: "border-[var(--hairline)] text-[var(--fg-faint)]" },
  paid: { label: "Paid to you", cls: "border-[var(--link)] bg-[color-mix(in_oklab,var(--link)_8%,transparent)] text-[var(--link)]" },
};

/**
 * What the signed-in person is owed across the works they have a share in.
 * Their own lines only: the API never sends the price, the costs or anyone
 * else's share.
 */
export default function EarningsPage() {
  const [data, setData] = useState<Earnings | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    admin.myEarnings().then(setData, () => setFailed(true));
  }, []);

  const cards = data
    ? [
        { label: "Owed to you now", value: data.totals.owed, main: true },
        { label: "Waiting for the client", value: data.totals.waiting },
        { label: "Paid to you so far", value: data.totals.paid },
      ]
    : [];

  return (
    <div className="w-full max-w-4xl">
      <p className="eyebrow text-[var(--fg-faint)]">Your money</p>
      <h1 className="page-title mt-1.5">My earnings</h1>
      <p className="mt-1 text-sm text-[var(--fg-dim)]">Your share of each work you take part in. Only you see this page.</p>

      {failed ? (
        <p role="alert" className="mt-6 text-sm text-[var(--fg-dim)]">
          Could not load your earnings. Reload the page to try again.
        </p>
      ) : !data ? (
        <div className="mt-6 space-y-3" aria-busy="true" aria-label="Loading">
          <div className="grid gap-3 sm:grid-cols-3">
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-24 animate-pulse rounded-[6px] border border-[var(--hairline)] bg-[var(--panel)]" />
            ))}
          </div>
          <div className="h-44 animate-pulse rounded-[6px] border border-[var(--hairline)] bg-[var(--panel)]" />
        </div>
      ) : data.rows.length === 0 ? (
        <div className="mt-6 rounded-[6px] border border-[var(--hairline)] bg-[var(--panel)] p-6 text-sm text-[var(--fg-dim)]">
          You have no share in any work yet. When the owner gives you one, it shows up here.
        </div>
      ) : (
        <>
          <div className="mt-6 grid gap-3 sm:grid-cols-3">
            {cards.map((c) => (
              <div key={c.label} className={`rounded-[6px] border border-[var(--hairline)] bg-[var(--panel)] px-5 py-4 ${c.main ? "border-t-2 border-t-[var(--color-signal)]" : ""}`}>
                <span className="block font-mono text-[0.75rem] uppercase tracking-[0.12em] text-[var(--fg-faint)]">{c.label}</span>
                <span className="font-display mt-2 block text-3xl font-semibold tabular-nums">
                  {money(c.value)} <small className="font-mono text-[0.8125rem] font-medium text-[var(--fg-faint)]">MAD</small>
                </span>
              </div>
            ))}
          </div>

          <section className="mt-6 rounded-[6px] border border-[var(--hairline)] bg-[var(--panel)]" aria-label="By work">
            <h2 className="border-b border-[var(--hairline)] px-5 py-3.5 font-mono text-[0.75rem] uppercase tracking-[0.12em] text-[var(--fg-faint)]">By work</h2>
            <ul>
              {data.rows.map((r) => (
                <li key={r.work_id} className="flex min-h-14 flex-wrap items-center gap-x-4 gap-y-2 border-t border-[var(--hairline)] px-5 py-4 first:border-t-0">
                  <ClientMark id={r.client_id} name={r.client} size="md" />
                  <div className="min-w-0 flex-1 basis-40">
                    <span className="block break-words text-[0.95rem] font-medium">
                      {r.work}
                    </span>
                    <span className="mt-0.5 block text-xs text-[var(--fg-faint)]">
                      {r.client} · your share {r.percent}%{r.paid_at ? ` · paid ${r.paid_at}` : ""}
                    </span>
                  </div>
                  <span className="font-mono text-base tabular-nums">{money(r.amount)} MAD</span>
                  <span className={`rounded-[4px] border px-2.5 py-1.5 font-mono text-[0.75rem] uppercase tracking-[0.08em] ${PILL[r.status].cls}`}>{PILL[r.status].label}</span>
                </li>
              ))}
            </ul>
          </section>
          <p className="mt-4 text-xs text-[var(--fg-faint)]">A share is owed once the client has paid the whole work. You never see the work price, costs or other people&apos;s shares.</p>
        </>
      )}
    </div>
  );
}
