"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createContext, useContext, useEffect, useRef, useState } from "react";

import { ClientLogosProvider } from "@/components/admin/client-mark";
import { JxMark } from "@/components/brand/logo";
import { ConfirmProvider } from "@/components/admin/confirm";
import { ToastProvider } from "@/components/admin/toast";
import { InboxNotice, InboxPulseProvider, useInboxPulseSource } from "@/components/admin/inbox-pulse";
import { PageNameProvider, PageTitle } from "@/components/admin/page-name";
import { SearchDialog } from "@/components/admin/search";
import { Block } from "@/components/admin/skeleton";
import { AiAssist } from "@/components/admin/ai-assist";
import { admin, ApiError, can, prefetch, SIGNED_OUT, type User } from "@/lib/admin/client";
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

/** New leads waiting, for the More page on a phone. */
const LeadsUnreadContext = createContext(0);
export const useLeadsUnread = () => useContext(LeadsUnreadContext);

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
const NAV: { group: string; items: { href: string; label: string; permission?: string; needs?: "earnings" }[] }[] = [
  {
    group: "Agency",
    items: [
      { href: "/admin", label: "Today" },
      { href: "/admin/calendar", label: "Calendar", permission: "tasks.view" },
      { href: "/admin/inbox", label: "Inbox", permission: "inbox.view" },
      { href: "/admin/leads", label: "Leads", permission: "leads.view" },
      { href: "/admin/clients", label: "Clients", permission: "clients.view" },
      { href: "/admin/invoices", label: "Money", permission: "money.view" },
      // Only for people who have a share in a work.
      { href: "/admin/earnings", label: "My earnings", needs: "earnings" },
    ],
  },
  {
    group: "Set up once",
    items: [
      { href: "/admin/settings", label: "Settings" },
    ],
  },
];


/*
 * The phone's navigation: four places used every day and a "More" for the
 * rest. At the bottom because that is where a thumb is. Hidden from md up,
 * where the sidebar does the same job.
 */
function TabBar({
  user,
  pathname,
  unread,
  inboxUnread,
}: {
  user: User | null;
  pathname: string;
  unread: number;
  inboxUnread: number;
}) {
  const tabs = [
    { href: "/admin", label: "Today", match: (p: string) => p === "/admin" },
    { href: "/admin/calendar", label: "Calendar", permission: "tasks.view", match: (p: string) => p.startsWith("/admin/calendar") },
    { href: "/admin/inbox", label: "Inbox", permission: "inbox.view", badge: inboxUnread, match: (p: string) => p.startsWith("/admin/inbox") },
    { href: "/admin/clients", label: "Clients", permission: "clients.view", match: (p: string) => p.startsWith("/admin/clients") },
    {
      href: "/admin/more",
      label: "More",
      dot: unread > 0,
      match: (p: string) =>
        ["/admin/more", "/admin/leads", "/admin/invoices", "/admin/reports", "/admin/settings"].some((x) => p.startsWith(x)),
    },
  ].filter((t) => !("permission" in t && t.permission) || can(user, t.permission as string));
  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-30 flex border-t border-[var(--hairline)] bg-[var(--panel)] pb-[env(safe-area-inset-bottom)] md:hidden"
    >
      {tabs.map((t) => {
        const active = t.match(pathname);
        return (
          <Link
            key={t.href}
            href={t.href}
            onTouchStart={() => prefetch(t.href)}
            aria-current={active ? "page" : undefined}
            className={`relative flex h-14 min-w-0 flex-1 items-center justify-center border-t-2 text-xs ${
              active ? "border-[var(--link)] font-semibold text-[var(--link)]" : "border-transparent text-[var(--fg-dim)]"
            }`}
          >
            {t.label}
            {"badge" in t && t.badge ? (
              <span className="absolute right-[18%] top-1.5 min-w-4 bg-[var(--color-signal)] px-1 text-center font-mono text-[0.75rem] leading-4 font-semibold text-[var(--color-ink)]">
                {t.badge}
              </span>
            ) : null}
            {"dot" in t && t.dot ? <span className="absolute right-[26%] top-2.5 h-2 w-2 rounded-full bg-[var(--color-signal)]" /> : null}
          </Link>
        );
      })}
    </nav>
  );
}

/** Whether this browser was signed in, so the sign-in page can tell "signed out" from "first visit". */
const wasSignedIn = {
  key: "jx.signed-in",
  get() {
    try {
      return localStorage.getItem(this.key) === "1";
    } catch {
      return false;
    }
  },
  set(on: boolean) {
    try {
      if (on) localStorage.setItem(this.key, "1");
      else localStorage.removeItem(this.key);
    } catch {
      // Private mode: the message is simply not shown.
    }
  },
};

/** The sign-in page, told where to come back to. */
function loginUrl() {
  const q = new URLSearchParams();
  if (wasSignedIn.get()) q.set("expired", "1");
  const here = window.location.pathname + window.location.search;
  if (here !== "/admin") q.set("next", here);
  const qs = q.toString();
  return `/admin/login${qs ? `?${qs}` : ""}`;
}

export default function PanelLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [user, setUser] = useState<User | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [unread, setUnread] = useState(0);
  const [earn, setEarn] = useState<{ any: boolean; owed: boolean }>({ any: false, owed: false });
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


  const leaving = useRef(false);
  /** Nothing can be half written before the page ever loaded. */
  const loaded = useRef(false);
  const [expired, setExpired] = useState(false);
  /*
   * The session can end while a page is open. Someone in the middle of
   * typing keeps the page, with a bar that says so; anyone else goes to
   * the sign-in page and comes back here after.
   */
  useEffect(() => {
    const onOut = () => {
      if (leaving.current) return;
      const on = document.activeElement;
      const typing =
        !!document.querySelector("dialog[open]") ||
        (on instanceof HTMLElement && on.matches("input, textarea, select, [contenteditable=true]"));
      if (typing && loaded.current) setExpired(true);
      else {
        leaving.current = true;
        router.replace(loginUrl());
      }
    };
    window.addEventListener(SIGNED_OUT, onOut);
    return () => window.removeEventListener(SIGNED_OUT, onOut);
  }, [router]);

  useEffect(() => {
    admin.me().then(
      (u) => {
        setUser(u);
        loaded.current = true;
        wasSignedIn.set(true);
      },
      (e) => {
        // A 401 is the listener's above, like any other page's.
        if (!(e instanceof ApiError && e.status === 401))
          setFailed("The dashboard cannot reach the server. Check your connection, then reload the page.");
      },
    );
  }, []);

  // Counted once, then again whenever the person is somewhere in Leads, so
  // opening one clears its share of the badge. Every call is a round trip to
  // a database in Europe, so the other pages do not pay for it.
  const leadsPath = pathname.startsWith("/admin/leads") ? pathname : "";
  useEffect(() => {
    if (!user || !can(user, "leads.view")) return;
    admin.leads().then((r) => setUnread(r.meta.unread), () => {});
  }, [user, leadsPath]);

  // The menu item exists only for people who have a share; the dot says money is owed.
  useEffect(() => {
    if (!user) return;
    admin.myEarnings().then((r) => setEarn({ any: r.rows.length > 0, owed: r.totals.owed > 0 }), () => {});
  }, [user, pathname === "/admin/earnings"]);

  // WhatsApp is where people write without warning: every page keeps
  // asking, cheaply. See components/admin/inbox-pulse.
  const pulse = useInboxPulseSource(!!user && can(user, "inbox.view"));
  const inboxUnread = pulse.conversations ?? pulse.unread;

  const [pageName, setPageName] = useState<string | null>(null);
  const [searching, setSearching] = useState(false);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey || e.key.toLowerCase() !== "k") return;
      e.preventDefault();
      // Not on top of another dialog: that one is waiting for an answer.
      if (!document.querySelector("dialog[open]")) setSearching(true);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  const pages = [
    ...NAV.flatMap((s) => s.items)
      .filter((i) => i.href !== "/admin/settings" && (!i.permission || can(user, i.permission)))
      .filter((i) => i.needs !== "earnings" || earn.any),
    ...allowedSettings(user?.permissions).flatMap((s) => s.items),
    { href: "/admin/security", label: "Security" },
  ].map(({ href, label }) => ({ href, label }));

  async function signOut() {
    leaving.current = true;
    wasSignedIn.set(false);
    await admin.logout().catch(() => {});
    router.replace("/admin/login");
  }

  if (failed) {
    return (
      <p role="alert" className="p-10 text-sm text-[var(--signal-ink)]">
        {failed}
      </p>
    );
  }

  return (
    <UserContext.Provider value={user}>
      <LeadsUnreadContext.Provider value={unread}>
      <div className="flex min-h-screen flex-col md:flex-row">
        {/* A top bar on a phone — leads get read there — and a sidebar from md up. */}
        <aside className="sticky top-0 z-20 flex shrink-0 items-center border-b border-[var(--hairline)] bg-[var(--panel)] md:h-screen md:w-60 md:flex-col md:items-stretch md:border-b-0 md:border-r">
          <div className="flex items-center gap-2.5 px-4 py-3 md:border-b md:border-[var(--hairline)] md:px-5 md:py-5">
            <JxMark className="h-5 w-auto" />
            <span className="hidden font-display text-sm font-semibold uppercase tracking-[0.075em] sm:inline">
              JalimX
            </span>
          </div>
          <button
            type="button"
            onClick={() => setSearching(true)}
            aria-label="Search"
            aria-keyshortcuts="Control+K"
            className="ml-auto mr-2 flex h-11 items-center gap-2.5 rounded-[6px] px-3 text-sm text-[var(--fg-dim)] hover:text-[var(--fg)] md:mx-3 md:mt-3 md:mr-3 md:h-10 md:border md:border-[var(--hairline)] md:hover:border-[var(--fg-faint)]"
          >
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
              <circle cx="7" cy="7" r="4.5" />
              <path d="m10.5 10.5 3 3" strokeLinecap="round" />
            </svg>
            Search
            <kbd className="ml-auto hidden font-mono text-xs text-[var(--fg-faint)] md:inline">Ctrl K</kbd>
          </button>

          {/* Group headings only exist from md up: the phone bar is one
              scrolling row, where a label per group costs more room than the
              grouping is worth. */}
          <nav
            ref={navRef}
            onScroll={(e) => measureMore(e.currentTarget)}
            className={`hidden min-w-0 gap-px overflow-x-auto py-2 md:flex md:flex-col md:gap-0 md:overflow-visible md:p-3 ${
              moreRight ? "max-md:[mask-image:linear-gradient(to_right,#000_calc(100%-36px),transparent)]" : ""
            }`}
          >
            {NAV.map((section) => {
              // Settings opens the first settings page this person may use.
              const firstSettings = allowedSettings(user?.permissions)[0]?.items[0]?.href;
              const items = section.items
                .filter((item) => !item.permission || can(user, item.permission))
                .filter((item) => item.needs !== "earnings" || earn.any)
                .filter((item) => item.href !== "/admin/settings" || !!firstSettings)
                .map((item) =>
                  item.href === "/admin/settings" && firstSettings ? { ...item, href: firstSettings } : item,
                );
              if (!user || items.length === 0) return null;
              return (
              <div key={section.group} className="flex gap-px md:flex-col md:gap-0 md:[&+div]:mt-5">
                <p className="hidden px-3 pb-1.5 font-mono text-[0.75rem] uppercase tracking-[0.14em] text-[var(--fg-faint)] md:block">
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
                          <span className="min-w-5 bg-[var(--color-signal)] px-1.5 text-center font-mono text-[0.75rem] leading-[1.15rem] tabular-nums font-semibold text-[var(--color-ink)]">
                            {unread}
                          </span>
                        )}
                        {item.href === "/admin/earnings" && earn.owed && (
                          <span aria-label="Money is owed to you" className="h-2 w-2 rounded-full bg-[var(--color-signal)]" />
                        )}
                        {item.href === "/admin/inbox" && inboxUnread > 0 && (
                          <span className="min-w-5 bg-[var(--color-signal)] px-1.5 text-center font-mono text-[0.75rem] leading-[1.15rem] tabular-nums font-semibold text-[var(--color-ink)]">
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
              <p className="hidden truncate font-mono text-[0.75rem] text-[var(--fg-faint)] md:block">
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
                className="hidden text-xs text-[var(--link)] py-1.5 underline-offset-4 hover:underline md:inline"
              >
                View site ↗
              </a>
              <Link href="/admin/security" className="whitespace-nowrap py-1.5 text-xs text-[var(--fg-dim)] hover:text-[var(--fg)]">
                Security
              </Link>
              <button
                type="button"
                onClick={signOut}
                className="whitespace-nowrap py-1.5 text-xs text-[var(--fg-dim)] hover:text-[var(--fg)]"
              >
                Sign out
              </button>
            </div>
          </div>
        </aside>

        <main className="admin-main min-w-0 flex-1 px-4 pb-28 pt-6 md:px-8 md:py-10 lg:px-12">
          {expired && (
            <p
              role="alert"
              className="mb-6 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-[6px] border border-[var(--color-signal)] bg-[var(--color-signal-wash)] px-5 py-3 text-sm text-[var(--signal-ink)]"
            >
              You were signed out, so nothing more is saved. Copy what you were writing, then sign in again.
              <button type="button" className="btn-secondary" onClick={() => router.replace(loginUrl())}>
                Sign in again
              </button>
            </p>
          )}
          <ToastProvider>
            <ConfirmProvider>
              <ClientLogosProvider ready={!!user}>
              <PageNameProvider value={setPageName}>
                <InboxPulseProvider value={pulse}>{children}</InboxPulseProvider>
              </PageNameProvider>
              <SearchDialog open={searching} onClose={() => setSearching(false)} user={user} pages={pages} />
              {/* Writing help on every text field, for accounts allowed to use it. */}
              {can(user, "ai.use") && <AiAssist />}
              </ClientLogosProvider>
            </ConfirmProvider>
          </ToastProvider>
          <PageTitle pathname={pathname} name={pageName} count={inboxUnread} />
          <InboxNotice pulse={pulse} onInbox={pathname.startsWith("/admin/inbox")} />
        </main>
        <TabBar user={user} pathname={pathname} unread={unread} inboxUnread={inboxUnread} />
      </div>
      </LeadsUnreadContext.Provider>
    </UserContext.Provider>
  );
}
