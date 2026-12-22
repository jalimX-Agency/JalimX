"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

import { useAdminUser, useLeadsUnread } from "@/app/admin/(panel)/layout";
import { admin, can } from "@/lib/admin/client";
import { allowedSettings } from "@/lib/admin/settings-sections";

/**
 * Everything the phone's tab bar has no room for. On a wide screen the
 * sidebar lists all of this, so this page is for a phone.
 */
export default function MorePage() {
  const user = useAdminUser();
  const leads = useLeadsUnread();
  const router = useRouter();
  const [earn, setEarn] = useState(false);
  useEffect(() => {
    admin.myEarnings().then((r) => setEarn(r.rows.length > 0), () => {});
  }, []);
  const settings = allowedSettings(user?.permissions)[0]?.items[0]?.href;

  const rows: { href: string; label: string; note?: string; badge?: number; show: boolean }[] = [
    { href: "/admin/leads", label: "Leads", badge: leads, show: can(user, "leads.view") },
    { href: "/admin/invoices", label: "Money", note: "Invoices, reports", show: can(user, "money.view") },
    { href: settings ?? "/admin/settings", label: "Settings", note: "Site, invoicing, templates", show: !!settings },
    { href: "/admin/earnings", label: "My earnings", note: "Your share of each work", show: earn },
    { href: "/admin/security", label: "Security", note: "Your password", show: true },
    { href: "/admin/tasks", label: "Tasks (old view)", note: "The list and board, until the Calendar has proved itself", show: can(user, "tasks.view") },
  ];

  return (
    <div className="w-full max-w-xl">
      <p className="eyebrow text-[var(--fg-faint)]">Everything else</p>
      <h1 className="page-title mt-1.5">More</h1>
      <ul className="mt-5 rounded-[4px] border border-[var(--hairline)] bg-[var(--panel)]">
        {rows
          .filter((r) => r.show)
          .map((r) => (
            <li key={r.href} className="border-t border-[var(--hairline)] first:border-t-0">
              <Link href={r.href} className="flex min-h-14 items-center justify-between gap-3 px-4 py-2">
                <span>
                  <span className="block text-[0.95rem]">{r.label}</span>
                  {r.note && <span className="block text-xs text-[var(--fg-faint)]">{r.note}</span>}
                </span>
                {r.badge ? (
                  <span className="bg-[var(--color-signal)] px-2 font-mono text-[0.75rem] leading-5 font-semibold text-[var(--color-ink)]">{r.badge} new</span>
                ) : (
                  <span className="text-[var(--fg-faint)]">›</span>
                )}
              </Link>
            </li>
          ))}
        <li className="border-t border-[var(--hairline)]">
          <a href="/" target="_blank" rel="noreferrer" className="flex min-h-14 items-center justify-between px-4 text-[0.95rem]">
            View site <span className="text-[var(--fg-faint)]">↗</span>
          </a>
        </li>
        <li className="border-t border-[var(--hairline)]">
          <button
            type="button"
            onClick={async () => {
              await admin.logout().catch(() => {});
              router.replace("/admin/login");
            }}
            className="flex min-h-14 w-full items-center px-4 text-left text-[0.95rem]"
          >
            Sign out
          </button>
        </li>
      </ul>
      {user && <p className="mt-4 truncate font-mono text-[0.75rem] text-[var(--fg-faint)]">{user.email}</p>}
    </div>
  );
}
