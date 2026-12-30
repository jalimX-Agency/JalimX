"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { ClientMark } from "@/components/admin/client-mark";
import { ROW, RowChevron } from "@/components/admin/client-parts";
import { DIALOG, DialogFoot, DialogHead, Modal } from "@/components/admin/modal";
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
      <div className={DIALOG}>
      <DialogHead icon="file" title="New invoice" note="Which client is it for?" />
      <div className="flex-none border-b border-[var(--hairline)] px-4 py-3 sm:px-6">
        <input
          autoFocus
          className="admin-input min-h-11"
          placeholder="Search clients"
          aria-label="Search clients"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        {!clients ? (
          <p className="px-4 py-6 text-sm sm:px-6 text-[var(--fg-faint)]">Loading…</p>
        ) : shown.length === 0 ? (
          <p className="px-4 py-6 text-sm sm:px-6 text-[var(--fg-dim)]">No client matches. Use Quick invoice for someone new.</p>
        ) : (
          <ul>
            {shown.map((c) => (
              <li key={c.id} className="border-b border-[var(--hairline)] last:border-b-0">
                <Link
                  href={`/admin/clients/${c.id}?new=invoice`}
                  className={`flex items-center justify-between gap-3 text-sm ${ROW}`}
                >
                  <span className="flex min-w-0 items-center gap-2.5">
                    <ClientMark id={c.id} name={c.name} />
                    <span className="truncate font-medium">{c.name}</span>
                  </span>
                  <RowChevron />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
      <DialogFoot>
        <button type="button" onClick={onClose} className="btn-secondary">
          Cancel
        </button>
      </DialogFoot>
      </div>
    </Modal>
  );
}
