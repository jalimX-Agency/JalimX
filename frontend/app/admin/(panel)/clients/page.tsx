"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useState } from "react";

import { NewClientModal } from "@/components/admin/new-client";
import { RowsSkeleton } from "@/components/admin/skeleton";
import { Tag } from "@/components/admin/surface";
import { admin, isSignedOut, peek, type Client } from "@/lib/admin/client";

export default function ClientsPage() {
  // useSearchParams needs a boundary for the static build of /admin.
  return (
    <Suspense>
      <Clients />
    </Suspense>
  );
}

function Clients() {
  const router = useRouter();
  const q = useSearchParams().get("q") ?? "";

  const [clients, setClients] = useState<Client[] | null>(() => peek<Client[]>(`clients:${q ?? ""}`));
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState(q);
  const [missingIce, setMissingIce] = useState(false);
  const [newOpen, setNewOpen] = useState(false);

  useEffect(() => {
    let live = true;
    admin.clients(q).then(
      (list) => live && setClients(list),
      (e) => live && !isSignedOut(e) && setError(e.message),
    );
    return () => {
      live = false;
    };
  }, [q]);

  // Search as you type, but not a request per keystroke.
  useEffect(() => {
    if (search === q) return;
    const t = setTimeout(() => {
      const term = search.trim();
      router.push(`/admin/clients${term ? `?q=${encodeURIComponent(term)}` : ""}`);
    }, 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- router is stable enough here
  }, [search]);

  const withoutIce = useMemo(() => (clients ?? []).filter((c) => !c.ice), [clients]);
  const shown = useMemo(
    () => (missingIce ? withoutIce : (clients ?? [])),
    [clients, missingIce, withoutIce],
  );

  return (
    <div className="max-w-5xl">
      <p className="font-mono text-[0.6875rem] uppercase tracking-[0.16em] text-[var(--fg-faint)]">
        Agency
      </p>
      <div className="mt-3 flex flex-wrap items-end justify-between gap-4">
        <h1 className="font-display text-3xl font-semibold uppercase tracking-tight">Clients</h1>
        <button
          type="button"
          onClick={() => setNewOpen(true)}
          className="rounded-[4px] bg-[var(--fg)] px-4 py-2.5 font-mono text-[0.6875rem] uppercase tracking-[0.12em] text-[var(--ground)] max-sm:w-full"
        >
          + New client
        </button>
      </div>
      {clients && clients.length > 0 && (
        <p className="mt-2 max-w-[60ch] text-sm text-[var(--fg-dim)]">
          <strong className="font-medium text-[var(--fg)]">
            {clients.length} {clients.length === 1 ? "client" : "clients"}.
          </strong>{" "}
          {withoutIce.length > 0 && (
            <span className="text-[var(--signal-ink)]">
              {withoutIce.length} {withoutIce.length === 1 ? "is" : "are"} missing an ICE
            </span>
          )}
          {withoutIce.length > 0 && " - you can't invoice them until it's in."}
        </p>
      )}

      <div className="mt-6 flex flex-wrap items-center gap-2">
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search name, contact, email, city"
          aria-label="Search clients"
          className="admin-input min-w-0 flex-1 basis-60 sm:max-w-80"
        />
        {clients && clients.length > 0 && (
          <>
            <button
              type="button"
              onClick={() => setMissingIce(false)}
              className={`rounded-full border px-3 py-1.5 font-mono text-[0.6875rem] uppercase tracking-[0.1em] ${
                missingIce
                  ? "border-[var(--hairline)] text-[var(--fg-dim)]"
                  : "border-[var(--fg)] bg-[var(--fg)] text-[var(--ground)]"
              }`}
            >
              All · {clients.length}
            </button>
            {withoutIce.length > 0 && (
              <button
                type="button"
                onClick={() => setMissingIce(true)}
                className={`rounded-full border px-3 py-1.5 font-mono text-[0.6875rem] uppercase tracking-[0.1em] ${
                  missingIce
                    ? "border-[var(--color-signal)] bg-[var(--color-signal-wash)] text-[var(--signal-ink)]"
                    : "border-[color-mix(in_oklab,var(--color-signal)_40%,transparent)] text-[var(--signal-ink)]"
                }`}
              >
                Missing ICE · {withoutIce.length}
              </button>
            )}
          </>
        )}
      </div>

      {error && (
        <p role="alert" className="mt-8 text-sm text-[var(--signal-ink)]">
          {error}
        </p>
      )}

      {!clients && !error && <RowsSkeleton rows={4} />}

      {clients && shown.length === 0 && (
        <div className="mt-12 text-center">
          <p className="text-sm text-[var(--fg-faint)]">
            {q
              ? `Nothing matches “${q}”.`
              : missingIce
                ? "Every client has an ICE - nothing to fix."
                : "No clients yet. What goes on an invoice lives here, so it is typed once and not again on every document."}
          </p>
          {!q && !missingIce && (
            <button
              type="button"
              onClick={() => setNewOpen(true)}
              className="mt-4 rounded-[4px] bg-[var(--fg)] px-4 py-2.5 font-mono text-[0.6875rem] uppercase tracking-[0.12em] text-[var(--ground)]"
            >
              + Add the first one
            </button>
          )}
        </div>
      )}

      {clients && shown.length > 0 && (
        <ul className="mt-4 overflow-hidden rounded-[6px] border border-[var(--hairline)] bg-[var(--panel)]">
          {shown.map((c) => (
            <li key={c.id} className="border-b border-[var(--hairline)] last:border-b-0">
              <Link
                href={`/admin/clients/${c.id}`}
                className="group flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-3.5 transition-colors hover:bg-[color-mix(in_oklab,var(--link)_4%,var(--panel))]"
              >
                <div className="min-w-0 flex-1 basis-40">
                  <p className="font-medium">{c.name}</p>
                  <p className="text-xs text-[var(--fg-faint)]">
                    {[c.contact_name, c.city].filter(Boolean).join(" · ") || c.email || "—"}
                  </p>
                </div>

                <span className="flex items-center gap-1.5">
                  {/* How much work is on their page, so the list says who is
                      active without opening anyone. */}
                  {c.engagements_count ? (
                    <Tag
                      text={`${c.engagements_count} ${c.engagements_count === 1 ? "project" : "projects"}`}
                      tone="dim"
                    />
                  ) : null}

                  {/* The ICE is the tell for "ready to invoice": without it a
                      Moroccan invoice is not compliant. Presence, not the
                      number, is what the list needs to say. */}
                  {c.ice ? (
                    <Tag text="ICE ✓" tone="dim" />
                  ) : (
                    <Tag text="No ICE" tone="signal" />
                  )}
                </span>

                <span
                  aria-hidden="true"
                  className="text-[var(--fg-faint)] transition-transform group-hover:translate-x-0.5 max-sm:hidden"
                >
                  →
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}

      <NewClientModal
        open={newOpen}
        onClose={() => setNewOpen(false)}
        onCreated={(next) => setClients((list) => (list ? [...list, next] : list))}
      />
    </div>
  );
}
