"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { useInboxPulse } from "@/components/admin/inbox-pulse";
import { Modal } from "@/components/admin/modal";
import { PageSkeleton, RowsSkeleton } from "@/components/admin/skeleton";
import { useToast } from "@/components/admin/toast";
import {
  admin,
  isSignedOut,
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
 * so this is the one place its messages are read and answered. The list
 * and the open conversation refresh by themselves every few seconds; a
 * reply is allowed for 24 hours after the person last wrote, which is
 * WhatsApp's rule, not ours.
 */


const who = (c: InboxContact) =>
  c.is_self ? "You — reminders" : (c.client?.name ?? c.name ?? `+${c.wa_id}`);

const TYPE_LABEL: Record<string, string> = {
  image: "📷 Photo",
  video: "🎬 Video",
  audio: "Voice message",
  document: "Document",
  sticker: "Sticker",
  location: "📍 Location",
  contacts: "👤 Contact",
  reaction: "Reaction",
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

type Filter = "all" | "unread" | "follow" | "clients" | "unlinked";

export default function InboxPage() {
  const [contacts, setContacts] = useState<InboxContact[] | null>(null);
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

  const toggleFollow = async (c: InboxContact) => {
    const next = await admin.inboxFollowUp(c.id, !c.follow_up);
    setContacts((list) => list?.map((x) => (x.id === c.id ? { ...x, follow_up: next.follow_up } : x)) ?? list);
  };

  if (error && !contacts) {
    return (
      <p role="alert" className="text-sm text-[var(--color-signal)]">
        {error}
      </p>
    );
  }

  if (!contacts) {
    return (
      <PageSkeleton>
        <RowsSkeleton rows={6} />
      </PageSkeleton>
    );
  }

  const people = contacts.filter((c) => !c.is_self);
  const system = contacts.filter((c) => c.is_self);
  const counts = {
    all: people.length,
    unread: people.filter((c) => c.unread > 0).length,
    follow: people.filter((c) => c.follow_up).length,
    clients: people.filter((c) => c.client).length,
    unlinked: people.filter((c) => !c.client).length,
  };
  const shown = people.filter(
    (c) =>
      filter === "all" ||
      (filter === "unread" && c.unread > 0) ||
      (filter === "follow" && c.follow_up) ||
      (filter === "clients" && c.client) ||
      (filter === "unlinked" && !c.client),
  );
  const current = contacts.find((c) => c.id === openId) ?? null;
  const searching = q.trim().length >= 2;

  const TABS: { key: Filter; label: string; hot?: boolean }[] = [
    { key: "all", label: "All" },
    { key: "unread", label: "Unread", hot: true },
    { key: "follow", label: "Follow up", hot: true },
    { key: "clients", label: "Clients" },
    { key: "unlinked", label: "Not linked" },
  ];

  return (
    <div className="flex h-[calc(100dvh-5.5rem)] min-h-[30rem] w-full flex-col">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-mono text-[0.62rem] uppercase tracking-[0.16em] text-[var(--fg-faint)]">Inbox · WhatsApp</p>
          <h1 className="mt-1 font-display text-3xl font-semibold tracking-tight">Inbox</h1>
        </div>
        <p className="font-mono text-[0.6rem] uppercase tracking-[0.1em] text-[var(--fg-faint)]">Refreshes by itself</p>
      </div>

      <div className={`mt-5 flex flex-wrap items-center justify-between gap-3 border-b border-[var(--hairline)] ${openId ? "hidden lg:flex" : ""}`}>
        <nav aria-label="Filter conversations" className="flex overflow-x-auto">
          {TABS.map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => {
                setFilter(t.key);
                setQ("");
              }}
              className={`whitespace-nowrap border-b-2 px-3.5 py-2.5 text-sm ${
                filter === t.key && !searching
                  ? "border-[var(--link)] text-[var(--fg)]"
                  : "border-transparent text-[var(--fg-dim)] hover:text-[var(--fg)]"
              }`}
            >
              {t.label}
              <span
                className={`ml-1.5 font-mono text-[0.62rem] ${t.hot && counts[t.key] ? "font-medium text-[var(--link)]" : "text-[var(--fg-faint)]"}`}
              >
                {counts[t.key]}
              </span>
            </button>
          ))}
        </nav>
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search every message…"
          aria-label="Search every message"
          className="admin-input mb-2 w-full max-w-xs py-1.5 text-sm"
        />
      </div>

      <div className="mt-4 grid min-h-0 flex-1 border border-[var(--hairline)] bg-[var(--panel)] lg:grid-cols-[21rem_1fr]">
        {/* The list. On a phone it gives way to the open conversation. */}
        <aside className={`min-h-0 overflow-y-auto border-[var(--hairline)] lg:border-r ${openId ? "hidden lg:block" : ""}`}>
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
              <ul>
                {shown.map((c) => (
                  <ConversationRow key={c.id} c={c} active={c.id === openId} onOpen={() => choose(c.id)} />
                ))}
              </ul>
              {filter === "all" && system.length > 0 && (
                <>
                  <p className="border-b border-[var(--hairline)] px-4 pb-1.5 pt-4 font-mono text-[0.58rem] uppercase tracking-[0.16em] text-[var(--fg-faint)]">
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
        </aside>

        <section className={`min-h-0 ${openId ? "flex" : "hidden lg:flex"} flex-col`}>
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
            />
          ) : (
            <div className="m-auto px-6 text-center">
              <p className="text-sm text-[var(--fg-faint)]">Choose a conversation.</p>
              <p className="mt-2 font-mono text-[0.58rem] uppercase tracking-[0.12em] text-[var(--fg-faint)]">
                {counts.unread} unread · {counts.follow} to follow up
              </p>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

function ConversationRow({
  c,
  active,
  onOpen,
  system,
}: {
  c: InboxContact;
  active: boolean;
  onOpen: () => void;
  system?: boolean;
}) {
  const open = !!c.reply_until && new Date(c.reply_until).getTime() > Date.now();
  return (
    <li>
      <button
        type="button"
        onClick={onOpen}
        className={`block w-full border-b border-[var(--hairline)] px-4 py-3 text-left ${
          active
            ? "bg-[color-mix(in_oklab,var(--link)_9%,transparent)]"
            : system
              ? "bg-[var(--color-ink-wash)] hover:bg-[color-mix(in_oklab,var(--fg)_4%,var(--color-ink-wash))]"
              : "hover:bg-[color-mix(in_oklab,var(--fg)_3%,transparent)]"
        }`}
      >
        <span className="flex items-baseline justify-between gap-2">
          <span className={`truncate text-sm ${c.unread ? "font-semibold" : ""}`}>
            {who(c)}
            {c.follow_up && (
              <span className="ml-1.5 text-[var(--color-signal-dim)]" title="Follow up">
                ⚑
              </span>
            )}
          </span>
          <span className="shrink-0 font-mono text-[0.62rem] tabular-nums text-[var(--fg-faint)]">
            {shortTime(c.last_message_at)}
          </span>
        </span>
        <span className="mt-0.5 flex items-center justify-between gap-2">
          <span className="truncate text-xs text-[var(--fg-dim)]">
            {c.last?.direction === "out" && "You: "}
            {c.last?.body || (c.last ? (TYPE_LABEL[c.last.type] ?? "") : "")}
          </span>
          {c.unread > 0 && (
            <span className="min-w-[1.1rem] shrink-0 rounded-full bg-[var(--link)] px-1.5 text-center font-mono text-[0.58rem] leading-[1.05rem] tabular-nums text-white">
              {c.unread}
            </span>
          )}
        </span>
        {!system && (
          <span className="mt-1.5 flex items-center gap-2">
            {c.client ? (
              <span className="truncate rounded-full bg-[color-mix(in_oklab,var(--link)_10%,transparent)] px-2 py-0.5 font-mono text-[0.56rem] uppercase tracking-[0.08em] text-[var(--link)]">
                {c.client.name}
              </span>
            ) : (
              <span className="rounded-full bg-[var(--color-ink-wash)] px-2 py-0.5 font-mono text-[0.56rem] uppercase tracking-[0.08em] text-[var(--fg-dim)]">
                Not linked
              </span>
            )}
            <span
              className={`font-mono text-[0.56rem] uppercase tracking-[0.1em] ${open ? "text-[#1a8a5d]" : "text-[var(--fg-faint)]"}`}
            >
              {open ? `Open · ${left(c.reply_until!, Date.now()).replace(" left", "")} left` : "Closed"}
            </span>
          </span>
        )}
      </button>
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
      <p className="px-4 pb-2 pt-3 font-mono text-[0.58rem] uppercase tracking-[0.14em] text-[var(--fg-faint)]">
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
                  <span className="shrink-0 font-mono text-[0.58rem] uppercase tabular-nums text-[var(--fg-faint)]">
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
  onFollow: (c: InboxContact) => Promise<void>;
}) {
  const toast = useToast();
  const [viewing, setViewing] = useState<InboxMessage | null>(null);
  const [contact, setContact] = useState<InboxContact | null>(initial);
  const [messages, setMessages] = useState<InboxMessage[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const bottom = useRef<HTMLDivElement>(null);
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
      <p role="alert" className="m-auto px-6 text-sm text-[var(--color-signal)]">
        {error}
      </p>
    );
  }

  return (
    <>
      {contact && (
        <ThreadHeader
          contact={contact}
          onBack={onBack}
          onFollow={() => onFollow(contact).then(() => admin.inboxThread(contactId).then((r) => setContact(r.contact)))}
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
          <p className="text-center text-xs text-[var(--fg-faint)]">Loading…</p>
        ) : (
          <div className="mx-auto flex max-w-3xl flex-col gap-1.5">
            {rows.map(({ m, day }) => {
              return (
                <div key={m.id} data-mid={m.id} className={`group flex flex-col ${m.id === focusId ? "[&_.bub]:ring-2 [&_.bub]:ring-[var(--color-signal)]" : ""}`}>
                  {day && (
                    <p className="my-3 self-center rounded border border-[var(--hairline)] bg-[var(--panel)] px-2.5 py-1 font-mono text-[0.58rem] uppercase tracking-[0.12em] text-[var(--fg-dim)]">
                      {day}
                    </p>
                  )}
                  <Bubble
                    message={m}
                    quoted={m.type !== "reaction" && m.context_wamid ? (byWamid.get(m.context_wamid) ?? null) : null}
                    reactions={m.wamid ? (reactions.get(m.wamid) ?? []) : []}
                    onView={setViewing}
                  />
                  {m.type !== "reaction" && (
                    <p className={`mt-1.5 flex gap-3 font-mono text-[0.56rem] uppercase tracking-[0.12em] opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100 max-sm:opacity-100 ${m.direction === "out" ? "justify-end" : ""}`}>
                      <button type="button" onClick={() => makeTask(m)} className="text-[var(--link)] hover:underline">
                        Make a task
                      </button>
                      {contact && !contact.follow_up && (
                        <button type="button" onClick={() => onFollow(contact).then(() => admin.inboxThread(contactId).then((r) => setContact(r.contact)))} className="text-[var(--link)] hover:underline">
                          ⚑ Follow up
                        </button>
                      )}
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
          quick={quick}
          onQuickChanged={onQuickChanged}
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
              <p className="font-mono text-[0.6rem] uppercase tracking-[0.14em] text-[var(--fg-faint)]">
                {isPdf ? "PDF" : "Image"}
                {message.media?.size ? ` · ${size(message.media.size)}` : ""}
              </p>
              <p className="mt-1 truncate text-sm font-semibold">{message.media?.name ?? "Photo"}</p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="ml-auto flex h-7 w-7 flex-none items-center justify-center rounded-[6px] border border-[var(--hairline)] text-sm text-[var(--fg-dim)] hover:border-[var(--fg)] hover:text-[var(--fg)]"
            >
              ✕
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
            <span className="hidden font-mono text-[0.6rem] uppercase tracking-[0.14em] text-[var(--fg-faint)] sm:inline">
              Esc closes
            </span>
            <div className="ml-auto flex items-center gap-2">
              <a href={url} target="_blank" rel="noreferrer" className="rounded-[6px] border border-[var(--hairline)] px-3.5 py-2 font-mono text-[0.66rem] uppercase tracking-[0.12em] hover:border-[var(--fg)]">
                Open in a tab
              </a>
              <a href={url} download={message.media?.name ?? undefined} className="rounded-[6px] bg-[var(--fg)] px-3.5 py-2 font-mono text-[0.66rem] uppercase tracking-[0.12em] text-[var(--ground)]">
                Download
              </a>
            </div>
          </div>
        </div>
      )}
    </Modal>
  );
}

function ThreadHeader({
  contact,
  onBack,
  onLinked,
  onFollow,
}: {
  contact: InboxContact;
  onBack: () => void;
  onLinked: (c: InboxContact) => void;
  onFollow: () => void;
}) {
  const windowOpen = !!contact.reply_until && new Date(contact.reply_until).getTime() > Date.now();
  const [linking, setLinking] = useState(false);
  const [clients, setClients] = useState<Client[] | null>(null);
  const [busy, setBusy] = useState(false);

  async function startLinking() {
    setLinking(true);
    if (!clients) {
      try {
        setClients(await admin.clients());
      } catch {
        setClients([]);
      }
    }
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

  return (
    <header className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-[var(--hairline)] px-4 py-3">
      <button
        type="button"
        onClick={onBack}
        aria-label="Back to the list"
        className="text-lg text-[var(--fg-dim)] hover:text-[var(--fg)] lg:hidden"
      >
        ←
      </button>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium">{who(contact)}</p>
        <p className="truncate text-xs tabular-nums text-[var(--fg-faint)]">
          +{contact.wa_id}
          {contact.name && contact.name !== who(contact) ? ` · ${contact.name} on WhatsApp` : ""}
        </p>
      </div>
      {!contact.is_self && (
        <div className="hidden text-right sm:block">
          <p className="font-mono text-[0.54rem] uppercase tracking-[0.14em] text-[var(--fg-faint)]">Reply window</p>
          <p className={`mt-0.5 font-mono text-[0.66rem] uppercase ${windowOpen ? "text-[#1a8a5d]" : "text-[var(--fg-faint)]"}`}>
            {windowOpen ? `Open · ${left(contact.reply_until!, Date.now())}` : "Closed"}
          </p>
        </div>
      )}
      {!contact.is_self && (
        <button
          type="button"
          onClick={onFollow}
          className={`rounded-[6px] border px-3 py-1.5 font-mono text-[0.62rem] uppercase tracking-[0.12em] ${
            contact.follow_up
              ? "border-[var(--color-signal)] bg-[var(--color-signal-wash)] text-[var(--color-signal-dim)]"
              : "border-[var(--hairline)] hover:border-[var(--fg)]"
          }`}
        >
          ⚑<span className="hidden sm:inline"> {contact.follow_up ? "Following up · clear" : "Follow up"}</span>
        </button>
      )}
      {!contact.is_self &&
        (linking ? (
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
              onClick={() => setLinking(false)}
              className="text-xs text-[var(--fg-dim)] hover:text-[var(--fg)]"
            >
              Cancel
            </button>
          </div>
        ) : contact.client ? (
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
        ))}
    </header>
  );
}

function Ticks({ status }: { status: string }) {
  if (status === "failed") return <span className="text-[var(--color-signal)]">⚠</span>;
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
  const url = m.media?.available ? admin.inboxMedia(m.id) : null;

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
          <p className="mb-1 font-mono text-[0.56rem] uppercase tracking-[0.14em] text-[var(--fg-faint)]">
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
            <audio controls preload="none" src={url} className="w-64 max-w-full" />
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

        {m.error && <p className="mt-1 text-xs text-[var(--color-signal)]">{m.error}</p>}

        <p className="mt-1 flex items-center justify-end gap-1.5 text-[0.62rem] tabular-nums text-[var(--fg-faint)]">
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
      <span className="font-mono text-[0.6rem] font-bold text-[var(--color-signal)]">
        {name.split(".").pop()?.slice(0, 4).toUpperCase() || "FILE"}
      </span>
      <span className="min-w-0">
        <span className="block truncate text-xs">{name}</span>
        {detail && <span className="block text-[0.65rem] text-[var(--fg-faint)]">{detail}</span>}
      </span>
      {url && (
        <span className="ml-auto font-mono text-[0.56rem] uppercase tracking-[0.1em] text-[var(--link)]">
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
  quick,
  onQuickChanged,
  onSent,
}: {
  contact: InboxContact;
  quick: QuickReply[];
  onQuickChanged: () => void;
  onSent: (sent: InboxMessage[]) => void;
}) {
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
  const slash = /^\/([a-z0-9_-]*)$/i.exec(text);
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

  if (!open) {
    return (
      <p className="border-t border-[var(--hairline)] px-4 py-3 text-xs text-[var(--fg-faint)]">
        Free replies are allowed for 24 hours after they write, and they have not written in that time.
        Until they do, WhatsApp only accepts an approved template — an invoice or logins from their client
        page.
      </p>
    );
  }

  async function send() {
    if (busy || (!text.trim() && !file)) return;
    setBusy(true);
    try {
      const sent = await admin.inboxReply(contact.id, isVoice ? "" : text.trim(), file);
      setText("");
      attach(null);
      onSent(sent);
    } catch (e) {
      // What was typed stays in the box, to send again.
      toast.error(e, "It was not sent.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="relative border-t border-[var(--hairline)] bg-[var(--panel)] px-4 py-3">
      {matches.length > 0 && (
        <div className="absolute bottom-full left-4 mb-1 w-[min(26rem,calc(100%-2rem))] overflow-hidden rounded-[6px] border border-[var(--hairline)] bg-[var(--panel)]">
          <p className="bg-[var(--color-ink-wash)] px-3 py-1.5 font-mono text-[0.56rem] uppercase tracking-[0.14em] text-[var(--fg-faint)]">
            Quick replies
          </p>
          {matches.map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => setText(r.body)}
              className="flex w-full gap-3 border-t border-[var(--hairline)] px-3 py-2 text-left text-sm hover:bg-[color-mix(in_oklab,var(--link)_8%,transparent)]"
            >
              <span className="flex-none font-mono text-[0.66rem] text-[var(--link)]">/{r.shortcut}</span>
              <span className="truncate text-[var(--fg-dim)]">{r.body}</span>
            </button>
          ))}
        </div>
      )}

      {file && (
        <div className="mb-2 flex flex-wrap items-center gap-3 text-xs">
          {isVoice && voiceUrl ? (
            <>
              <span className="font-mono text-[0.58rem] uppercase tracking-[0.12em] text-[var(--fg-faint)]">Voice note</span>
              <audio controls src={voiceUrl} className="h-8 w-60 max-w-full" />
            </>
          ) : (
            <span className="truncate">{file.name}</span>
          )}
          <span className="text-[var(--fg-faint)]">{size(file.size)}</span>
          <button type="button" onClick={() => attach(null)} className="text-[var(--fg-faint)] hover:text-[var(--color-signal)]">
            {isVoice ? "Discard" : "Remove"}
          </button>
        </div>
      )}

      {rec ? (
        <div className="flex items-center gap-3">
          <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-[var(--color-signal)]" />
          <span className="font-mono text-sm tabular-nums">{clock(rec.seconds)}</span>
          <span className="text-xs text-[var(--fg-faint)]">Recording…</span>
          <button
            type="button"
            onClick={() => stopRecording(false)}
            className="ml-auto rounded-[6px] border border-[var(--hairline)] px-3 py-2 font-mono text-[0.66rem] uppercase tracking-[0.12em] hover:border-[var(--fg)]"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => stopRecording(true)}
            className="rounded-[6px] bg-[var(--fg)] px-4 py-2 font-mono text-[0.66rem] uppercase tracking-[0.12em] text-[var(--ground)]"
          >
            Stop
          </button>
        </div>
      ) : (
        <div className="flex items-end gap-2">
          <button
            type="button"
            onClick={() => picker.current?.click()}
            aria-label="Attach a file"
            className="shrink-0 rounded-[6px] border border-[var(--hairline)] px-2.5 py-2 text-sm hover:border-[var(--fg)]"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M21 11.5l-8.5 8.5a5 5 0 01-7-7L14 4.5a3.3 3.3 0 014.7 4.7L10 18a1.7 1.7 0 01-2.4-2.4l7.6-7.6"/></svg>
          </button>
          <button
            type="button"
            onClick={startRecording}
            aria-label="Record a voice note"
            title="Record a voice note"
            className="shrink-0 rounded-[6px] border border-[var(--hairline)] px-2.5 py-2 text-sm hover:border-[var(--fg)]"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0014 0M12 18v3"/></svg>
          </button>
          <button
            type="button"
            onClick={() => setManaging(true)}
            aria-label="Quick replies"
            title="Quick replies: type / in the box"
            className="shrink-0 rounded-[6px] border border-[var(--hairline)] px-3 py-2 font-mono text-sm hover:border-[var(--fg)]"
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
          <textarea
            dir="auto"
            rows={1}
            maxLength={4096}
            disabled={isVoice}
            className="admin-input max-h-40 min-h-[2.4rem] flex-1 resize-y disabled:opacity-50"
            placeholder={isVoice ? "A voice note goes without text" : "Write a reply, or type / for a saved answer"}
            aria-label="Reply"
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                if (matches.length === 1 && slash) setText(matches[0].body);
                else send();
              }
            }}
          />
          <button
            type="button"
            onClick={send}
            disabled={busy || (!text.trim() && !file)}
            className="shrink-0 rounded-[6px] bg-[var(--fg)] px-4 py-2.5 font-mono text-[0.66rem] uppercase tracking-[0.12em] text-[var(--ground)] disabled:opacity-35"
          >
            {busy ? "Sending…" : "Send"}
          </button>
        </div>
      )}
      <p className="mt-1.5 flex flex-wrap justify-between gap-2 font-mono text-[0.56rem] uppercase tracking-[0.1em] text-[var(--fg-faint)]">
        <span>Enter sends · Shift+Enter new line</span>
        <span className="text-[#1a8a5d]">Reply window open · {left(contact.reply_until!, now)}</span>
      </p>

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
    <Modal open={open} onClose={onClose} label="Quick replies">
      <div className="w-[min(34rem,calc(100vw-3rem))] p-5">
        <p className="font-mono text-[0.6rem] uppercase tracking-[0.14em] text-[var(--fg-faint)]">Quick replies</p>
        <p className="mt-1 text-sm text-[var(--fg-dim)]">Type / in the reply box and pick one. Saved for everyone on the team.</p>
        <ul className="mt-4 divide-y divide-[var(--hairline)] border border-[var(--hairline)]">
          {items.length === 0 && <li className="px-3 py-3 text-sm text-[var(--fg-faint)]">None yet.</li>}
          {items.map((r) => (
            <li key={r.id} className="flex items-start gap-3 px-3 py-2.5">
              <span className="flex-none pt-0.5 font-mono text-[0.7rem] text-[var(--link)]">/{r.shortcut}</span>
              <span className="min-w-0 flex-1 text-sm text-[var(--fg-dim)]">{r.body}</span>
              <button
                type="button"
                onClick={() => admin.removeQuickReply(r.id).then(onChanged)}
                className="flex-none text-xs text-[var(--fg-faint)] hover:text-[var(--color-signal)]"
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
          <span className="font-mono text-[0.56rem] uppercase tracking-[0.12em] text-[var(--fg-faint)]">Esc closes</span>
          <button
            type="button"
            onClick={add}
            disabled={busy || !shortcut.trim() || !body.trim()}
            className="rounded-[6px] bg-[var(--fg)] px-4 py-2 font-mono text-[0.66rem] uppercase tracking-[0.12em] text-[var(--ground)] disabled:opacity-35"
          >
            Save
          </button>
        </div>
      </div>
    </Modal>
  );
}
