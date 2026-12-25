"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { ClientMark } from "@/components/admin/client-mark";
import { useInboxPulse } from "@/components/admin/inbox-pulse";
import { Modal } from "@/components/admin/modal";
import { Block } from "@/components/admin/skeleton";
import { useToast } from "@/components/admin/toast";
import { VoicePlayer } from "@/components/admin/voice-player";
import { useAdminUser } from "@/app/admin/(panel)/layout";
import {
  admin,
  can,
  isSignedOut,
  peek,
  type Client,
  type InboxContact,
  type InboxHit,
  type InboxMessage,
  type QuickReply,
} from "@/lib/admin/client";

/**
 * The WhatsApp inbox.
 *
 * The agency's number lives on the Cloud API only — no phone has it open —
 * so this is the one place its messages are read and answered. The page is
 * an app shell, not a document: three columns edge to edge — conversations,
 * the open thread, and who the person is. The list and the open conversation
 * refresh by themselves when the pulse says something happened; a reply is
 * allowed for 24 hours after the person last wrote, which is WhatsApp's
 * rule, not ours.
 */

const who = (c: InboxContact) =>
  c.is_self ? "You — reminders" : (c.client?.name ?? c.name ?? `+${c.wa_id}`);

/** Two letters for the monogram chip: "Riad Dar Zellige" → "RD". */
const monogram = (name: string) => {
  const words = name.replace(/^\+/, " ").trim().split(/\s+/).filter(Boolean);
  const letters = words.slice(0, 2).map((w) => w[0] ?? "");
  return (letters.join("") || "#").toUpperCase();
};

/**
 * The conversation's picture when one was uploaded in the dashboard, the
 * monogram chip otherwise. WhatsApp's Cloud API shares no profile photos,
 * so a picture only appears once the agency adds one.
 */
function Avatar({ c, size = "h-9 w-9" }: { c: InboxContact; size?: string }) {
  if (c.avatar_url) {
    // eslint-disable-next-line @next/next/no-img-element -- dashboard URL, not a static asset
    return <img src={c.avatar_url} alt="" className={`${size} flex-none rounded-[6px] border border-[var(--hairline)] object-cover`} />;
  }

  // A client's own logo before two letters of their name.
  if (c.client && !c.is_self) return <ClientMark id={c.client.id} name={c.client.name} size="md" className={size} />;

  return (
    <span
      className={`flex ${size} flex-none items-center justify-center rounded-[6px] bg-[var(--color-ink-wash)] font-mono text-[0.75rem] font-medium uppercase text-[var(--fg-dim)]`}
    >
      {monogram(who(c))}
    </span>
  );
}

const TYPE_LABEL: Record<string, string> = {
  image: "📷 Photo",
  video: "🎬 Video",
  audio: "Voice message",
  document: "Document",
  sticker: "Sticker",
  location: "📍 Location",
  contacts: "👤 Contact",
  reaction: "Reaction",
  note: "📝 Internal note",
  unsupported: "Message",
};

const SOURCE_LABEL: Record<string, string> = {
  invoice: "Invoice",
  logins: "Logins",
  reminder: "Reminder",
  test: "Test",
};

function shortTime(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  const now = new Date();
  if (d.toDateString() === now.toDateString()) {
    return d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
  }
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

function dayLabel(iso: string): string {
  const d = new Date(iso);
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);
  if (d.toDateString() === today.toDateString()) return "Today";
  if (d.toDateString() === yesterday.toDateString()) return "Yesterday";
  return d.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });
}

function left(until: string, now: number): string {
  const ms = new Date(until).getTime() - now;
  if (ms <= 0) return "closed";
  const h = Math.floor(ms / 3_600_000);
  const m = Math.floor((ms % 3_600_000) / 60_000);
  return h > 0 ? `${h}h ${m}m left` : `${m}m left`;
}

/** "Later" with no time picked means tomorrow morning, 9:00. */
function tomorrowNine(): string {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  d.setHours(9, 0, 0, 0);
  return d.toISOString();
}

const snoozed = (c: InboxContact) =>
  !!c.later_until && new Date(c.later_until).getTime() > Date.now();

/** WhatsApp's *bold*, as the person sees it on their phone. */
function Formatted({ text }: { text: string }) {
  return (
    <>
      {text.split(/(\*[^*\n]+\*)/g).map((part, i) =>
        part.length > 2 && part.startsWith("*") && part.endsWith("*") ? (
          <strong key={i}>{part.slice(1, -1)}</strong>
        ) : (
          <span key={i}>{part}</span>
        ),
      )}
    </>
  );
}

const size = (bytes: number | null) =>
  bytes == null ? "" : bytes < 1024 * 1024 ? `${Math.round(bytes / 1024)} KB` : `${(bytes / 1048576).toFixed(1)} MB`;

type Filter = "all" | "unread" | "follow" | "clients" | "unlinked" | "later" | "done";

export default function InboxPage() {
  const toast = useToast();
  const [contacts, setContacts] = useState<InboxContact[] | null>(() => peek<{ data: InboxContact[] }>("inbox")?.data ?? null);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<InboxHit[] | null>(null);
  const [focusId, setFocusId] = useState<number | null>(null);
  const [quick, setQuick] = useState<QuickReply[]>([]);
  // The conversation named in the address — the link in the alert email.
  const [openId, setOpenId] = useState<number | null>(() =>
    typeof window === "undefined" ? null : Number(new URLSearchParams(window.location.search).get("c")) || null,
  );

  const choose = (id: number | null, focus: number | null = null) => {
    setOpenId(id);
    setFocusId(focus);
    const url = new URL(window.location.href);
    if (id) url.searchParams.set("c", String(id));
    else url.searchParams.delete("c");
    window.history.replaceState(null, "", url);
  };

  const loadList = useCallback(
    () =>
      admin.inbox().then(
        (r) => {
          setContacts(r.data);
          setError(null);
        },
        (e) => {
          if (!isSignedOut(e)) setError(e instanceof Error ? e.message : "The inbox did not load.");
        },
      ),
    [],
  );

  /*
   * Loaded once, then again only when the pulse says something happened —
   * a message, a receipt — instead of on a timer of its own.
   */
  const pulse = useInboxPulse();
  useEffect(() => {
    let live = true;
    admin.inbox().then(
      (r) => {
        if (!live) return;
        setContacts(r.data);
        setError(null);
      },
      (e) => live && !isSignedOut(e) && setError(e instanceof Error ? e.message : "The inbox did not load."),
    );
    return () => {
      live = false;
    };
  }, [pulse.version]);

  const loadQuick = useCallback(() => admin.quickReplies().then(setQuick, () => setQuick([])), []);
  useEffect(() => {
    loadQuick();
  }, [loadQuick]);

  // One search box over every conversation, asked once typing pauses.
  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) {
      setHits(null);
      return;
    }
    let live = true;
    const t = window.setTimeout(() => {
      admin.inboxSearch(term).then(
        (r) => live && setHits(r),
        () => live && setHits([]),
      );
    }, 250);
    return () => {
      live = false;
      window.clearTimeout(t);
    };
  }, [q]);

  /** A conversation just opened is read; its badge goes at once. */
  const opened = (c: InboxContact) =>
    setContacts((list) => list?.map((x) => (x.id === c.id ? { ...c, unread: 0 } : x)) ?? list);

  /** A state change (done, later, pin, follow) comes back as the contact. */
  const updated = (c: InboxContact) =>
    setContacts((list) => list?.map((x) => (x.id === c.id ? c : x)) ?? list);

  /*
   * A state change shows at once and is saved behind it. If the server
   * refuses, the row goes back to how it was and a notice says so.
   */
  const change = async (
    c: InboxContact,
    patch: Partial<InboxContact>,
    save: () => Promise<InboxContact>,
  ): Promise<InboxContact | null> => {
    setContacts((list) => list?.map((x) => (x.id === c.id ? { ...x, ...patch } : x)) ?? list);
    try {
      const saved = await save();
      updated(saved);
      return saved;
    } catch (e) {
      setContacts((list) => list?.map((x) => (x.id === c.id ? c : x)) ?? list);
      toast.error(e, "That did not go through. Nothing was changed.");
      return null;
    }
  };
  const nowIso = () => new Date().toISOString();
  const toggleFollow = (c: InboxContact) =>
    change(c, { follow_up: c.follow_up ? null : nowIso() }, () => admin.inboxFollowUp(c.id, !c.follow_up));
  const toggleDone = (c: InboxContact) =>
    change(c, { resolved: c.resolved ? null : nowIso() }, () => admin.inboxDone(c.id, !c.resolved));
  const togglePin = (c: InboxContact) =>
    change(c, { pinned: !c.pinned }, () => admin.inboxPin(c.id, !c.pinned));
  const toggleLater = (c: InboxContact) => {
    const until = snoozed(c) ? null : tomorrowNine();
    return change(c, { later_until: until }, () => admin.inboxLater(c.id, until));
  };

  if (error && !contacts) {
    return (
      <p role="alert" className="text-sm text-[var(--signal-ink)]">
        {error}
      </p>
    );
  }

  if (!contacts) {
    return <InboxSkeleton />;
  }

  const people = contacts.filter((c) => !c.is_self);
  const system = contacts.filter((c) => c.is_self);
  // The working list: done and snoozed conversations leave it, and come
  // back on their own — done when they write again, snoozed when the time
  // passes. The Done and Later filters still find them.
  const working = people.filter((c) => !c.resolved && !snoozed(c));
  const counts: Record<Filter, number> = {
    all: working.length,
    unread: working.filter((c) => c.unread > 0).length,
    follow: working.filter((c) => c.follow_up).length,
    clients: working.filter((c) => c.client).length,
    unlinked: working.filter((c) => !c.client).length,
    later: people.filter((c) => snoozed(c)).length,
    done: people.filter((c) => c.resolved).length,
  };
  const shown = (
    filter === "done"
      ? people.filter((c) => c.resolved)
      : filter === "later"
        ? people.filter((c) => snoozed(c))
        : working.filter(
            (c) =>
              filter === "all" ||
              (filter === "unread" && c.unread > 0) ||
              (filter === "follow" && c.follow_up) ||
              (filter === "clients" && c.client) ||
              (filter === "unlinked" && !c.client),
          )
  ).slice();
  const pinnedList = shown.filter((c) => c.pinned);
  const rest = shown.filter((c) => !c.pinned);
  const current = contacts.find((c) => c.id === openId) ?? null;
  const searching = q.trim().length >= 2;

  const CHIPS: { key: Filter; label: string }[] = [
    { key: "all", label: "All" },
    { key: "unread", label: "Unread" },
    { key: "follow", label: "Follow up" },
    { key: "clients", label: "Clients" },
    { key: "unlinked", label: "Not linked" },
    { key: "later", label: "Later" },
    { key: "done", label: "Done" },
  ];

  return (
    <div className="-mx-4 -my-8 flex h-[calc(100dvh-3.5rem)] min-h-[30rem] flex-col overflow-x-clip md:-mx-8 md:-my-10 md:h-dvh lg:-mx-12">
      <div className="grid min-h-0 flex-1 border-b border-[var(--hairline)] bg-[var(--panel)] lg:grid-cols-[20rem_minmax(0,1fr)_17rem]">
        {/* The list. On a phone it gives way to the open conversation. */}
        <aside className={`flex min-h-0 min-w-0 flex-col border-[var(--hairline)] lg:border-r ${openId ? "hidden lg:flex" : ""}`}>
          <div className="flex items-baseline justify-between px-4 pt-3.5">
            <h1 className="text-sm font-semibold">Inbox</h1>
            <p className="font-mono text-[0.75rem] uppercase tracking-[0.12em] tabular-nums text-[var(--fg-faint)]">
              {counts.unread} unread
            </p>
          </div>
          <div className="px-3 pt-2.5">
            <input
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search every message…"
              aria-label="Search every message"
              className="admin-input py-1.5 text-sm"
            />
          </div>
          <nav aria-label="Filter conversations" className="flex gap-1.5 overflow-x-auto px-3 pb-2.5 pt-2">
            {CHIPS.map((t) => (
              <button
                key={t.key}
                type="button"
                onClick={() => {
                  setFilter(t.key);
                  setQ("");
                }}
                className={`whitespace-nowrap rounded-[6px] border px-2.5 py-1 font-mono text-[0.75rem] uppercase tracking-[0.1em] ${
                  filter === t.key && !searching
                    ? "border-[var(--fg)] bg-[var(--fg)] text-[var(--ground)]"
                    : "border-[var(--hairline)] text-[var(--fg-dim)] hover:border-[var(--fg)] hover:text-[var(--fg)]"
                }`}
              >
                {t.label} <span className="tabular-nums">{counts[t.key]}</span>
              </button>
            ))}
          </nav>

          <div className="min-h-0 flex-1 overflow-y-auto border-t border-[var(--hairline)]">
            {searching ? (
              <SearchResults hits={hits} q={q.trim()} onPick={(h) => choose(h.contact_id, h.message_id)} />
            ) : contacts.length === 0 ? (
              <p className="px-5 py-10 text-sm text-[var(--fg-faint)]">
                No messages yet. When someone writes to the agency&apos;s WhatsApp number, the conversation
                appears here — and you get an email.
              </p>
            ) : (
              <>
                {shown.length === 0 && (
                  <p className="px-5 py-8 text-sm text-[var(--fg-faint)]">Nothing here. Try another filter.</p>
                )}
                {pinnedList.length > 0 && (
                  <>
                    <p className="px-4 pb-1.5 pt-3 font-mono text-[0.75rem] uppercase tracking-[0.16em] text-[var(--fg-faint)]">
                      📌 Pinned
                    </p>
                    <ul>
                      {pinnedList.map((c) => (
                        <ConversationRow
                          key={c.id}
                          c={c}
                          active={c.id === openId}
                          onOpen={() => choose(c.id)}
                          onFollow={() => toggleFollow(c)}
                          onDone={() => toggleDone(c)}
                          onPin={() => togglePin(c)}
                          onLater={() => toggleLater(c)}
                        />
                      ))}
                    </ul>
                    <p className="px-4 pb-1.5 pt-3 font-mono text-[0.75rem] uppercase tracking-[0.16em] text-[var(--fg-faint)]">
                      Recent
                    </p>
                  </>
                )}
                <ul>
                  {rest.map((c) => (
                    <ConversationRow
                      key={c.id}
                      c={c}
                      active={c.id === openId}
                      onOpen={() => choose(c.id)}
                      onFollow={() => toggleFollow(c)}
                      onDone={() => toggleDone(c)}
                      onPin={() => togglePin(c)}
                      onLater={() => toggleLater(c)}
                    />
                  ))}
                </ul>
                {filter === "all" && system.length > 0 && (
                  <>
                    <p className="px-4 pb-1.5 pt-4 font-mono text-[0.75rem] uppercase tracking-[0.16em] text-[var(--fg-faint)]">
                      System
                    </p>
                    <ul>
                      {system.map((c) => (
                        <ConversationRow key={c.id} c={c} active={c.id === openId} onOpen={() => choose(c.id)} system />
                      ))}
                    </ul>
                  </>
                )}
              </>
            )}
          </div>
        </aside>

        <section className={`min-h-0 min-w-0 ${openId ? "flex" : "hidden lg:flex"} flex-col`}>
          {openId ? (
            <Thread
              key={openId}
              contactId={openId}
              version={pulse.version}
              initial={current}
              focusId={focusId}
              quick={quick}
              onQuickChanged={loadQuick}
              onBack={() => choose(null)}
              onOpened={opened}
              onChanged={loadList}
              onFollow={toggleFollow}
              onDone={toggleDone}
              onLater={toggleLater}
            />
          ) : (
            <div className="m-auto px-6 text-center">
              <p className="text-sm text-[var(--fg-faint)]">Choose a conversation.</p>
              <p className="mt-2 font-mono text-[0.75rem] uppercase tracking-[0.12em] tabular-nums text-[var(--fg-faint)]">
                {counts.unread} unread · {counts.follow} to follow up
              </p>
            </div>
          )}
        </section>

        <ClientRail contact={current} onLinked={updated} />
      </div>
    </div>
  );
}

/* A conversation row's actions, tucked behind one quiet button. The menu
   says each action in words and marks what is already on; it is positioned
   fixed so the list's own scrolling box never clips it, and any scroll,
   resize, Escape or click elsewhere closes it. */
const MENU_ICON = {
  width: 16,
  height: 16,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.8,
  strokeLinecap: "round",
  strokeLinejoin: "round",
  "aria-hidden": true,
} as const;

function PinIcon() {
  return (
    <svg {...MENU_ICON}>
      <path d="M8.5 4h7" />
      <path d="M10 4v6l-2.5 5h9L14 10V4" />
      <path d="M12 15v5" />
    </svg>
  );
}

function FlagIcon() {
  return (
    <svg {...MENU_ICON}>
      <path d="M6 21V4" />
      <path d="M6 4.5h11l-2.5 3.75L17 12H6" />
    </svg>
  );
}

function ClockIcon() {
  return (
    <svg {...MENU_ICON}>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 7.5V12l3.5 2" />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg {...MENU_ICON}>
      <path d="M4.5 12.5l5 5 10-11" />
    </svg>
  );
}

function UndoIcon() {
  return (
    <svg {...MENU_ICON}>
      <path d="M9 14L4 9l5-5" />
      <path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11" />
    </svg>
  );
}

function EllipsisIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <circle cx="5" cy="12" r="1.6" />
      <circle cx="12" cy="12" r="1.6" />
      <circle cx="19" cy="12" r="1.6" />
    </svg>
  );
}

function RowMenu({
  c,
  onPin,
  onFollow,
  onLater,
  onDone,
  extraItems = [],
  alwaysVisible = false,
}: {
  c: InboxContact;
  onPin?: () => void;
  onFollow?: () => void;
  onLater?: () => void;
  onDone?: () => void;
  /** Page-specific entries (linking a client from the thread header), after the state actions. */
  extraItems?: { label: string; run: () => void; icon: React.ReactNode }[];
  /** Rows reveal the button on hover; a header has no row hover, so it stays visible. */
  alwaysVisible?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ top: number; right: number } | null>(null);
  const wrapRef = useRef<HTMLSpanElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const itemRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const later = snoozed(c);
  const items: { label: string; run: () => void; on: boolean; icon: React.ReactNode }[] = [];
  if (onPin) items.push({ label: c.pinned ? "Unpin" : "Pin to the top", run: onPin, on: c.pinned, icon: <PinIcon /> });
  if (onFollow)
    items.push({ label: c.follow_up ? "Clear follow up" : "Follow up", run: onFollow, on: !!c.follow_up, icon: <FlagIcon /> });
  if (onLater)
    items.push({
      label: later ? "Back in the list now" : "Later · back tomorrow 9:00",
      run: onLater,
      on: later,
      icon: later ? <UndoIcon /> : <ClockIcon />,
    });
  if (onDone)
    items.push({
      label: c.resolved ? "Move back to the list" : "Done",
      run: onDone,
      on: !!c.resolved,
      icon: c.resolved ? <UndoIcon /> : <CheckIcon />,
    });
  for (const ex of extraItems) items.push({ ...ex, on: false });

  const close = (backToTrigger = false) => {
    setOpen(false);
    if (backToTrigger) triggerRef.current?.focus();
  };

  useEffect(() => {
    if (!open) return;
    itemRefs.current[0]?.focus();
    const away = (e: MouseEvent) => {
      if (wrapRef.current && e.target instanceof Node && !wrapRef.current.contains(e.target)) setOpen(false);
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        close(true);
      }
    };
    const settle = () => setOpen(false);
    document.addEventListener("mousedown", away);
    document.addEventListener("keydown", key);
    window.addEventListener("scroll", settle, true);
    window.addEventListener("resize", settle);
    return () => {
      document.removeEventListener("mousedown", away);
      document.removeEventListener("keydown", key);
      window.removeEventListener("scroll", settle, true);
      window.removeEventListener("resize", settle);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const onMenuKey = (e: React.KeyboardEvent) => {
    const last = items.length - 1;
    const idx = itemRefs.current.findIndex((el) => el === document.activeElement);
    if (e.key === "ArrowDown") {
      e.preventDefault();
      itemRefs.current[idx < 0 ? 0 : (idx + 1) % items.length]?.focus();
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      itemRefs.current[idx <= 0 ? last : idx - 1]?.focus();
    } else if (e.key === "Home") {
      e.preventDefault();
      itemRefs.current[0]?.focus();
    } else if (e.key === "End") {
      e.preventDefault();
      itemRefs.current[last]?.focus();
    }
  };

  const show = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (open) {
      setOpen(false);
      return;
    }
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const rowHeight = window.innerWidth >= 1024 ? 34 : 44;
    const height = items.length * rowHeight + 10;
    const below = rect.bottom + 6 + height <= window.innerHeight;
    setPos({
      top: below ? rect.bottom + 6 : Math.max(8, rect.top - 6 - height),
      right: Math.max(8, window.innerWidth - rect.right),
    });
    setOpen(true);
  };

  return (
    <span ref={wrapRef} className="flex-none">
      <button
        ref={triggerRef}
        type="button"
        onClick={show}
        title="More actions"
        aria-label="More actions"
        aria-haspopup="menu"
        aria-expanded={open}
        className={`relative flex h-6 w-6 items-center justify-center rounded-[5px] border leading-none transition-opacity before:absolute before:-inset-2.5 before:content-[""] lg:before:-inset-1 ${
          open
            ? "border-[var(--fg)] text-[var(--fg)] opacity-100"
            : `border-[var(--hairline)] bg-[var(--panel)] text-[var(--fg-faint)] hover:border-[var(--fg)] hover:text-[var(--fg)] focus-visible:opacity-100 ${
                alwaysVisible ? "opacity-100" : "opacity-0 group-hover:opacity-100 focus-within:opacity-100 max-lg:opacity-100"
              }`
        }`}
      >
        <EllipsisIcon />
      </button>
      {open && pos && (
        <span
          role="menu"
          aria-label="Conversation actions"
          onKeyDown={onMenuKey}
          className="fixed z-40 block min-w-44 overflow-hidden rounded-[6px] border border-[var(--hairline)] bg-[var(--panel)] shadow-[0_2px_10px_rgb(0_0_0/0.10)]"
          style={{ top: pos.top, right: pos.right }}
        >
          {items.map((it, i) => (
            <button
              key={it.label}
              type="button"
              role="menuitem"
              ref={(el) => {
                itemRefs.current[i] = el;
              }}
              onClick={(e) => {
                e.stopPropagation();
                setOpen(false);
                it.run();
              }}
              className="flex w-full items-center gap-2.5 px-3 py-3 text-left text-sm hover:bg-[color-mix(in_oklab,var(--fg)_5%,transparent)] focus:bg-[color-mix(in_oklab,var(--fg)_5%,transparent)] focus:outline-none lg:py-2"
            >
              <span className="flex h-4 w-4 flex-none items-center justify-center text-[var(--fg-dim)]">{it.icon}</span>
              <span className="flex-1">{it.label}</span>
              {it.on && (
                <span className="flex h-4 w-4 flex-none items-center justify-center text-[var(--link)]">
                  <CheckIcon />
                </span>
              )}
            </button>
          ))}
        </span>
      )}
    </span>
  );
}

function ConversationRow({
  c,
  active,
  onOpen,
  onFollow,
  onDone,
  onPin,
  onLater,
  system,
}: {
  c: InboxContact;
  active: boolean;
  onOpen: () => void;
  onFollow?: () => void;
  onDone?: () => void;
  onPin?: () => void;
  onLater?: () => void;
  system?: boolean;
}) {
  const open = !!c.reply_until && new Date(c.reply_until).getTime() > Date.now();
  const later = snoozed(c);
  return (
    <li
      className={`group border-b border-[var(--hairline)] ${
        active
          ? "bg-[color-mix(in_oklab,var(--link)_9%,transparent)]"
          : system
            ? "bg-[var(--color-ink-wash)] hover:bg-[color-mix(in_oklab,var(--fg)_4%,var(--color-ink-wash))]"
            : "hover:bg-[color-mix(in_oklab,var(--fg)_3%,transparent)]"
      } ${c.resolved || later ? "opacity-60" : ""}`}
    >
      <div
        role="button"
        tabIndex={0}
        onClick={onOpen}
        onKeyDown={(e) => {
          if ((e.target as HTMLElement).closest("button, [role='menu']")) return;
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            onOpen();
          }
        }}
        className="flex cursor-pointer items-start gap-2.5 px-3.5 py-3 outline-none focus-visible:bg-[color-mix(in_oklab,var(--link)_7%,transparent)]"
      >
        <span className="relative mt-0.5 flex-none">
          <Avatar c={c} />
          {open && (
            <span
              className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-[var(--panel)] bg-[#1a8a5d]"
              title="Reply window open"
            />
          )}
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline justify-between gap-2">
            <span className={`flex min-w-0 items-center gap-1.5 text-sm ${c.unread ? "font-semibold" : ""}`}>
              {c.unread > 0 && <span className="h-1.5 w-1.5 flex-none rounded-full bg-[var(--link)]" />}
              <span className="truncate">{who(c)}</span>
              {c.follow_up && (
                <span className="flex-none text-[var(--signal-ink)]" title="Follow up" aria-label="Follow up">
                  <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 21V4" /><path d="M6 4.5h11l-2.5 3.75L17 12H6" /></svg>
                </span>
              )}
            </span>
            <span className="shrink-0 font-mono text-[0.75rem] tabular-nums text-[var(--fg-faint)]">
              {shortTime(c.last_message_at)}
            </span>
          </span>
          <span className="mt-0.5 flex items-center justify-between gap-2">
            <span className="truncate text-xs text-[var(--fg-dim)]">
              {c.last?.direction === "out" && "You: "}
              {c.last?.body || (c.last ? (TYPE_LABEL[c.last.type] ?? "") : "")}
            </span>
            {(onFollow || onDone || onPin || onLater) && (
              <RowMenu c={c} onPin={onPin} onFollow={onFollow} onLater={onLater} onDone={onDone} />
            )}
            {c.unread > 0 && (
              <span className="min-w-[1.1rem] shrink-0 rounded-full bg-[var(--link)] px-1.5 text-center font-mono text-[0.75rem] leading-[1.05rem] tabular-nums text-white">
                {c.unread}
              </span>
            )}
          </span>
          {!system && (
            <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-[0.75rem] uppercase tracking-[0.1em]">
              {c.resolved ? (
                <span className="text-[var(--fg-faint)]">Done</span>
              ) : later ? (
                <span className="text-[var(--signal-ink)]">
                  Later · back {shortTime(c.later_until)} {new Date(c.later_until!).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}
                </span>
              ) : open ? (
                <span className="text-[#177a52]">Open · {left(c.reply_until!, Date.now()).replace(" left", "")} left</span>
              ) : null}
              {!c.client && (
                <span className="rounded-full bg-[var(--color-ink-wash)] px-1.5 py-px text-[var(--fg-dim)]">
                  Not linked
                </span>
              )}
            </span>
          )}
        </span>
      </div>
    </li>
  );
}

function SearchResults({
  hits,
  q,
  onPick,
}: {
  hits: InboxHit[] | null;
  q: string;
  onPick: (h: InboxHit) => void;
}) {
  if (!hits) return <p className="px-5 py-8 text-sm text-[var(--fg-faint)]">Searching…</p>;
  if (hits.length === 0) return <p className="px-5 py-8 text-sm text-[var(--fg-faint)]">No message says &ldquo;{q}&rdquo;.</p>;
  const lower = q.toLowerCase();
  return (
    <>
      <p className="px-4 pb-2 pt-3 font-mono text-[0.75rem] uppercase tracking-[0.14em] text-[var(--fg-faint)]">
        {hits.length} {hits.length === 1 ? "message says" : "messages say"} &ldquo;{q}&rdquo;
      </p>
      <ul>
        {hits.map((h) => {
          const i = h.body.toLowerCase().indexOf(lower);
          const from = Math.max(0, i - 40);
          const pre = h.body.slice(from, i);
          const mid = h.body.slice(i, i + q.length);
          const post = h.body.slice(i + q.length, i + q.length + 80);
          return (
            <li key={h.message_id}>
              <button
                type="button"
                onClick={() => onPick(h)}
                className="block w-full border-b border-[var(--hairline)] px-4 py-3 text-left hover:bg-[color-mix(in_oklab,var(--link)_7%,transparent)]"
              >
                <span className="flex items-baseline justify-between gap-2">
                  <span className="truncate text-sm font-semibold">{h.who}</span>
                  <span className="shrink-0 font-mono text-[0.75rem] uppercase tabular-nums text-[var(--fg-faint)]">
                    {shortTime(h.sent_at)}
                  </span>
                </span>
                <span className="mt-1 block text-xs text-[var(--fg-dim)]">
                  {h.direction === "out" && "You: "}
                  {from > 0 && "…"}
                  {pre}
                  <mark className="rounded-sm bg-[var(--color-signal-wash)] px-0.5 text-[var(--fg)]">{mid}</mark>
                  {post}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </>
  );
}

function Thread({
  contactId,
  version,
  initial,
  focusId,
  quick,
  onQuickChanged,
  onBack,
  onOpened,
  onChanged,
  onFollow,
  onDone,
  onLater,
}: {
  contactId: number;
  /** The inbox pulse: when it moves, the conversation is read again. */
  version: string | null;
  initial: InboxContact | null;
  /** A message to scroll to and mark, when a search result opened this. */
  focusId: number | null;
  quick: QuickReply[];
  onQuickChanged: () => void;
  onBack: () => void;
  onOpened: (c: InboxContact) => void;
  onChanged: () => void;
  onFollow: (c: InboxContact) => Promise<InboxContact | null>;
  onDone: (c: InboxContact) => Promise<InboxContact | null>;
  onLater: (c: InboxContact) => Promise<InboxContact | null>;
}) {
  const toast = useToast();
  const [viewing, setViewing] = useState<InboxMessage | null>(null);
  // On a phone nothing hangs under the messages; tapping one opens its single action.
  const [active, setActive] = useState<number | null>(null);
  const [contact, setContact] = useState<InboxContact | null>(initial);
  // Changes made in the rail (a new photo, a linked client) land through
  // the list; take them in without waiting for the next pulse.
  useEffect(() => setContact(initial), [initial]);
  const [messages, setMessages] = useState<InboxMessage[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const bottom = useRef<HTMLDivElement>(null);
  /** The "Link to a client" dialog, opened from the header or the reply box. */
  const [linkOpen, setLinkOpen] = useState(false);
  const stick = useRef(true);
  const scroller = useRef<HTMLDivElement>(null);

  const merge = useCallback((incoming: InboxMessage[]) => {
    if (!incoming.length) return;
    setMessages((list) => {
      const map = new Map((list ?? []).map((m) => [m.id, m]));
      for (const m of incoming) map.set(m.id, m);
      return [...map.values()].sort((a, b) => a.sent_at.localeCompare(b.sent_at) || a.id - b.id);
    });
  }, []);

  /*
   * The whole conversation when it opens, and again each time the pulse
   * moves — a new message, or a receipt turning an old one's ticks blue.
   * Nothing is fetched while nothing happens.
   */
  useEffect(() => {
    let live = true;
    admin.inboxThread(contactId).then(
      (r) => {
        if (!live) return;
        setContact(r.contact);
        merge(r.messages);
        onOpened(r.contact);
      },
      (e) => live && setError(e instanceof Error ? e.message : "This conversation did not load."),
    );
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [contactId, version]);

  /** A message just typed is on screen before the server has it. */
  const discard = useCallback((id: number) => {
    setMessages((list) => list?.filter((m) => m.id !== id) ?? list);
  }, []);

  /**
   * A header action moved the state: the header shows it at once (the list
   * above already did) and takes the server's version when it answers.
   */
  const refresh = (saved: InboxContact | null) => {
    if (saved) setContact(saved);
  };

  // Follow new messages down, unless the person has scrolled up to read.
  const focused = useRef(false);
  useEffect(() => {
    if (focusId && !focused.current && messages?.some((m) => m.id === focusId)) {
      focused.current = true;
      stick.current = false;
      scroller.current?.querySelector(`[data-mid="${focusId}"]`)?.scrollIntoView({ block: "center" });
      return;
    }
    if (stick.current) bottom.current?.scrollIntoView({ block: "end" });
  }, [messages, focusId]);

  async function makeTask(m: InboxMessage) {
    const text = (m.body ?? "").trim();
    const title = text.length > 80 ? `${text.slice(0, 77)}…` : text || TYPE_LABEL[m.type] || "Message";
    try {
      await admin.createTask(null, {
        title: contact?.client ? `${title}` : title,
        client_id: contact?.client?.id ?? null,
        notes: `From WhatsApp (${contact ? who(contact) : ""}, ${shortTime(m.sent_at)}):\n${text}`,
      });
      toast.success("Task created", contact?.client ? `Linked to ${contact.client.name}.` : "In Tasks.");
    } catch (e) {
      toast.error(e, "The task was not created.");
    }
  }

  const byWamid = useMemo(() => {
    const map = new Map<string, InboxMessage>();
    for (const m of messages ?? []) if (m.wamid) map.set(m.wamid, m);
    return map;
  }, [messages]);

  const reactions = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const m of messages ?? []) {
      if (m.type === "reaction" && m.context_wamid && m.body) {
        map.set(m.context_wamid, [...(map.get(m.context_wamid) ?? []), m.body]);
      }
    }
    return map;
  }, [messages]);

  /*
   * What is drawn, with a day heading wherever the day changes. A reaction
   * to a message on screen is shown on that message, not as its own line.
   */
  const rows = useMemo(() => {
    const visible = (messages ?? []).filter(
      (m) => !(m.type === "reaction" && m.context_wamid && byWamid.has(m.context_wamid)),
    );
    return visible.map((m, i) => ({
      m,
      day: i === 0 || dayLabel(visible[i - 1].sent_at) !== dayLabel(m.sent_at) ? dayLabel(m.sent_at) : null,
    }));
  }, [messages, byWamid]);

  if (error) {
    return (
      <p role="alert" className="m-auto px-6 text-sm text-[var(--signal-ink)]">
        {error}
      </p>
    );
  }

  return (
    <>
      {contact && (
        <ThreadHeader
          linkOpen={linkOpen}
          setLinkOpen={setLinkOpen}
          contact={contact}
          onBack={onBack}
          onFollow={() => void onFollow(contact).then(refresh)}
          onDone={() => void onDone(contact).then(refresh)}
          onLater={() => void onLater(contact).then(refresh)}
          onLinked={(c) => {
            setContact(c);
            onChanged();
          }}
        />
      )}

      <div
        ref={scroller}
        onScroll={(e) => {
          const el = e.currentTarget;
          stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 120;
        }}
        className="min-h-0 flex-1 overflow-y-auto bg-[color-mix(in_oklab,var(--fg)_2.5%,var(--ground))] px-4 py-4"
      >
        {!messages ? (
          <ThreadSkeleton />
        ) : (
          <div className="mx-auto flex max-w-3xl flex-col gap-1.5">
            {rows.map(({ m, day }) => {
              return (
                <div
                  key={m.id}
                  data-mid={m.id}
                  onClick={(e) => {
                    if ((e.target as HTMLElement).closest("button,a,audio,video,input,textarea,[role=slider]")) return;
                    setActive((cur) => (cur === m.id ? null : m.id));
                  }}
                  className={`group flex flex-col ${m.id === focusId ? "[&_.bub]:ring-2 [&_.bub]:ring-[var(--color-signal)]" : ""}`}
                >
                  {day && (
                    <p className="my-3 self-center rounded border border-[var(--hairline)] bg-[var(--panel)] px-2.5 py-1 font-mono text-[0.75rem] uppercase tracking-[0.12em] text-[var(--fg-dim)]">
                      {day}
                    </p>
                  )}
                  <Bubble
                    message={m}
                    quoted={m.type !== "reaction" && m.context_wamid ? (byWamid.get(m.context_wamid) ?? null) : null}
                    reactions={m.wamid ? (reactions.get(m.wamid) ?? []) : []}
                    onView={setViewing}
                  />
                  {m.type !== "reaction" && m.type !== "note" && m.id > 0 && (
                    <p
                      className={`mt-1 font-mono text-[0.75rem] uppercase tracking-[0.12em] sm:opacity-0 sm:transition-opacity sm:group-hover:opacity-100 sm:focus-within:opacity-100 ${
                        m.direction === "out" ? "text-right" : ""
                      } ${active === m.id ? "" : "max-sm:hidden"}`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setActive(null);
                          void makeTask(m);
                        }}
                        className="inline-flex min-h-11 items-center gap-1.5 px-1 text-[var(--link)] hover:underline sm:min-h-6"
                      >
                        <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
                        Make a task from this
                      </button>
                    </p>
                  )}
                </div>
              );
            })}
            <div ref={bottom} />
          </div>
        )}
      </div>

      {contact && (
        <Composer
          contact={contact}
          onLink={() => setLinkOpen(true)}
          quick={quick}
          onQuickChanged={onQuickChanged}
          onPending={(m) => {
            stick.current = true;
            merge([m]);
          }}
          onDiscard={discard}
          onSent={(sent) => {
            stick.current = true;
            merge(sent);
            onChanged();
          }}
        />
      )}
      <MediaViewer message={viewing} onClose={() => setViewing(null)} />
    </>
  );
}

function MediaViewer({ message, onClose }: { message: InboxMessage | null; onClose: () => void }) {
  const url = message ? admin.inboxMedia(message.id) : "";
  const isPdf = message?.media?.mime === "application/pdf";
  return (
    <Modal open={message !== null} onClose={onClose} label={message?.media?.name ?? "File"} huge>
      {message && (
        <div className="flex h-full flex-col sm:h-[min(42rem,calc(100dvh-3rem))]">
          <div className="flex flex-none items-center gap-4 border-b border-[var(--hairline)] px-5 py-3">
            <div className="min-w-0">
              <p className="font-mono text-[0.75rem] uppercase tracking-[0.14em] text-[var(--fg-faint)]">
                {isPdf ? "PDF" : "Image"}
                {message.media?.size ? ` · ${size(message.media.size)}` : ""}
              </p>
              <p className="mt-1 truncate text-sm font-semibold">{message.media?.name ?? "Photo"}</p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="ml-auto flex h-11 w-11 flex-none items-center justify-center rounded-[6px] border border-[var(--hairline)] text-sm text-[var(--fg-dim)] hover:border-[var(--fg)] hover:text-[var(--fg)] sm:h-7 sm:w-7"
            >
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
            </button>
          </div>
          <div className="min-h-0 flex-1 overflow-hidden bg-[var(--color-ink-wash)]">
            {isPdf ? (
              <iframe src={url} title={message.media?.name ?? "PDF"} className="h-full w-full border-0" />
            ) : (
              <div className="flex h-full items-center justify-center overflow-y-auto p-5">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={url} alt={message.media?.name ?? "Photo"} className="max-h-full max-w-full border border-[var(--hairline)] bg-[var(--panel)]" />
              </div>
            )}
          </div>
          <div className="flex flex-none items-center gap-2 border-t border-[var(--hairline)] bg-[var(--panel)] px-5 py-3">
            <span className="hidden font-mono text-[0.75rem] uppercase tracking-[0.14em] text-[var(--fg-faint)] sm:inline">
              Esc closes
            </span>
            <div className="ml-auto flex items-center gap-2">
              <a href={url} target="_blank" rel="noreferrer" className="btn-secondary">
                Open in a tab
              </a>
              <a href={url} download={message.media?.name ?? undefined} className="btn-primary">
                Download
              </a>
            </div>
          </div>
        </div>
      )}
    </Modal>
  );
}

/** Link the number to a client, or change which one. Shared by the header (phone) and the rail. */
function LinkClient({
  contact,
  onLinked,
  defaultOpen = false,
  onCancel,
}: {
  contact: InboxContact;
  onLinked: (c: InboxContact) => void;
  /** Start already open (inside the header's dialog, where there is no collapsed row). */
  defaultOpen?: boolean;
  onCancel?: () => void;
}) {
  const [linking, setLinking] = useState(defaultOpen);
  const [clients, setClients] = useState<Client[] | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!linking || clients) return;
    admin
      .clients()
      .then(setClients)
      .catch(() => setClients([]));
  }, [linking, clients]);

  async function startLinking() {
    setLinking(true);
  }

  async function link(clientId: number | null) {
    setBusy(true);
    try {
      onLinked(await admin.inboxLink(contact.id, clientId));
      setLinking(false);
    } finally {
      setBusy(false);
    }
  }

  if (linking) {
    return (
      <div className="flex items-center gap-2">
        <select
          className="admin-input w-auto py-1.5 text-xs"
          aria-label="Client"
          disabled={busy || !clients}
          defaultValue={contact.client?.id ?? ""}
          onChange={(e) => link(e.target.value ? Number(e.target.value) : null)}
        >
          <option value="">{clients ? "Not a client" : "Loading…"}</option>
          {clients?.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={() => (onCancel ? onCancel() : setLinking(false))}
          className="text-xs text-[var(--fg-dim)] hover:text-[var(--fg)]"
        >
          Cancel
        </button>
      </div>
    );
  }

  return contact.client ? (
    <span className="flex items-center gap-3 text-xs">
      <Link href={`/admin/clients/${contact.client.id}`} className="text-[var(--link)] hover:underline">
        Open client ↗
      </Link>
      <button type="button" onClick={startLinking} className="text-[var(--fg-faint)] hover:text-[var(--fg)]">
        Change
      </button>
    </span>
  ) : (
    <button type="button" onClick={startLinking} className="text-xs text-[var(--link)] hover:underline">
      Link to a client
    </button>
  );
}

function ThreadHeader({
  linkOpen,
  setLinkOpen,
  contact,
  onBack,
  onLinked,
  onFollow,
  onDone,
  onLater,
}: {
  linkOpen: boolean;
  setLinkOpen: (open: boolean) => void;
  contact: InboxContact;
  onBack: () => void;
  onLinked: (c: InboxContact) => void;
  onFollow: () => void;
  onDone: () => void;
  onLater: () => void;
}) {
  const windowOpen = !!contact.reply_until && new Date(contact.reply_until).getTime() > Date.now();
  const later = snoozed(contact);
  const router = useRouter();

  return (
    <header className="border-b border-[var(--hairline)] px-3 py-2">
      <div className="flex items-center gap-2.5">
        <button
          type="button"
          onClick={onBack}
          aria-label="Back to the list"
          className="-ml-1.5 flex h-11 w-11 flex-none items-center justify-center rounded-[6px] text-[var(--fg-dim)] hover:bg-[color-mix(in_oklab,var(--fg)_5%,transparent)] hover:text-[var(--fg)] sm:h-8 sm:w-8 lg:hidden"
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M19 12H5" /><path d="M11 18l-6-6 6-6" /></svg>
        </button>
        <Avatar c={contact} size="h-8 w-8" />
        <div className="min-w-0 flex-1 leading-tight">
          <p className="flex items-center gap-2 text-sm font-medium">
            <span className="truncate">{who(contact)}</span>
            {contact.client && (
              <span className="flex-none rounded-[4px] border border-[color-mix(in_oklab,var(--link)_35%,transparent)] px-1.5 py-px font-mono text-[0.75rem] uppercase tracking-[0.1em] text-[var(--link)]">
                Client
              </span>
            )}
          </p>
          <p className="truncate text-xs tabular-nums text-[var(--fg-faint)]">
            +{contact.wa_id}
            {contact.name && contact.name !== who(contact) ? ` · ${contact.name}` : ""}
          </p>
        </div>
        {!contact.is_self && (
          <span
            className={`hidden flex-none rounded-full px-2.5 py-1 font-mono text-[0.75rem] uppercase tracking-[0.1em] tabular-nums sm:inline ${
              contact.resolved
                ? "bg-[var(--color-ink-wash)] text-[var(--fg-faint)]"
                : later
                  ? "bg-[var(--color-signal-wash)] text-[var(--signal-ink)]"
                  : windowOpen
                    ? "bg-[#1a8a5d]/10 text-[#177a52]"
                    : "bg-[var(--color-ink-wash)] text-[var(--fg-faint)]"
            }`}
          >
            {contact.resolved
              ? "Done"
              : later
                ? `Later · back ${shortTime(contact.later_until)}`
                : windowOpen
                  ? `Open · ${left(contact.reply_until!, Date.now())}`
                  : "Window closed"}
          </span>
        )}
        {!contact.is_self && (
          <RowMenu
            c={contact}
            onFollow={onFollow}
            onLater={onLater}
            onDone={onDone}
            alwaysVisible
            extraItems={[
              {
                label: contact.client ? "Open client" : "Link to a client",
                run: () => {
                  if (contact.client) router.push(`/admin/clients/${contact.client.id}`);
                  else setLinkOpen(true);
                },
                icon: (
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M10 14a5 5 0 0 0 7.1 0l2.4-2.4a5 5 0 0 0-7.1-7.1L11 5.9" /><path d="M14 10a5 5 0 0 0-7.1 0l-2.4 2.4a5 5 0 0 0 7.1 7.1L13 18.1" /></svg>
                ),
              },
            ]}
          />
        )}
      </div>
      <Modal open={linkOpen} onClose={() => setLinkOpen(false)} label={`Link ${who(contact)} to a client`}>
        <div className="p-5">
          <p className="mb-1 text-sm font-medium">Link to a client</p>
          <p className="mb-4 text-xs text-[var(--fg-dim)]">
            Pick the client this number belongs to. Their open tasks and last invoice show in the rail.
          </p>
          <LinkClient
            contact={contact}
            defaultOpen
            onCancel={() => setLinkOpen(false)}
            onLinked={(c) => {
              onLinked(c);
              setLinkOpen(false);
            }}
          />
        </div>
      </Modal>
    </header>
  );
}

/** What a voice note still going out can do: try again, or be taken off the screen. Keyed by its temporary id. */
const pendingActions = new Map<number, { retry: () => void; remove: () => void }>();

function Ticks({ status }: { status: string }) {
  if (status === "failed") return <span className="text-[var(--signal-ink)]">⚠</span>;
  if (status === "sending") return <span className="opacity-60">…</span>;
  if (status === "read") return <span className="text-[var(--link)]">✓✓</span>;
  if (status === "delivered") return <span>✓✓</span>;
  return <span>✓</span>;
}

function Bubble({
  message: m,
  quoted,
  reactions,
  onView,
}: {
  message: InboxMessage;
  quoted: InboxMessage | null;
  reactions: string[];
  onView: (m: InboxMessage) => void;
}) {
  const mine = m.direction === "out";
  const url = m.local?.url ?? (m.media?.available ? admin.inboxMedia(m.id) : null);

  // An internal note is ours, but it never left the building: signal orange,
  // and it says so, so nobody mistakes it for a sent message.
  if (m.type === "note") {
    return (
      <div className="flex justify-end">
        <div className="bub max-w-[85%] rounded-[6px] border border-[color-mix(in_oklab,var(--color-signal)_45%,transparent)] bg-[var(--color-signal-wash)] px-3 py-2 text-sm sm:max-w-[70%]">
          <p className="mb-1 font-mono text-[0.75rem] uppercase tracking-[0.14em] text-[var(--signal-ink)]">
            Internal note · you
          </p>
          <p dir="auto" className="whitespace-pre-wrap break-words">
            <Formatted text={m.body ?? ""} />
          </p>
          <p className="mt-1 text-right text-[0.75rem] tabular-nums text-[var(--fg-faint)]">
            {new Date(m.sent_at).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })} · not sent to client
          </p>
        </div>
      </div>
    );
  }

  // A voice note wears its own pill, so it gets no bubble around it:
  // the pill sits in the thread with just the time under it.
  if (m.type === "audio") {
    return (
      <div className={`flex ${mine ? "justify-end" : "justify-start"}`}>
        <div className="flex max-w-[85%] flex-col sm:max-w-[70%]">
          {quoted && (
            <p className="mb-1 border-l-2 border-[var(--link)] bg-[color-mix(in_oklab,var(--fg)_5%,transparent)] px-2 py-1 text-xs text-[var(--fg-dim)]">
              {(quoted.body ?? TYPE_LABEL[quoted.type] ?? "").slice(0, 120)}
            </p>
          )}
          <div className="relative self-start">
            {url ? (
              <VoicePlayer src={url} mine={mine} />
            ) : (
              <p className="text-xs text-[var(--fg-faint)]">{TYPE_LABEL.audio}</p>
            )}
            {reactions.length > 0 && (
              <span className="absolute -bottom-2.5 left-2 rounded-full border border-[var(--hairline)] bg-[var(--panel)] px-1.5 text-xs">
                {reactions.join("")}
              </span>
            )}
          </div>
          {m.body && (
            <p dir="auto" className="mt-1 whitespace-pre-wrap break-words text-sm">
              <Formatted text={m.body} />
            </p>
          )}
          {m.local && m.status === "sending" && (
            <p className="mt-1 text-xs text-[var(--fg-faint)]">Sending in the background. You can keep working.</p>
          )}
          {m.local && m.status === "failed" && (
            <p className="mt-1 flex flex-wrap items-center gap-x-4 text-xs text-[var(--signal-ink)]">
              <span>{m.error ?? "It was not sent."}</span>
              <button type="button" onClick={() => pendingActions.get(m.id)?.retry()} className="inline-flex min-h-11 items-center font-mono sm:min-h-6 uppercase tracking-[0.1em] text-[var(--link)] hover:underline">
                Retry
              </button>
              <button type="button" onClick={() => pendingActions.get(m.id)?.remove()} className="inline-flex min-h-11 items-center font-mono sm:min-h-6 uppercase tracking-[0.1em] text-[var(--fg-faint)] hover:text-[var(--signal-ink)]">
                Remove
              </button>
            </p>
          )}
          {!m.local && m.error && <p className="mt-1 text-xs text-[var(--signal-ink)]">{m.error}</p>}
          <p
            className={`mt-1 flex items-center gap-1.5 text-[0.75rem] tabular-nums text-[var(--fg-faint)] ${
              mine ? "justify-end" : "justify-start"
            }`}
          >
            {new Date(m.sent_at).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}
            {mine && <Ticks status={m.status} />}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className={`flex ${mine ? "justify-end" : "justify-start"}`}>
      <div
        className={`bub relative max-w-[85%] rounded-[6px] border px-3 py-2 text-sm sm:max-w-[70%] ${
          mine
            ? "border-[color-mix(in_oklab,var(--link)_25%,var(--hairline))] bg-[color-mix(in_oklab,var(--link)_9%,var(--panel))]"
            : "border-[var(--hairline)] bg-[var(--panel)]"
        }`}
      >
        {m.source && SOURCE_LABEL[m.source] && (
          <p className="mb-1 font-mono text-[0.75rem] uppercase tracking-[0.14em] text-[var(--fg-faint)]">
            {SOURCE_LABEL[m.source]}
            {m.type === "template" ? " · template" : ""}
          </p>
        )}

        {quoted && (
          <p className="mb-1.5 border-l-2 border-[var(--link)] bg-[color-mix(in_oklab,var(--fg)_5%,transparent)] px-2 py-1 text-xs text-[var(--fg-dim)]">
            {(quoted.body ?? TYPE_LABEL[quoted.type] ?? "").slice(0, 120)}
          </p>
        )}

        {/* The file, as WhatsApp would show it. */}
        {(m.type === "image" || m.type === "sticker") &&
          (url ? (
            <button type="button" onClick={() => onView(m)} className="block text-left">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={url}
                alt={m.body ?? "Photo"}
                className={`rounded ${m.type === "sticker" ? "max-h-32" : "max-h-72"} max-w-full object-contain`}
              />
            </button>
          ) : (
            <p className="text-xs text-[var(--fg-faint)]">{TYPE_LABEL[m.type]}</p>
          ))}
        {m.type === "audio" &&
          (url ? (
            <VoicePlayer src={url} mine={mine} />
          ) : (
            <p className="text-xs text-[var(--fg-faint)]">{TYPE_LABEL.audio}</p>
          ))}
        {m.type === "video" &&
          (url ? (
            <video controls preload="none" src={url} className="max-h-72 max-w-full rounded" />
          ) : (
            <p className="text-xs text-[var(--fg-faint)]">{TYPE_LABEL.video}</p>
          ))}
        {(m.type === "document" || (m.type === "template" && m.media?.name)) && (
          <DocumentChip
            name={m.media?.name ?? "Document"}
            detail={size(m.media?.size ?? null)}
            url={url}
            onView={url && m.media?.mime === "application/pdf" ? () => onView(m) : undefined}
          />
        )}
        {m.type === "location" && m.extra?.latitude != null && (
          <a
            href={`https://www.google.com/maps?q=${m.extra.latitude},${m.extra.longitude}`}
            target="_blank"
            rel="noreferrer"
            className="text-[var(--link)] hover:underline"
          >
            📍 {m.extra.name || m.extra.address || "Open the location"} ↗
          </a>
        )}
        {m.type === "reaction" && <p className="text-xs text-[var(--fg-dim)]">Reacted {m.body}</p>}
        {m.type === "unsupported" && (
          <p className="text-xs italic text-[var(--fg-faint)]">A kind of message the dashboard cannot show.</p>
        )}

        {m.body && m.type !== "reaction" && m.type !== "location" && (
          <p
            dir="auto"
            className={`whitespace-pre-wrap break-words ${m.type !== "text" && m.type !== "template" && m.type !== "contacts" && m.type !== "button" && m.type !== "interactive" ? "mt-1.5" : ""}`}
          >
            <Formatted text={m.body} />
          </p>
        )}
        {m.type === "location" && m.body && <p className="mt-1 text-xs text-[var(--fg-dim)]">{m.body}</p>}

        {m.error && <p className="mt-1 text-xs text-[var(--signal-ink)]">{m.error}</p>}

        <p className="mt-1 flex items-center justify-end gap-1.5 text-[0.75rem] tabular-nums text-[var(--fg-faint)]">
          {new Date(m.sent_at).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}
          {mine && <Ticks status={m.status} />}
        </p>

        {reactions.length > 0 && (
          <span className="absolute -bottom-2.5 left-2 rounded-full border border-[var(--hairline)] bg-[var(--panel)] px-1.5 text-xs">
            {reactions.join("")}
          </span>
        )}
      </div>
    </div>
  );
}

function DocumentChip({
  name,
  detail,
  url,
  onView,
}: {
  name: string;
  detail: string;
  url: string | null;
  onView?: () => void;
}) {
  const inner = (
    <span className="flex items-center gap-2.5 rounded bg-[color-mix(in_oklab,var(--fg)_6%,transparent)] px-2.5 py-2">
      <span className="font-mono text-[0.75rem] font-bold text-[var(--signal-ink)]">
        {name.split(".").pop()?.slice(0, 4).toUpperCase() || "FILE"}
      </span>
      <span className="min-w-0">
        <span className="block truncate text-xs">{name}</span>
        {detail && <span className="block text-[0.75rem] text-[var(--fg-faint)]">{detail}</span>}
      </span>
      {url && (
        <span className="ml-auto font-mono text-[0.75rem] uppercase tracking-[0.1em] text-[var(--link)]">
          {onView ? "Preview" : "↓"}
        </span>
      )}
    </span>
  );
  if (onView)
    return (
      <button type="button" onClick={onView} className="block w-full text-left hover:opacity-90">
        {inner}
      </button>
    );
  return url ? (
    <a href={url} className="block hover:opacity-90">
      {inner}
    </a>
  ) : (
    <span className="block">{inner}</span>
  );
}

/** What a browser can record that is closest to what WhatsApp takes. */
function recorderType(): string {
  // Opus first: the server re-encodes it to ogg/opus. mp4 is last, only for Safari.
  const options = ["audio/webm;codecs=opus", "audio/ogg;codecs=opus", "audio/webm", "audio/mp4"];
  return options.find((t) => typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported(t)) ?? "";
}

const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

function Composer({
  contact,
  onLink,
  quick,
  onQuickChanged,
  onPending,
  onDiscard,
  onSent,
}: {
  contact: InboxContact;
  /** Opens "Link to a client" for a number nobody knows yet. */
  onLink: () => void;
  quick: QuickReply[];
  onQuickChanged: () => void;
  onPending: (m: InboxMessage) => void;
  onDiscard: (id: number) => void;
  onSent: (sent: InboxMessage[]) => void;
}) {
  const user = useAdminUser();
  const [mode, setMode] = useState<"reply" | "note">("reply");
  const [text, setText] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [managing, setManaging] = useState(false);
  const [rec, setRec] = useState<{ seconds: number } | null>(null);
  const [voiceUrl, setVoiceUrl] = useState<string | null>(null);
  const toast = useToast();
  const picker = useRef<HTMLInputElement>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);
  const cancelled = useRef(false);
  const live = useRef(contact.id);
  live.current = contact.id;
  const [now, setNow] = useState(() => Date.now());

  // The countdown moves on its own.
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(t);
  }, []);

  // The recording timer.
  useEffect(() => {
    if (!rec) return;
    const t = window.setInterval(() => setRec((r) => (r ? { seconds: r.seconds + 1 } : r)), 1000);
    return () => window.clearInterval(t);
  }, [rec !== null]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => () => recorder.current?.stream.getTracks().forEach((t) => t.stop()), []);

  const open = !!contact.reply_until && new Date(contact.reply_until).getTime() > now;

  // Typing "/" shows the saved answers that match what follows it.
  const slash = mode === "reply" ? /^\/([a-z0-9_-]*)$/i.exec(text) : null;
  const matches = slash ? quick.filter((r) => r.shortcut.startsWith(slash[1].toLowerCase())) : [];

  const isVoice = !!file && file.type.startsWith("audio/");

  function attach(f: File | null) {
    if (voiceUrl) URL.revokeObjectURL(voiceUrl);
    setVoiceUrl(f && f.type.startsWith("audio/") ? URL.createObjectURL(f) : null);
    setFile(f);
  }

  async function startRecording() {
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      toast.error(null, "This browser cannot record. Attach an audio file instead.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const type = recorderType();
      const r = new MediaRecorder(stream, type ? { mimeType: type } : undefined);
      chunks.current = [];
      cancelled.current = false;
      r.ondataavailable = (e) => e.data.size && chunks.current.push(e.data);
      r.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        setRec(null);
        if (cancelled.current || !chunks.current.length) return;
        const mime = (r.mimeType || type || "audio/webm").split(";")[0];
        const ext = mime.includes("ogg") ? "ogg" : mime.includes("mp4") ? "m4a" : "webm";
        attach(new File(chunks.current, `voice-note.${ext}`, { type: mime }));
      };
      recorder.current = r;
      r.start();
      setRec({ seconds: 0 });
    } catch {
      toast.error(null, "The microphone is blocked. Allow it in the browser, or attach an audio file.");
    }
  }

  function stopRecording(keep: boolean) {
    cancelled.current = !keep;
    recorder.current?.stop();
  }

  /** The words as a bubble, marked as still going. Plain files still wait for the server; a voice note goes out in the background (sendVoice). */
  const pending = (body: string, type: "text" | "note" | "audio"): InboxMessage => ({
    id: -Date.now(),
    wamid: null,
    direction: "out",
    type,
    body,
    media: null,
    extra: null,
    status: "sending",
    error: null,
    context_wamid: null,
    source: type === "note" ? null : "reply",
    document_id: null,
    sent_at: new Date().toISOString(),
  });

  /**
   * A voice note goes on screen at once, playable from the recording itself,
   * and the upload, the conversion and the send finish behind it. The box is
   * free again. If it fails, the note stays with Retry and Remove.
   */
  function sendVoice(f: File, url: string) {
    const contactId = contact.id;
    const temp: InboxMessage = {
      ...pending("", "audio"),
      media: { available: true, mime: f.type, name: f.name, size: f.size },
      local: { url },
    };
    const here = () => live.current === contactId;
    const run = async () => {
      if (here()) onPending({ ...temp, status: "sending", error: null });
      try {
        const sent = await admin.inboxReply(contactId, "", f);
        pendingActions.delete(temp.id);
        URL.revokeObjectURL(url);
        if (here()) {
          onDiscard(temp.id);
          onSent(sent);
        }
      } catch (e) {
        const why = e instanceof Error && e.message && !/fetch|network/i.test(e.message) ? e.message : "It was not sent. Check the connection.";
        if (here()) onPending({ ...temp, status: "failed", error: why });
        else toast.error(e, "A voice note was not sent.");
      }
    };
    pendingActions.set(temp.id, {
      retry: () => void run(),
      remove: () => {
        pendingActions.delete(temp.id);
        URL.revokeObjectURL(url);
        onDiscard(temp.id);
      },
    });
    // The recording moves into the thread; the box lets go of it without freeing its URL.
    setFile(null);
    setVoiceUrl(null);
    void run();
  }

  async function send() {
    if (busy || (!text.trim() && !file)) return;
    if (file && isVoice && voiceUrl) {
      sendVoice(file, voiceUrl);
      return;
    }
    const words = isVoice ? "" : text.trim();
    // Plain text shows at once and the box is free again; the send finishes behind it.
    const quickPath = !file && !!words;
    const temp = quickPath ? pending(words, "text") : null;
    if (temp) {
      onPending(temp);
      setText("");
    } else {
      setBusy(true);
    }
    try {
      const sent = await admin.inboxReply(contact.id, words, file);
      if (temp) onDiscard(temp.id);
      else {
        setText("");
        attach(null);
      }
      onSent(sent);
    } catch (e) {
      // What was typed goes back in the box, to send again.
      if (temp) {
        onDiscard(temp.id);
        setText(words);
      }
      toast.error(e, "It was not sent.");
    } finally {
      if (!temp) setBusy(false);
    }
  }

  async function addNote() {
    if (busy || !text.trim()) return;
    const words = text.trim();
    const temp = pending(words, "note");
    onPending(temp);
    setText("");
    try {
      const sent = await admin.inboxNote(contact.id, words);
      onDiscard(temp.id);
      onSent(sent);
    } catch (e) {
      onDiscard(temp.id);
      setText(words);
      toast.error(e, "The note was not saved.");
    }
  }

  const seg = (on: boolean) =>
    `rounded-[5px] px-2.5 py-1 font-mono text-[0.75rem] uppercase tracking-[0.12em] ${
      on ? "bg-[var(--fg)] text-[var(--ground)]" : "text-[var(--fg-faint)] hover:text-[var(--fg)]"
    }`;

  return (
    <div className="relative border-t border-[var(--hairline)] bg-[var(--panel)] px-3 py-2.5">
      {matches.length > 0 && (
        <div className="absolute bottom-full left-3 mb-1 w-[min(26rem,calc(100%-2rem))] overflow-hidden rounded-[6px] border border-[var(--hairline)] bg-[var(--panel)]">
          <p className="bg-[var(--color-ink-wash)] px-3 py-1.5 font-mono text-[0.75rem] uppercase tracking-[0.14em] text-[var(--fg-faint)]">
            Saved replies · ↑↓ choose · Enter inserts · Esc closes
          </p>
          {matches.map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => setText(r.body)}
              className="flex w-full gap-3 border-t border-[var(--hairline)] px-3 py-2 text-left text-sm hover:bg-[color-mix(in_oklab,var(--link)_8%,transparent)]"
            >
              <span className="flex-none font-mono text-[0.75rem] text-[var(--link)]">/{r.shortcut}</span>
              <span className="truncate text-[var(--fg-dim)]">{r.body}</span>
            </button>
          ))}
        </div>
      )}

      <div className="mb-2 flex items-center justify-between gap-2">
        <div className="flex gap-0.5 rounded-[6px] border border-[var(--hairline)] p-0.5" role="tablist" aria-label="Reply or note">
          <button type="button" role="tab" aria-selected={mode === "reply"} onClick={() => setMode("reply")} className={seg(mode === "reply")}>
            Reply
          </button>
          <button type="button" role="tab" aria-selected={mode === "note"} onClick={() => setMode("note")} className={seg(mode === "note")}>
            Note
          </button>
        </div>
        <span className="font-mono text-[0.75rem] uppercase tracking-[0.1em] tabular-nums text-[var(--fg-faint)]">
          {mode === "note" ? (
            <span className="text-[var(--signal-ink)]">Not sent to the client</span>
          ) : open ? (
            <span className="text-[#177a52]">Reply window open · {left(contact.reply_until!, now)}</span>
          ) : (
            "Reply window closed"
          )}
        </span>
      </div>

      {mode === "reply" && !open ? (
        <div className="py-1">
          <p className="text-sm text-[var(--fg-dim)]">
            They have not written in the last 24 hours, so WhatsApp only takes a ready message from you.
            Typing opens again as soon as they write.
          </p>
          <div className="mt-2.5 flex flex-wrap gap-2">
            {contact.client ? (
              <>
                {can(user, "money.manage") && (
                  <Link href={`/admin/clients/${contact.client.id}?tab=money`} className="btn-primary min-h-11 md:min-h-9">
                    Send an invoice or a reminder
                  </Link>
                )}
                {can(user, "logins.reveal") && (
                  <Link href={`/admin/clients/${contact.client.id}?tab=logins`} className="btn-secondary min-h-11 md:min-h-9">
                    Send logins
                  </Link>
                )}
              </>
            ) : (
              <button type="button" onClick={onLink} className="btn-primary">
                Link to a client to send an invoice
              </button>
            )}
            <button type="button" onClick={() => setMode("note")} className="btn-secondary">
              Write a note
            </button>
          </div>
        </div>
      ) : (
        <>
          {file && mode === "reply" && (
            <div className="mb-2 flex flex-wrap items-center gap-3 text-xs">
              {isVoice && voiceUrl ? (
                <>
                  <span className="font-mono text-[0.75rem] uppercase tracking-[0.12em] text-[var(--fg-faint)]">Voice note</span>
                  <VoicePlayer src={voiceUrl} mine />
                </>
              ) : (
                <span className="truncate">{file.name}</span>
              )}
              <span className="text-[var(--fg-faint)]">{size(file.size)}</span>
              <button type="button" onClick={() => attach(null)} className="text-[var(--fg-faint)] hover:text-[var(--signal-ink)]">
                {isVoice ? "Discard" : "Remove"}
              </button>
            </div>
          )}

          {rec && mode === "reply" ? (
            <div className="flex items-center gap-3">
              <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-[var(--color-signal)]" />
              <span className="font-mono text-sm tabular-nums">{clock(rec.seconds)}</span>
              <span className="text-xs text-[var(--fg-faint)]">Recording…</span>
              <button
                type="button"
                onClick={() => stopRecording(false)}
                className="ml-auto rounded-[6px] border border-[var(--hairline)] px-3 py-3 font-mono text-[0.75rem] uppercase tracking-[0.12em] hover:border-[var(--fg)] sm:py-2"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => stopRecording(true)}
                className="btn-primary py-3 sm:py-2"
              >
                Stop
              </button>
            </div>
          ) : (
            <div className="flex items-end gap-2">
              {mode === "reply" && (
                <>
                  <button
                    type="button"
                    onClick={() => picker.current?.click()}
                    aria-label="Attach a file"
                    title="Attach a file"
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[6px] border border-[var(--hairline)] text-sm hover:border-[var(--fg)] sm:h-10 sm:w-10"
                  >
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>
                  </button>
                  <button
                    type="button"
                    onClick={() => setManaging(true)}
                    aria-label="Saved replies"
                    title="Saved replies: type / in the box"
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[6px] border border-[var(--hairline)] font-mono text-sm hover:border-[var(--fg)] sm:h-10 sm:w-10"
                  >
                    /
                  </button>
                  <input
                    ref={picker}
                    type="file"
                    hidden
                    accept=".pdf,.jpg,.jpeg,.png,.webp,.doc,.docx,.xls,.xlsx,.zip,.ogg,.opus,.mp3,.m4a,.aac,.amr,audio/*"
                    onChange={(e) => {
                      attach(e.target.files?.[0] ?? null);
                      e.target.value = "";
                    }}
                  />
                </>
              )}
              <textarea
                dir="auto"
                rows={1}
                maxLength={4096}
                disabled={isVoice}
                className="admin-input max-h-40 min-h-[2.75rem] flex-1 resize-y text-base disabled:opacity-50 sm:min-h-[2.5rem] sm:text-[0.9rem]"
                placeholder={
                  mode === "note"
                    ? "Internal note, never sent"
                    : isVoice
                      ? "A voice note goes without text"
                      : "Write a reply…"
                }
                aria-label={mode === "note" ? "Internal note" : "Reply"}
                value={text}
                onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    if (mode === "note") addNote();
                    else if (matches.length === 1 && slash) setText(matches[0].body);
                    else send();
                  }
                }}
              />
              {mode === "reply" && !text.trim() && !file ? (
                <button
                  type="button"
                  onClick={startRecording}
                  aria-label="Record a voice note"
                  title="Record a voice note"
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[6px] border border-[var(--hairline)] text-sm hover:border-[var(--fg)] sm:h-10 sm:w-10"
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0014 0M12 18v3"/></svg>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={mode === "note" ? addNote : send}
                  disabled={busy || (!text.trim() && !file)}
                  className="btn-primary h-11 shrink-0 sm:h-10"
                >
                  {busy ? (mode === "note" ? "Saving…" : "Sending…") : mode === "note" ? "Add note" : "Send"}
                </button>
              )}
            </div>
          )}
          <p className="mt-1.5 font-mono text-[0.75rem] uppercase tracking-[0.1em] text-[var(--fg-faint)]">
            {mode === "note" ? "Enter adds · only the team sees it" : "Enter sends · Shift+Enter new line · / saved replies"}
          </p>
        </>
      )}

      <QuickReplyManager open={managing} onClose={() => setManaging(false)} items={quick} onChanged={onQuickChanged} />
    </div>
  );
}

function QuickReplyManager({
  open,
  onClose,
  items,
  onChanged,
}: {
  open: boolean;
  onClose: () => void;
  items: QuickReply[];
  onChanged: () => void;
}) {
  const [shortcut, setShortcut] = useState("");
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const toast = useToast();

  async function add() {
    setBusy(true);
    try {
      await admin.saveQuickReply(shortcut.trim().replace(/^\//, "").toLowerCase(), body.trim());
      setShortcut("");
      setBody("");
      onChanged();
    } catch (e) {
      toast.error(e, "It was not saved.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open={open} onClose={onClose} label="Quick replies" guard>
      <div className="w-[min(34rem,calc(100vw-3rem))] p-5">
        <p className="font-mono text-[0.75rem] uppercase tracking-[0.14em] text-[var(--fg-faint)]">Quick replies</p>
        <p className="mt-1 text-sm text-[var(--fg-dim)]">Type / in the reply box and pick one. Saved for everyone on the team.</p>
        <ul className="mt-4 divide-y divide-[var(--hairline)] border border-[var(--hairline)]">
          {items.length === 0 && <li className="px-3 py-3 text-sm text-[var(--fg-faint)]">None yet.</li>}
          {items.map((r) => (
            <li key={r.id} className="flex items-start gap-3 px-3 py-2.5">
              <span className="flex-none pt-0.5 font-mono text-[0.75rem] text-[var(--link)]">/{r.shortcut}</span>
              <span className="min-w-0 flex-1 text-sm text-[var(--fg-dim)]">{r.body}</span>
              <button
                type="button"
                onClick={() => admin.removeQuickReply(r.id).then(onChanged)}
                className="flex-none text-xs text-[var(--fg-faint)] hover:text-[var(--signal-ink)]"
              >
                Delete
              </button>
            </li>
          ))}
        </ul>
        <div className="mt-4 grid gap-2">
          <input
            className="admin-input"
            placeholder="Shortcut, like prices"
            aria-label="Shortcut"
            maxLength={32}
            value={shortcut}
            onChange={(e) => setShortcut(e.target.value)}
          />
          <textarea
            dir="auto"
            className="admin-input min-h-20"
            placeholder="The answer"
            aria-label="The answer"
            maxLength={1000}
            value={body}
            onChange={(e) => setBody(e.target.value)}
          />
        </div>
        <div className="mt-4 flex items-center justify-between">
          <span className="font-mono text-[0.75rem] uppercase tracking-[0.12em] text-[var(--fg-faint)]">Esc closes</span>
          <button
            type="button"
            onClick={add}
            disabled={busy || !shortcut.trim() || !body.trim()}
            className="btn-primary"
          >
            Save
          </button>
        </div>
      </div>
    </Modal>
  );
}

/** The right column: who this person is, and what is going on with them. */
/** Upload the conversation's picture; WhatsApp shares no profile photo. */
function AvatarUpload({ contact, onChanged }: { contact: InboxContact; onChanged: (c: InboxContact) => void }) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [busy, setBusy] = useState(false);

  async function upload(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    try {
      onChanged(await admin.inboxAvatar(contact.id, file));
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  return (
    <span className="flex items-center gap-2">
      <Avatar c={contact} size="h-6 w-6" />
      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="hidden"
        aria-label="Conversation photo"
        onChange={(e) => void upload(e.target.files?.[0])}
      />
      <button
        type="button"
        disabled={busy}
        onClick={() => inputRef.current?.click()}
        className="text-xs text-[var(--link)] hover:underline disabled:opacity-50"
      >
        {busy ? "Uploading…" : contact.avatar_url ? "Change photo" : "Add photo"}
      </button>
    </span>
  );
}

function ClientRail({ contact, onLinked }: { contact: InboxContact | null; onLinked: (c: InboxContact) => void }) {
  const [detail, setDetail] = useState<Client | null>(null);
  const clientId = contact?.client?.id ?? null;

  useEffect(() => {
    setDetail(null);
    if (!clientId) return;
    let live = true;
    admin.client(clientId).then(
      (c) => live && setDetail(c),
      () => {},
    );
    return () => {
      live = false;
    };
  }, [clientId]);

  const heading = "px-5 pb-1.5 pt-4 font-mono text-[0.75rem] uppercase tracking-[0.16em] text-[var(--fg-faint)]";
  const label = "font-mono text-[0.75rem] uppercase tracking-[0.1em] text-[var(--fg-faint)]";

  let openTasks: number | null = null;
  let lastInvoice: string | null = null;
  if (detail) {
    openTasks = (detail.engagements ?? []).reduce(
      (n, e) => n + (e.tasks ?? []).filter((t) => t.status !== "done").length,
      0,
    );
    const invoices = (detail.documents ?? [])
      .filter((d) => d.type === "invoice" && d.number)
      .sort((a, b) => (b.issue_date ?? "").localeCompare(a.issue_date ?? ""));
    lastInvoice = invoices[0]?.number ?? null;
  }

  return (
    <aside className="hidden min-h-0 min-w-0 overflow-y-auto border-l border-[var(--hairline)] lg:block">
      {!contact ? (
        <p className="px-5 py-8 text-sm text-[var(--fg-faint)]">Open a conversation to see who it is.</p>
      ) : contact.is_self ? (
        <p className="px-5 py-8 text-sm text-[var(--fg-faint)]">The agency&apos;s own number. Reminders land here.</p>
      ) : (
        <>
          <p className={heading}>Client</p>
          <div className="grid gap-2 px-5 pb-4 text-sm">
            <div className="flex items-baseline justify-between gap-3">
              <span className={label}>Linked to</span>
              {contact.client ? (
                <Link href={`/admin/clients/${contact.client.id}`} className="flex items-center gap-2 text-right font-medium text-[var(--link)] hover:underline">
                  <ClientMark id={contact.client.id} name={contact.client.name} />
                  {contact.client.name}
                </Link>
              ) : (
                <span className="text-[var(--fg-faint)]">Not linked</span>
              )}
            </div>
            <div className="flex items-baseline justify-between gap-3">
              <span className={label}>Phone</span>
              <span className="tabular-nums">+{contact.wa_id}</span>
            </div>
            {contact.name && (
              <div className="flex items-baseline justify-between gap-3">
                <span className={label}>On WhatsApp</span>
                <span className="truncate text-right">{contact.name}</span>
              </div>
            )}
            <div className="flex items-center justify-between gap-3">
              <span className={label}>Photo</span>
              <AvatarUpload contact={contact} onChanged={onLinked} />
            </div>
            <div className="pt-1">
              <LinkClient contact={contact} onLinked={onLinked} />
            </div>
          </div>

          {contact.client && (
            <>
              <p className={`${heading} border-t border-[var(--hairline)]`}>Context</p>
              <div className="grid gap-2 px-5 pb-4 text-sm">
                <div className="flex items-baseline justify-between gap-3">
                  <span className={label}>Open tasks</span>
                  <span className="tabular-nums">{openTasks ?? "…"}</span>
                </div>
                <div className="flex items-baseline justify-between gap-3">
                  <span className={label}>Last invoice</span>
                  <span className="tabular-nums">{lastInvoice ?? "—"}</span>
                </div>
                <div className="flex items-baseline justify-between gap-3">
                  <span className={label}>Site</span>
                  {detail?.website ? (
                    <a
                      href={`https://${detail.website.replace(/^https?:\/\//, "")}`}
                      target="_blank"
                      rel="noreferrer"
                      className="truncate text-[var(--link)] hover:underline"
                    >
                      {detail.website.replace(/^https?:\/\//, "")} ↗
                    </a>
                  ) : (
                    <span className="text-[var(--fg-faint)]">{detail ? "—" : "…"}</span>
                  )}
                </div>
              </div>

              <p className={`${heading} border-t border-[var(--hairline)]`}>Notes</p>
              <p className="px-5 pb-5 text-sm text-[var(--fg-dim)]">
                {detail ? detail.notes?.trim() || "No notes yet." : "…"}
              </p>
            </>
          )}
        </>
      )}
    </aside>
  );
}

/* Loading: the shape of the page, not a spinner. */
function InboxSkeleton() {
  return (
    <div className="-mx-4 -my-8 flex h-[calc(100dvh-3.5rem)] min-h-[30rem] flex-col overflow-x-clip md:-mx-8 md:-my-10 md:h-dvh lg:-mx-12" aria-busy="true">
      <div className="grid min-h-0 flex-1 border-b border-[var(--hairline)] bg-[var(--panel)] lg:grid-cols-[20rem_minmax(0,1fr)_17rem]">
        <aside className="flex min-h-0 min-w-0 flex-col border-[var(--hairline)] lg:border-r">
          <div className="px-4 pt-3.5">
            <Block className="h-4 w-16" />
          </div>
          <div className="px-3 pt-2.5">
            <Block className="h-8 w-full" />
          </div>
          <div className="flex gap-1.5 px-3 pb-2.5 pt-2">
            {["w-12", "w-16", "w-20", "w-14", "w-20", "w-12", "w-12"].map((w, i) => (
              <Block key={i} className={`h-6 shrink-0 ${w}`} />
            ))}
          </div>
          <div className="min-h-0 flex-1 border-t border-[var(--hairline)]">
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="flex items-start gap-2.5 border-b border-[var(--hairline)] px-3.5 py-3">
                <Block className="h-9 w-9 flex-none" />
                <div className="min-w-0 flex-1">
                  <Block className="h-3 w-2/5" />
                  <Block className="mt-2 h-2.5 w-4/5" />
                  <Block className="mt-2 h-2 w-1/4" />
                </div>
              </div>
            ))}
          </div>
        </aside>
        <section className="hidden min-h-0 min-w-0 flex-col lg:flex">
          <div className="border-b border-[var(--hairline)] px-3 py-2.5">
            <Block className="h-9 w-64" />
          </div>
          <ThreadSkeleton />
        </section>
        <aside className="hidden border-l border-[var(--hairline)] lg:block">
          <div className="px-5 pt-4">
            <Block className="h-2.5 w-16" />
            <Block className="mt-4 h-3 w-full" />
            <Block className="mt-3 h-3 w-full" />
            <Block className="mt-3 h-3 w-2/3" />
          </div>
        </aside>
      </div>
    </div>
  );
}

function ThreadSkeleton() {
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-3 px-4 py-4" aria-busy="true">
      <Block className="h-10 w-3/5 rounded-[6px]" />
      <Block className="h-10 w-2/5 self-end rounded-[6px]" />
      <Block className="h-16 w-1/2 rounded-[6px]" />
      <Block className="h-10 w-1/3 self-end rounded-[6px]" />
      <Block className="h-10 w-2/5 rounded-[6px]" />
    </div>
  );
}
