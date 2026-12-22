"use client";

import { createContext, useContext, useEffect } from "react";

/**
 * What the browser tab says. Each page has its own name, so three open tabs
 * are not three times "Dashboard"; a page about one thing (a client) gives
 * its own with usePageName. The unread count goes in front.
 */
const NAMES: [prefix: string, name: string][] = [
  ["/admin/calendar", "Calendar"],
  ["/admin/inbox", "Inbox"],
  ["/admin/leads", "Leads"],
  ["/admin/clients/new", "New client"],
  ["/admin/clients", "Clients"],
  ["/admin/invoices", "Invoices"],
  ["/admin/reports", "Reports"],
  ["/admin/earnings", "My earnings"],
  ["/admin/tasks", "Tasks"],
  ["/admin/more", "More"],
  ["/admin/security", "Security"],
  ["/admin/settings/site", "Homepage & contact"],
  ["/admin/settings/ai", "AI providers"],
  ["/admin/settings/case-studies", "Case studies"],
  ["/admin/settings/task-templates", "Task templates"],
  ["/admin/settings/work-types", "Work types"],
  ["/admin/settings/invoicing", "Invoicing"],
  ["/admin/settings/services", "Services"],
  ["/admin/settings/team", "Team"],
  ["/admin/settings/testimonials", "Testimonials"],
  ["/admin/settings/whatsapp", "WhatsApp"],
  ["/admin/settings/activity", "Activity"],
  ["/admin/settings", "Settings"],
  ["/admin", "Today"],
];

const PageNameContext = createContext<(name: string | null) => void>(() => {});
export const PageNameProvider = PageNameContext.Provider;

export function usePageName(name: string | null | undefined) {
  const set = useContext(PageNameContext);
  useEffect(() => {
    if (!name) return;
    set(name);
    return () => set(null);
  }, [name, set]);
}

export function PageTitle({ pathname, name, count }: { pathname: string; name: string | null; count: number }) {
  const page = name ?? NAMES.find(([p]) => pathname === p || pathname.startsWith(`${p}/`))?.[1] ?? "Dashboard";
  const title = `${count > 0 ? `(${count}) ` : ""}${page} · JalimX`;

  useEffect(() => {
    const put = () => {
      if (document.title !== title) document.title = title;
    };
    put();
    // Next writes the layout's own title again after a navigation.
    const watch = new MutationObserver(put);
    watch.observe(document.head, { childList: true, subtree: true, characterData: true });
    return () => watch.disconnect();
  }, [title]);

  // Signed out: no client's name is left on the tab of the login page.
  useEffect(() => () => void (document.title = "Dashboard"), []);

  return null;
}
