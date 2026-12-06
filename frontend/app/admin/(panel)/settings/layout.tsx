"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

import { useAdminUser } from "@/app/admin/(panel)/layout";
import { SettingsIcon } from "@/components/admin/settings-icon";
import { allowedSettings } from "@/lib/admin/settings-sections";

/**
 * Everything that is set once and then left alone, behind one menu item.
 *
 * A sidebar of its own from lg up, with an icon per section so the list can
 * be scanned rather than read; on a phone, one menu that opens and closes instead of a row
 * that scrolls sideways and hides most of its items. Only the sections the
 * person's role allows are listed.
 */
export default function SettingsLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  const user = useAdminUser();
  const groups = allowedSettings(user?.permissions, !!user?.roles?.includes("owner"));
  const items = groups.flatMap((g) => g.items);
  const current = items.find((item) => pathname.startsWith(item.href));
  useEffect(() => setMenuOpen(false), [pathname]);

  return (
    <div className="relative mx-auto max-w-6xl max-lg:min-h-[32rem]">
      <div className="lg:grid lg:grid-cols-[15rem_minmax(0,1fr)] lg:gap-10">
        {/* Phone and tablet: a menu that opens and closes, the current section showing. */}
        <div className="mb-6 lg:hidden">
          <button
            type="button"
            aria-expanded={menuOpen}
            aria-haspopup="dialog"
            aria-controls="settings-menu"
            onClick={() => setMenuOpen((o) => !o)}
            className="flex min-h-12 w-full items-center justify-between gap-3 border border-[var(--hairline)] bg-[var(--panel)] px-3 text-left text-sm"
          >
            <span className="flex min-w-0 items-center gap-2.5">
              <span className="text-xs font-medium text-[var(--fg-faint)]">Settings</span>
              <span className="truncate font-semibold">{current?.label ?? "Choose"}</span>
            </span>
            <span aria-hidden className="text-lg text-[var(--fg-dim)]">☰</span>
          </button>
          <div className={`absolute inset-0 z-30 overflow-hidden lg:hidden ${menuOpen ? "" : "pointer-events-none"}`} aria-hidden={!menuOpen}>
            <button
              type="button"
              tabIndex={-1}
              aria-label="Close menu"
              onClick={() => setMenuOpen(false)}
              className={`absolute inset-0 bg-[color-mix(in_oklab,var(--fg)_40%,transparent)] transition-opacity duration-200 ${menuOpen ? "opacity-100" : "opacity-0"}`}
            />
            <nav
              id="settings-menu"
              aria-label="Settings sections"
              role="dialog"
              onKeyDown={(e) => e.key === "Escape" && setMenuOpen(false)}
              className={`absolute inset-y-0 left-0 flex w-[72%] max-w-xs flex-col overflow-y-auto border-r border-[var(--hairline)] bg-[var(--panel)] p-2 transition-transform duration-200 ${menuOpen ? "translate-x-0" : "-translate-x-full"}`}
            >
              <div className="flex min-h-12 items-center justify-between px-3">
                <p className="text-base font-semibold">Settings</p>
                <button type="button" onClick={() => setMenuOpen(false)} aria-label="Close menu" className="grid size-11 place-items-center text-xl text-[var(--fg-dim)]">
                  <span aria-hidden>×</span>
                </button>
              </div>
              {groups.map((group) => (
                <div key={group.group} className="mt-2">
                  <p className="px-3 pb-1 pt-1 text-xs font-medium text-[var(--fg-faint)]">{group.group}</p>
                  <ul>
                    {group.items.map((item) => {
                      const active = current?.href === item.href;
                      return (
                        <li key={item.href}>
                          <Link
                            href={item.href}
                            onClick={() => setMenuOpen(false)}
                            tabIndex={menuOpen ? 0 : -1}
                            aria-current={active ? "page" : undefined}
                            className={`flex min-h-12 items-center gap-3 px-3 text-sm ${active ? "bg-[color-mix(in_oklab,var(--link)_10%,transparent)] font-medium shadow-[inset_2px_0_0_var(--link)]" : "text-[var(--fg-dim)]"}`}
                          >
                            <SettingsIcon name={item.href.split("/").pop() ?? ""} className={active ? "text-[var(--link)]" : "text-[var(--fg-faint)]"} />
                            {item.label}
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))}
            </nav>
          </div>
          {current && <p className="mt-2 text-xs text-[var(--fg-faint)]">{current.hint}</p>}
        </div>

        {/* Desktop: a sidebar that stays in view while a long form scrolls. */}
        <nav aria-label="Settings sections" className="hidden lg:block">
          <div className="sticky top-6 border border-[var(--hairline)] bg-[var(--panel)] p-2">
            <p className="px-3 pb-2 pt-2 text-base font-semibold">Settings</p>
            {groups.map((group) => (
              <div key={group.group} className="mt-3 first-of-type:mt-1">
                <p className="px-3 pb-1 text-xs font-medium text-[var(--fg-faint)]">{group.group}</p>
                <ul className="flex flex-col gap-0.5">
                  {group.items.map((item) => {
                    const active = current?.href === item.href;
                    const icon = item.href.split("/").pop() ?? "";
                    return (
                      <li key={item.href}>
                        <Link
                          href={item.href}
                          aria-current={active ? "page" : undefined}
                          title={item.hint}
                          className={`flex items-center gap-2.5 px-3 py-2 text-sm transition-colors ${
                            active
                              ? "bg-[color-mix(in_oklab,var(--link)_10%,transparent)] font-medium text-[var(--fg)] shadow-[inset_2px_0_0_var(--link)]"
                              : "text-[var(--fg-dim)] hover:bg-[color-mix(in_oklab,var(--fg)_4%,transparent)] hover:text-[var(--fg)]"
                          }`}
                        >
                          <SettingsIcon name={icon} className={active ? "text-[var(--link)]" : "text-[var(--fg-faint)]"} />
                          {item.label}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </div>
        </nav>

        <div className="min-w-0 max-w-4xl">{children}</div>
      </div>
    </div>
  );
}
