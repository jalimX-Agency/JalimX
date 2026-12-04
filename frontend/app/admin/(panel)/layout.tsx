"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createContext, useContext, useEffect, useRef, useState } from "react";

import { JxMark } from "@/components/brand/logo";
import { ConfirmProvider } from "@/components/admin/confirm";
import { ToastProvider } from "@/components/admin/toast";
import { InboxNotice, InboxPulseProvider, useInboxPulseSource } from "@/components/admin/inbox-pulse";
import { Block } from "@/components/admin/skeleton";
import { AiAssist } from "@/components/admin/ai-assist";
import { admin, ApiError, can, prefetch, type User } from "@/lib/admin/client";
import { allowedSettings } from "@/lib/admin/settings-sections";

/**
 * The signed-in shell: session check, sidebar, sign out.
 *
 * The check here is for the person, not for security. It keeps someone who is
 * signed out from staring at an empty dashboard; what actually protects the
 * data is Laravel refusing every /admin request without a session. Nothing is
 * rendered from this shell that the API has not already agreed to hand over.
 */

const UserContext = createContext<User | null>(null);
export const useAdminUser = () => useContext(UserContext);

/*
 * Grouped, because the items answer different questions.
 *
 * "Agency" is the work: who is asking, who is a client, what is owed. It is
 * what gets opened every day.
 *
 * Everything else — the site's words, the services, the case studies, the
 * work types, the invoice header — sits behind one Settings item with its
 * own sub-navigation. None of it is touched in a working day, and listing
 * it here made the daily work share a list with things that change twice a
 * year.
 */
// Each item names the permission it needs; the menu shows only what the
// person's role allows. The API checks again on every request.
const NAV: { group: string; items: { href: string; label: string; permission?: string }[] }[] = [
  {
    group: "Agency",
    items: [
      { href: "/admin", label: "Today" },
      { href: "/admin/tasks", label: "Tasks", permission: "tasks.view" },
      { href: "/admin/inbox", label: "Inbox", permission: "inbox.view" },
      { href: "/admin/leads", label: "Leads", permission: "leads.view" },
      { href: "/admin/clients", label: "Clients", permission: "clients.view" },
      { href: "/admin/invoices", label: "Money", permission: "money.view" },
    ],
  },
  {
    group: "Set up once",
    items: [{ href: "/admin/settings", label: "Settings" }],
  },
];

export default function PanelLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [user, setUser] = useState<User | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [unread, setUnread] = useState(0);
  // On a phone the menu scrolls sideways; a fade on the right edge says there is more, and goes at the end.
  const navRef = useRef<HTMLElement>(null);
  const [moreRight, setMoreRight] = useState(false);
  const measureMore = (el: HTMLElement) => setMoreRight(el.scrollWidth - el.clientWidth - el.scrollLeft > 4);
  useEffect(() => {
    const el = navRef.current;
    if (!el) return;
    measureMore(el);
    const ro = new ResizeObserver(() => measureMore(el));
    ro.observe(el);
    return () => ro.disconnect();
  }, [user]);


  useEffect(() => {
    admin.me().then(setUser, (e) => {
      if (e instanceof ApiError && e.status === 401) router.replace("/admin/login");
      else setFailed("The API is not responding. Is Laravel running?");
    });
  }, [router]);

  // Counted once, then again whenever the person is somewhere in Leads, so
  // opening one clears its share of the badge. Every call is a round trip to
  // a database in Europe, so the other pages do not pay for it.
  const leadsPath = pathname.startsWith("/admin/leads") ? pathname : "";
  useEffect(() => {
    if (!user || !can(user, "leads.view")) return;
    admin.leads().then((r) => setUnread(r.meta.unread), () => {});
  }, [user, leadsPath]);

  // WhatsApp is where people write without warning: every page keeps
  // asking, cheaply. See components/admin/inbox-pulse.
  const pulse = useInboxPulseSource(!!user && can(user, "inbox.view"));
  const inboxUnread = pulse.unread;

  async function signOut() {
    await admin.logout().catch(() => {});
    router.replace("/admin/login");
  }

  if (failed) {
    return (
      <p role="alert" className="p-10 text-sm text-[var(--color-signal)]">
        {failed}
      </p>
    );
  }

  return (
    <UserContext.Provider value={user}>
      <div className="flex min-h-screen flex-col md:flex-row">
        {/* A top bar on a phone — leads get read there — and a sidebar from md up. */}
        <aside className="sticky top-0 z-20 flex shrink-0 items-center border-b border-[var(--hairline)] bg-[var(--panel)] md:h-screen md:w-60 md:flex-col md:items-stretch md:border-b-0 md:border-r">
          <div className="flex items-center gap-2.5 px-4 py-3 md:border-b md:border-[var(--hairline)] md:px-5 md:py-5">
            <JxMark className="h-5 w-auto" />
            <span className="hidden font-display text-sm font-semibold uppercase tracking-[0.075em] sm:inline">
              JalimX
            </span>
          </div>

          {/* Group headings only exist from md up: the phone bar is one
              scrolling row, where a label per group costs more room than the
              grouping is worth. */}
          <nav
            ref={navRef}
            onScroll={(e) => measureMore(e.currentTarget)}
            className={`flex min-w-0 gap-px overflow-x-auto py-2 md:flex-col md:gap-0 md:overflow-visible md:p-3 ${
              moreRight ? "max-md:[mask-image:linear-gradient(to_right,#000_calc(100%-36px),transparent)]" : ""
            }`}
          >
            {NAV.map((section) => {
              // Settings opens the first settings page this person may use.
              const firstSettings = allowedSettings(user?.permissions)[0]?.items[0]?.href;
              const items = section.items
                .filter((item) => !item.permission || can(user, item.permission))
                .filter((item) => item.href !== "/admin/settings" || !!firstSettings)
                .map((item) =>
                  item.href === "/admin/settings" && firstSettings ? { ...item, href: firstSettings } : item,
                );
              if (!user || items.length === 0) return null;
              return (
              <div key={section.group} className="flex gap-px md:flex-col md:gap-0 md:[&+div]:mt-5">
                <p className="hidden px-3 pb-1.5 font-mono text-[0.58rem] uppercase tracking-[0.14em] text-[var(--fg-faint)] md:block">
                  {section.group}
                </p>
                {items.map((item) => {
                  /*
                   * "/admin" is every page's prefix, so the first screen is
                   * matched exactly and everything else by prefix.
                   */
                  const active =
                    item.href === "/admin"
                      ? pathname === "/admin"
                      : item.href.startsWith("/admin/settings")
                        ? pathname.startsWith("/admin/settings")
                        : item.href === "/admin/invoices"
                          ? pathname.startsWith("/admin/invoices") || pathname.startsWith("/admin/reports")
                          : pathname.startsWith(item.href);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      // The page's data is asked for as the pointer arrives or a
                      // finger lands, so it is often there by the time of the click.
                      onPointerEnter={() => prefetch(item.href)}
                      onTouchStart={() => prefetch(item.href)}
                      onFocus={() => prefetch(item.href)}
                      className={`shrink-0 px-3 py-2 text-sm transition-colors ${
                        active
                          ? "bg-[color-mix(in_oklab,var(--link)_9%,transparent)] text-[var(--fg)]"
                          : "text-[var(--fg-dim)] hover:text-[var(--fg)]"
                      }`}
                    >
                      <span className="flex items-center justify-between gap-3">
                        {item.label}
                        {item.href === "/admin/leads" && unread > 0 && (
                          <span className="min-w-5 bg-[var(--color-signal)] px-1.5 text-center font-mono text-[0.6rem] leading-[1.15rem] tabular-nums text-white">
                            {unread}
                          </span>
                        )}
                        {item.href === "/admin/inbox" && inboxUnread > 0 && (
                          <span className="min-w-5 bg-[var(--color-signal)] px-1.5 text-center font-mono text-[0.6rem] leading-[1.15rem] tabular-nums text-white">
                            {inboxUnread}
                          </span>
                        )}
                      </span>
                    </Link>
                  );
                })}
              </div>
              );
            })}
            {/* On mobile the sidebar collapses into one scrollable row; Sign
                out belongs at its end, not squeezed into the bar. */}
            <button
              type="button"
              onClick={signOut}
              className="ml-auto shrink-0 self-center whitespace-nowrap px-3 py-2 text-xs text-[var(--fg-faint)] hover:text-[var(--fg)] md:hidden"
            >
              Sign out
            </button>
          </nav>

          <div className="hidden md:mt-auto md:block md:border-t md:border-[var(--hairline)] md:px-5 md:py-4">
            {user ? (
              <p className="hidden truncate font-mono text-[0.66rem] text-[var(--fg-faint)] md:block">
                {user.email}
              </p>
            ) : (
              <Block className="mb-1 hidden h-2.5 w-28 md:block" />
            )}
            <div className="flex items-center justify-between gap-4 md:mt-3">
              <a
                href="/"
                target="_blank"
                rel="noreferrer"
                className="hidden text-xs text-[var(--link)] underline-offset-4 hover:underline md:inline"
              >
                View site ↗
              </a>
              <button
                type="button"
                onClick={signOut}
                className="whitespace-nowrap text-xs text-[var(--fg-dim)] hover:text-[var(--fg)]"
              >
                Sign out
              </button>
            </div>
          </div>
        </aside>

        <main className="min-w-0 flex-1 px-4 py-8 md:px-8 md:py-10 lg:px-12">
          <ToastProvider>
            <ConfirmProvider>
              <InboxPulseProvider value={pulse}>{children}</InboxPulseProvider>
              {/* Writing help on every text field, for accounts allowed to use it. */}
              {can(user, "ai.use") && <AiAssist />}
            </ConfirmProvider>
          </ToastProvider>
          <InboxNotice pulse={pulse} onInbox={pathname.startsWith("/admin/inbox")} />
        </main>
      </div>
    </UserContext.Provider>
  );
}
