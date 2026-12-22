"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { ClientMark } from "@/components/admin/client-mark";
import { mayLeave } from "@/components/admin/fields";
import { Modal } from "@/components/admin/modal";
import { admin, can, type User } from "@/lib/admin/client";

/**
 * One box that finds anything: a client, an invoice, an enquiry, or a page
 * of the dashboard. Ctrl K (or ⌘ K) from anywhere. It asks only for what
 * the person's role may see; the API checks again.
 */

type Hit = { key: string; kind: string; title: string; note: string; href: string; client?: { id: number; name: string } };

export function SearchDialog({
  open,
  onClose,
  user,
  pages,
}: {
  open: boolean;
  onClose: () => void;
  user: User | null;
  pages: { href: string; label: string }[];
}) {
  return (
    <Modal open={open} onClose={onClose} label="Search" wide>
      <SearchBox user={user} pages={pages} onClose={onClose} />
    </Modal>
  );
}

function SearchBox({
  user,
  pages,
  onClose,
}: {
  user: User | null;
  pages: { href: string; label: string }[];
  onClose: () => void;
}) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [found, setFound] = useState<{ q: string; hits: Hit[]; failed: boolean } | null>(null);
  const [at, setAt] = useState(0);
  const term = q.trim();

  useEffect(() => {
    if (term.length < 2) return;
    let live = true;
    const t = setTimeout(async () => {
      const asks: Promise<Hit[]>[] = [];
      if (can(user, "clients.view"))
        asks.push(
          admin.clients(term).then((list) =>
            list.slice(0, 6).map((c) => ({
              key: `c${c.id}`,
              kind: "Client",
              title: c.name,
              note: [c.contact_name, c.city].filter(Boolean).join(" · "),
              href: `/admin/clients/${c.id}`,
              client: { id: c.id, name: c.name },
            })),
          ),
        );
      if (can(user, "money.view"))
        asks.push(
          admin.invoices({ status: "all", q: term, clientId: "", from: "", to: "" }).then((r) =>
            r.data.slice(0, 6).map((d) => ({
              key: `d${d.id}`,
              kind: d.type === "quote" ? "Quote" : d.type === "credit_note" ? "Credit note" : "Invoice",
              title: d.number ?? "Draft",
              note: [d.client ?? d.bill_to, d.subject].filter(Boolean).join(" · "),
              href: d.client_id
                ? `/admin/clients/${d.client_id}?doc=${d.id}`
                : `/admin/invoices?q=${encodeURIComponent(d.number ?? term)}`,
              client: d.client_id ? { id: d.client_id, name: d.client ?? "" } : undefined,
            })),
          ),
        );
      if (can(user, "leads.view"))
        asks.push(
          admin.leads({ q: term }).then((r) =>
            r.data.slice(0, 6).map((l) => ({
              key: `l${l.id}`,
              kind: "Lead",
              title: l.name,
              note: l.company || l.email,
              href: `/admin/leads/${l.id}`,
            })),
          ),
        );
      const done = await Promise.allSettled(asks);
      if (!live) return;
      setFound({
        q: term,
        hits: done.flatMap((d) => (d.status === "fulfilled" ? d.value : [])),
        failed: done.some((d) => d.status === "rejected"),
      });
      setAt(0);
    }, 250);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [term, user]);

  const pageHits: Hit[] = pages
    .filter((p) => !term || p.label.toLowerCase().includes(term.toLowerCase()))
    .map((p) => ({ key: p.href, kind: "Page", title: p.label, note: "", href: p.href }));
  const ready = found?.q === term;
  const hits = term.length < 2 ? pageHits : [...(ready ? found.hits : []), ...pageHits];
  const active = Math.min(at, Math.max(0, hits.length - 1));

  const go = async (hit: Hit | undefined) => {
    if (!hit) return;
    onClose();
    if (!(await mayLeave())) return;
    // Already on that page: only a fresh load reads what the link asks for.
    if (hit.href.includes("?") && hit.href.split("?")[0] === window.location.pathname) window.location.assign(hit.href);
    else router.push(hit.href);
  };

  return (
    <div>
      <input
        autoFocus
        type="search"
        data-ai="off"
        role="combobox"
        aria-expanded="true"
        aria-controls="search-hits"
        aria-activedescendant={hits[active] ? `hit-${active}` : undefined}
        aria-label="Search clients, invoices, leads and pages"
        placeholder="Client, invoice number, lead, page…"
        value={q}
        onChange={(e) => {
          setQ(e.target.value);
          setAt(0);
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            if (hits.length) setAt((active + (e.key === "ArrowDown" ? 1 : hits.length - 1)) % hits.length);
          } else if (e.key === "Enter" && !e.nativeEvent.isComposing) {
            e.preventDefault();
            go(hits[active]);
          }
        }}
        className="h-14 w-full border-b border-[var(--hairline)] bg-transparent px-5 text-base outline-none placeholder:text-[var(--fg-faint)]"
      />
      <ul id="search-hits" role="listbox" aria-label="Results" className="max-h-[min(26rem,60dvh)] overflow-y-auto py-2">
        {hits.map((h, i) => (
          <li
            key={h.key}
            id={`hit-${i}`}
            role="option"
            aria-selected={i === active}
            ref={(el) => {
              if (el && i === active) el.scrollIntoView({ block: "nearest" });
            }}
            onPointerMove={() => i !== active && setAt(i)}
            onClick={() => go(h)}
            className={`flex min-h-11 cursor-pointer items-center gap-4 px-5 py-2 ${
              i === active ? "bg-[var(--color-jx-wash)]" : ""
            }`}
          >
            {h.client && <ClientMark id={h.client.id} name={h.client.name} />}
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium">{h.title}</span>
              {h.note && <span className="block truncate text-xs text-[var(--fg-dim)]">{h.note}</span>}
            </span>
            <span className="shrink-0 text-xs text-[var(--fg-dim)]">{h.kind}</span>
          </li>
        ))}
      </ul>
      <p role="status" className="min-h-10 border-t border-[var(--hairline)] px-5 py-2.5 text-xs text-[var(--fg-dim)]">
        {term.length < 2
          ? "Type two letters or more."
          : !ready
            ? "Searching…"
            : found.failed
              ? "Part of the search did not answer. Try again in a moment."
              : hits.length === 0
                ? `Nothing matches “${term}”.`
                : "Enter opens it. Esc closes."}
      </p>
    </div>
  );
}
