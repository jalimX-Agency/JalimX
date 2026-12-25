"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useState } from "react";

import { ClientMark } from "@/components/admin/client-mark";
import { NewClientModal } from "@/components/admin/new-client";
import { RowsSkeleton } from "@/components/admin/skeleton";
import { Tag } from "@/components/admin/surface";
import { admin, isSignedOut, peek, type Client } from "@/lib/admin/client";

const money = (v: string) =>
  Number(v).toLocaleString("en-GB", { minimumFractionDigits: Number(v) % 1 ? 2 : 0 });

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
  const [only, setOnly] = useState<"all" | "owing" | "no-ice">("all");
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
  // Late money first, then the biggest debt.
  const owing = useMemo(() => {
    const sum = (c: Client, k: "due" | "late") => (c.owed ?? []).reduce((n, o) => n + Number(o[k]), 0);
    return (clients ?? [])
      .filter((c) => (c.owed ?? []).length > 0)
      .sort((a, b) => sum(b, "late") - sum(a, "late") || sum(b, "due") - sum(a, "due"));
  }, [clients]);
  const shown = useMemo(
    () => (only === "no-ice" ? withoutIce : only === "owing" ? owing : (clients ?? [])),
    [clients, only, withoutIce, owing],
  );

  const chip = (key: typeof only, label: string) => (
    <button
      type="button"
      aria-pressed={only === key}
      onClick={() => setOnly(key)}
      className={`min-h-11 rounded-[6px] border px-3.5 text-sm font-medium sm:min-h-10 ${
        only === key
          ? "border-[var(--link)] bg-[var(--color-jx-wash)] text-[var(--link)]"
          : "border-[var(--hairline)] bg-[var(--panel)] text-[var(--fg-dim)] hover:text-[var(--fg)]"
      }`}
    >
      {label}
    </button>
  );

  return (
    <div className="w-full">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="page-title">Clients</h1>
        <button
          type="button"
          onClick={() => setNewOpen(true)}
          className="btn-primary max-sm:w-full"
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
          {withoutIce.length > 0 && " - their invoices go out without it, and a Moroccan company will ask for it."}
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
            {chip("all", `All · ${clients.length}`)}
            {owing.length > 0 && chip("owing", `Owes money · ${owing.length}`)}
            {withoutIce.length > 0 && chip("no-ice", `Missing ICE · ${withoutIce.length}`)}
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
              : only === "no-ice"
                ? "Every client has an ICE - nothing to fix."
                : only === "owing"
                  ? "Nobody owes you anything."
                  : "No clients yet. What goes on an invoice lives here, so it is typed once and not again on every document."}
          </p>
          {!q && only === "all" && (
            <button
              type="button"
              onClick={() => setNewOpen(true)}
              className="btn-primary mt-4"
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
                <ClientMark id={c.id} name={c.name} size="md" />
                <div className="min-w-0 flex-1 basis-40">
                  <p className="font-medium">{c.name}</p>
                  <p className="text-xs text-[var(--fg-faint)]">
                    {[c.contact_name, c.city].filter(Boolean).join(" · ") || c.email || "—"}
                  </p>
                </div>

                {(c.owed ?? []).length > 0 && (
                  <span className="text-right text-sm tabular-nums max-sm:order-last max-sm:w-full max-sm:pl-[3.25rem] max-sm:text-left">
                    {c.owed!.map((o) => (
                      <span key={o.currency} className="block">
                        <span className={Number(o.late) > 0 ? "font-semibold text-[var(--signal-ink)]" : "font-medium"}>
                          owes {money(o.due)} {o.currency}
                        </span>
                        {Number(o.late) > 0 && (
                          <span className="ml-1.5 text-xs text-[var(--signal-ink)]">
                            {Number(o.late) < Number(o.due) ? `${money(o.late)} late` : "late"}
                          </span>
                        )}
                      </span>
                    ))}
                  </span>
                )}

                <span className="flex items-center gap-1.5 max-sm:w-full max-sm:pl-[3.25rem]">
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
