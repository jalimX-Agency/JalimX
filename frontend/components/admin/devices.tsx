"use client";

import type { DeviceList } from "@/lib/admin/client";

/** "2 hours ago", "3 days ago": enough to tell a device you know from one you do not. */
export function ago(iso: string): string {
  const mins = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (mins < 2) return "active now";
  if (mins < 60) return `${mins} minutes ago`;
  const hours = Math.round(mins / 60);
  if (hours < 48) return `${hours} ${hours === 1 ? "hour" : "hours"} ago`;
  return `${Math.round(hours / 24)} days ago`;
}

/** The list of places someone is signed in. One row per device, a button to end one. */
export function DeviceRows({
  list,
  onEnd,
  busy,
}: {
  list: DeviceList;
  onEnd?: (id: string) => void;
  busy?: boolean;
}) {
  if (!list.supported) {
    return (
      <p className="py-3 text-sm text-[var(--fg-dim)]">
        The list of devices is not available on this server. Signing out everywhere still works.
      </p>
    );
  }
  if (list.sessions.length === 0) {
    return <p className="py-3 text-sm text-[var(--fg-dim)]">Not signed in anywhere right now.</p>;
  }
  return (
    <ul>
      {list.sessions.map((s) => (
        <li key={s.id} className="flex min-h-14 items-center justify-between gap-3 border-b border-[var(--hairline)] py-2 last:border-b-0">
          <div className="min-w-0">
            <p className="text-sm font-medium">
              {s.device}
              {s.current && (
                <span className="ml-2 border border-[color-mix(in_oklab,var(--link)_40%,transparent)] px-1.5 text-xs font-normal text-[var(--link)]">
                  This device
                </span>
              )}
            </p>
            <p className="truncate font-mono text-xs text-[var(--fg-faint)]">
              {[s.ip, ago(s.last_active)].filter(Boolean).join(" · ")}
            </p>
          </div>
          {onEnd && !s.current && (
            <button
              type="button"
              disabled={busy}
              onClick={() => onEnd(s.id)}
              className="min-h-11 shrink-0 border border-[var(--hairline)] bg-[var(--panel)] px-4 text-sm font-medium hover:border-[var(--fg-faint)] disabled:opacity-60"
            >
              Sign out
            </button>
          )}
        </li>
      ))}
    </ul>
  );
}
