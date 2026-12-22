"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { ClientMark } from "@/components/admin/client-mark";
import { Modal } from "@/components/admin/modal";
import { admin, isSignedOut, type Client } from "@/lib/admin/client";

/** "+ Invoice" needs a client: pick one, and the client's page opens on a new invoice. */
export function ClientPickerModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [clients, setClients] = useState<Client[] | null>(null);
  const [q, setQ] = useState("");

  useEffect(() => {
    if (!open) return;
    let live = true;
    admin.clients().then(
      (c) => live && setClients(c),
      (e) => {
        if (live && !isSignedOut(e)) setClients([]);
      },
    );
    return () => {
      live = false;
    };
  }, [open]);

  const shown = (clients ?? []).filter((c) => c.name.toLowerCase().includes(q.trim().toLowerCase()));

  return (
    <Modal open={open} onClose={onClose} label="Pick a client">
      <div className="px-5 pt-5 pb-2 sm:px-6">
        <h2 className="font-display text-xl font-bold tracking-tight">Invoice for which client?</h2>
        <input
          autoFocus
          className="admin-input mt-3 min-h-11"
          placeholder="Search clients"
          aria-label="Search clients"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
      </div>
      <div className="max-h-[calc(100dvh-16rem)] overflow-y-auto px-5 pb-2 sm:px-6">
        {!clients ? (
          <p className="py-6 text-sm text-[var(--fg-faint)]">Loading…</p>
        ) : shown.length === 0 ? (
          <p className="py-6 text-sm text-[var(--fg-dim)]">No client matches. Use Quick invoice for someone new.</p>
        ) : (
          <ul>
            {shown.map((c) => (
              <li key={c.id} className="border-b border-[var(--hairline)] last:border-b-0">
                <Link
                  href={`/admin/clients/${c.id}?new=invoice`}
                  className="flex min-h-12 items-center justify-between gap-3 py-2 text-sm hover:bg-[var(--color-ink-wash)]"
                >
                  <span className="flex min-w-0 items-center gap-2.5">
                    <ClientMark id={c.id} name={c.name} />
                    <span className="truncate font-medium">{c.name}</span>
                  </span>
                  <span aria-hidden className="text-[var(--fg-faint)]">→</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
      <div className="flex justify-end border-t border-[var(--hairline)] px-5 py-3 sm:px-6">
        <button type="button" onClick={onClose} className="min-h-11 rounded-[6px] border border-[var(--hairline)] px-4 text-sm">
          Cancel
        </button>
      </div>
    </Modal>
  );
}
