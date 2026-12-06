"use client";

import { useState } from "react";

import { Modal } from "@/components/admin/modal";
import type { AccessArea, AccessLevel, TeamMember, TeamRole } from "@/lib/admin/client";

/**
 * What one person may do on each client they are assigned to.
 *
 * The role is the ceiling: an option above it is shown struck out and
 * cannot be picked. The setting here can only lower what the role allows.
 */

const AREAS: { key: AccessArea; label: string; hint: string; options: [AccessLevel, string][] }[] = [
  { key: "work", label: "Work", hint: "Projects and notes", options: [["none", "None"], ["see", "See"], ["manage", "Manage"]] },
  { key: "files", label: "Files", hint: "Files inside the work", options: [["none", "None"], ["see", "See"], ["manage", "Manage"]] },
  { key: "tasks", label: "Tasks", hint: "This client's tasks", options: [["none", "None"], ["see", "See"], ["manage", "Manage"]] },
  { key: "logins", label: "Logins", hint: "Passwords stay hidden unless allowed", options: [["none", "None"], ["see", "See list"], ["reveal", "Show passwords"], ["manage", "Manage"]] },
  { key: "money", label: "Money", hint: "Invoices, quotes, payments", options: [["none", "None"], ["see", "See"], ["manage", "Manage"]] },
  { key: "whatsapp", label: "WhatsApp", hint: "This client's conversations", options: [["none", "None"], ["see", "Read"], ["manage", "Reply"]] },
];

const RANK: Record<AccessLevel, number> = { none: 0, see: 1, reveal: 2, manage: 3 };

/** The highest level a role gives in an area. */
function ceiling(perms: string[], area: AccessArea): AccessLevel {
  const has = (p: string) => perms.includes(p);
  switch (area) {
    case "work":
    case "files":
      return has("clients.manage") ? "manage" : has("clients.view") ? "see" : "none";
    case "tasks":
      return has("tasks.manage") ? "manage" : has("tasks.view") ? "see" : "none";
    case "logins":
      return has("logins.manage") ? "manage" : has("logins.reveal") ? "reveal" : has("logins.view") ? "see" : "none";
    case "money":
      return has("money.manage") ? "manage" : has("money.view") ? "see" : "none";
    case "whatsapp":
      return has("inbox.reply") ? "manage" : has("inbox.view") ? "see" : "none";
  }
}

type Levels = Record<AccessArea, AccessLevel>;

const PRESETS: Record<string, Levels> = {
  Viewer: { work: "see", files: "see", tasks: "see", logins: "none", money: "none", whatsapp: "none" },
  Worker: { work: "manage", files: "manage", tasks: "manage", logins: "see", money: "none", whatsapp: "see" },
  Full: { work: "manage", files: "manage", tasks: "manage", logins: "manage", money: "manage", whatsapp: "manage" },
};

export function ClientAccessModal({
  member,
  roles,
  clients,
  open,
  onClose,
  onSave,
}: {
  member: TeamMember | null;
  roles: TeamRole[];
  clients: { id: number; name: string }[];
  open: boolean;
  onClose: () => void;
  onSave: (clientId: number, levels: Levels) => Promise<void>;
}) {
  const [clientId, setClientId] = useState<number | null>(null);
  const [draft, setDraft] = useState<Levels | null>(null);
  const [busy, setBusy] = useState(false);

  const perms = roles.find((r) => r.name === member?.role)?.permissions ?? [];
  const owner = member?.role === "owner";
  const cap = (a: AccessArea): AccessLevel => (owner ? "manage" : ceiling(perms, a));

  const clamp = (l: Levels): Levels =>
    Object.fromEntries(AREAS.map((a) => [a.key, RANK[l[a.key]] > RANK[cap(a.key)] ? cap(a.key) : l[a.key]])) as Levels;

  function begin(id: number) {
    const saved = member?.client_access?.[String(id)] ?? {};
    setDraft(clamp(Object.fromEntries(AREAS.map((a) => [a.key, saved[a.key] ?? cap(a.key)])) as Levels));
    setClientId(id);
  }

  function close() {
    setClientId(null);
    setDraft(null);
    onClose();
  }

  const mine = clients.filter((c) => member?.client_ids.includes(c.id));
  const current = clients.find((c) => c.id === clientId);
  const preset = draft ? Object.keys(PRESETS).find((k) => AREAS.every((a) => clamp(PRESETS[k])[a.key] === draft[a.key])) ?? "Custom" : "";

  return (
    <Modal open={open} onClose={close} label="Access per client" wide>
      {member && !current && (
        <div className="w-full p-5 sm:min-w-[26rem]">
          <h2 className="text-lg font-semibold">{member.name}</h2>
          <p className="mb-3 mt-1 text-sm text-[var(--fg-dim)]">Choose a client to set what they see and do there.</p>
          {mine.length === 0 && <p className="py-3 text-sm text-[var(--fg-faint)]">No clients assigned yet.</p>}
          <ul>
            {mine.map((c) => {
              const narrowed = !!member.client_access?.[String(c.id)];
              return (
                <li key={c.id}>
                  <button
                    type="button"
                    onClick={() => begin(c.id)}
                    className="flex min-h-11 w-full items-center justify-between gap-3 border-t border-[var(--hairline)] py-2 text-left text-sm"
                  >
                    <span className="font-medium">{c.name}</span>
                    <span className="font-mono text-xs text-[var(--fg-dim)]">{narrowed ? "Custom ›" : "As the role ›"}</span>
                  </button>
                </li>
              );
            })}
          </ul>
          <div className="mt-4 flex justify-end">
            <button type="button" onClick={close} className="min-h-11 border border-[var(--hairline)] bg-[var(--panel)] px-4 text-sm font-medium">
              Close
            </button>
          </div>
        </div>
      )}

      {member && current && draft && (
        <div className="w-full px-5 pt-5">
          <h2 className="text-lg font-semibold">
            {member.name} on {current.name}
          </h2>
          <p className="mb-3 mt-1 text-sm text-[var(--fg-dim)]">
            Role: {member.role ?? "none"}. The role is the ceiling: here you can only give less.
          </p>
          <div className="mb-2 grid grid-cols-4 gap-1.5" role="group" aria-label="Presets">
            {["Viewer", "Worker", "Full", "Custom"].map((k) => (
              <button
                key={k}
                type="button"
                disabled={k === "Custom"}
                aria-pressed={preset === k}
                onClick={() => k !== "Custom" && setDraft(clamp(PRESETS[k]))}
                className={`min-h-11 border text-sm font-semibold ${preset === k ? "border-[var(--link)] bg-[var(--wash,#edf4fa)] text-[var(--link)]" : "border-[var(--hairline)] text-[var(--fg-dim)]"}`}
              >
                {k}
              </button>
            ))}
          </div>
          {AREAS.map((a) => (
            <div key={a.key} className="border-t border-[var(--hairline)] py-2.5 sm:flex sm:items-center sm:justify-between sm:gap-3">
              <div className="mb-1.5 sm:mb-0 sm:w-40 sm:shrink-0">
                <p className="text-sm font-semibold">{a.label}</p>
                <p className="text-xs text-[var(--fg-dim)]">{a.hint}</p>
              </div>
              <div className="flex w-full border border-[var(--hairline)] sm:w-[22rem]" role="radiogroup" aria-label={a.label}>
                {a.options.map(([lvl, label]) => {
                  const over = RANK[lvl] > RANK[cap(a.key)];
                  const on = draft[a.key] === lvl;
                  return (
                    <button
                      key={lvl}
                      type="button"
                      role="radio"
                      aria-checked={on}
                      disabled={over}
                      onClick={() => setDraft({ ...draft, [a.key]: lvl })}
                      className={`min-h-11 flex-1 border-l border-[var(--hairline)] px-1.5 font-mono text-xs first:border-l-0 sm:px-3 ${
                        on ? "bg-[var(--fg)] text-[var(--ground)]" : over ? "bg-[color-mix(in_oklab,var(--fg)_4%,transparent)] text-[var(--fg-faint)] line-through" : "text-[var(--fg-dim)]"
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
          <p className="mt-3 bg-[var(--signal-wash,#fdf0e4)] px-3 py-2 text-xs text-[var(--signal-ink)]">
            Struck-out options are above the role. Work set to None hides the client from this person.
          </p>
          <div className="sticky bottom-0 -mx-5 mt-3 flex flex-wrap justify-end gap-2 border-t border-[var(--hairline)] bg-[var(--panel)] px-5 py-3">
            <button type="button" onClick={() => setClientId(null)} className="min-h-11 border border-[var(--hairline)] bg-[var(--panel)] px-4 text-sm font-medium">
              Back
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                try {
                  await onSave(current.id, draft);
                  setClientId(null);
                } finally {
                  setBusy(false);
                }
              }}
              className="cta justify-center disabled:opacity-60"
            >
              Save
            </button>
          </div>
        </div>
      )}
    </Modal>
  );
}
