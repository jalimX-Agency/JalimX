"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

/**
 * Money is one place in the menu with two pages under it: the paper
 * (Invoices) and the reading of it (Reports). The menu stays the same
 * length; these tabs move between the two.
 */
const TABS = [
  { href: "/admin/invoices", label: "Invoices" },
  { href: "/admin/reports", label: "Reports" },
];

export function MoneyTabs() {
  const pathname = usePathname();
  return (
    <nav aria-label="Money" className="-mt-2 mb-5 flex gap-1 border-b border-[var(--hairline)]">
      {TABS.map((t) => {
        const on = pathname.startsWith(t.href);
        return (
          <Link
            key={t.href}
            href={t.href}
            aria-current={on ? "page" : undefined}
            className={`flex min-h-11 items-center px-3.5 text-sm font-medium ${
              on
                ? "text-[var(--link)] shadow-[inset_0_-2px_var(--link)]"
                : "text-[var(--fg-dim)] hover:text-[var(--fg)]"
            }`}
          >
            {t.label}
          </Link>
        );
      })}
    </nav>
  );
}
