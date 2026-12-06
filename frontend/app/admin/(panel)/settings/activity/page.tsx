"use client";

import { useCallback, useEffect, useState } from "react";

import { useAdminUser } from "@/app/admin/(panel)/layout";
import { RowsSkeleton } from "@/components/admin/skeleton";
import { useToast } from "@/components/admin/toast";
import { admin, isSignedOut, type ActivityPage, type ActivityRow } from "@/lib/admin/client";

/**
 * Who did what, and when. For the owner only.
 *
 * A plain list, newest first, that can be narrowed to one group of things
 * or one person. Passwords and message text are never in it: only that a
 * password was shown, and for which client.
 */

const when = (iso: string) => {
  const d = new Date(iso);
  const day = d.toDateString() === new Date().toDateString()
    ? "Today"
    : d.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
  return `${day} ${d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}`;
};

export default function ActivityPageView() {
  const me = useAdminUser();
  const toast = useToast();
  const [rows, setRows] = useState<ActivityRow[] | null>(null);
  const [meta, setMeta] = useState<ActivityPage["meta"] | null>(null);
  const [category, setCategory] = useState("");
  const [person, setPerson] = useState("");
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const iAmOwner = !!me?.roles?.includes("owner");

  const load = useCallback(() => {
    let live = true;
    setRows(null);
    setError(null);
    admin.activity(category, person).then(
      (r) => {
        if (!live) return;
        setRows(r.data);
        setMeta(r.meta);
      },
      (e) => live && !isSignedOut(e) && setError(e.message),
    );
    return () => {
      live = false;
    };
  }, [category, person]);

  useEffect(() => load(), [load]);

  async function more() {
    if (!meta?.next) return;
    setLoadingMore(true);
    try {
      const r = await admin.activity(category, person, meta.next);
      setRows((list) => [...(list ?? []), ...r.data]);
      setMeta(r.meta);
    } catch (e) {
      toast.error(e, "Could not load more.");
    } finally {
      setLoadingMore(false);
    }
  }

  if (me && !iAmOwner) {
    return <p className="text-sm text-[var(--fg-dim)]">Only an owner can see the activity.</p>;
  }

  const chips: [string, string][] = [["", "Everything"], ...Object.entries(meta?.categories ?? {})];

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight">Activity</h1>
          <p className="mt-2 max-w-[62ch] text-sm leading-relaxed text-[var(--fg-dim)]">
            Who did what, and when. Only the owner sees this. It is kept for 12 months and cannot be edited.
          </p>
        </div>
        <button
          type="button"
          onClick={() => admin.downloadActivityCsv(category, person).catch((e) => toast.error(e, "Could not download."))}
          className="min-h-11 border border-[var(--hairline)] bg-[var(--panel)] px-4 text-sm font-medium hover:border-[var(--fg-faint)] lg:min-h-9"
        >
          Download CSV
        </button>
      </header>

      <div className="flex flex-wrap items-center gap-2">
        <div className="-mx-1 flex max-w-full gap-2 overflow-x-auto px-1 pb-1" role="group" aria-label="Filter by group">
          {chips.map(([key, label]) => (
            <button
              key={key || "all"}
              type="button"
              aria-pressed={category === key}
              onClick={() => setCategory(key)}
              className={`min-h-11 shrink-0 whitespace-nowrap border px-3.5 text-sm lg:min-h-9 ${
                category === key
                  ? "border-[var(--link)] bg-[color-mix(in_oklab,var(--link)_10%,transparent)] font-medium text-[var(--fg)]"
                  : "border-[var(--hairline)] bg-[var(--panel)] text-[var(--fg-dim)]"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <select
          value={person}
          onChange={(e) => setPerson(e.target.value)}
          aria-label="Filter by person"
          className="min-h-11 border border-[var(--hairline)] bg-[var(--panel)] px-3 text-sm lg:min-h-9"
        >
          <option value="">Anyone</option>
          {(meta?.people ?? []).map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </div>

      {error ? (
        <p role="alert" className="text-sm text-[var(--signal-ink)]">
          {error}
        </p>
      ) : rows === null ? (
        <RowsSkeleton rows={6} />
      ) : rows.length === 0 ? (
        <p className="border border-[var(--hairline)] bg-[var(--panel)] px-5 py-8 text-center text-sm text-[var(--fg-dim)]">
          Nothing here yet. Passwords shown, money changes, team changes and sign-ins will appear as they happen.
        </p>
      ) : (
        <>
          <ul className="border border-[var(--hairline)] bg-[var(--panel)]">
            {rows.map((r) => (
              <li
                key={r.id}
                className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-0.5 border-b border-[var(--hairline)] px-4 py-3 last:border-b-0 lg:grid-cols-[7rem_10rem_1fr_9rem] lg:items-center lg:gap-x-5"
              >
                <time dateTime={r.at} className="col-start-2 row-start-1 text-right font-mono text-xs text-[var(--fg-faint)] lg:col-start-1 lg:text-left">
                  {when(r.at)}
                </time>
                <p className="col-span-1 row-start-1 text-sm font-semibold lg:col-start-2">{r.actor}</p>
                <div className="col-span-2 min-w-0 lg:col-span-1 lg:col-start-3 lg:row-start-1">
                  <p className="text-sm font-medium">{r.summary}</p>
                  {r.subject && <p className="truncate text-[13px] text-[var(--fg-dim)]">{r.subject}</p>}
                </div>
                <div className="col-span-2 flex items-center gap-2 lg:col-span-1 lg:col-start-4 lg:row-start-1 lg:flex-col lg:items-start lg:gap-0.5">
                  <span
                    className={`border px-2 text-xs ${
                      r.sensitive
                        ? "border-[color-mix(in_oklab,var(--color-signal)_40%,transparent)] text-[var(--signal-ink)]"
                        : "border-[var(--hairline)] text-[var(--fg-dim)]"
                    }`}
                  >
                    {r.sensitive ? "Sensitive" : "Routine"}
                  </span>
                  <span className="font-mono text-xs text-[var(--fg-faint)]">{[r.ip, r.device].filter(Boolean).join(" · ")}</span>
                </div>
              </li>
            ))}
          </ul>
          <p className="text-center text-xs text-[var(--fg-faint)]">
            Showing {rows.length} of {meta?.total ?? rows.length}.
            {meta?.next && (
              <>
                {" "}
                <button type="button" onClick={more} disabled={loadingMore} className="min-h-11 px-2 font-medium text-[var(--link)] hover:underline disabled:opacity-60">
                  {loadingMore ? "Loading…" : "Load more"}
                </button>
              </>
            )}
          </p>
        </>
      )}
    </div>
  );
}
