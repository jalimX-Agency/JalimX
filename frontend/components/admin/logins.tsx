"use client";

import { useMemo, useState } from "react";

import { useAdminUser } from "@/app/admin/(panel)/layout";
import { useConfirm } from "@/components/admin/confirm";
import { Field } from "@/components/admin/fields";
import { useToast } from "@/components/admin/toast";
import {
  admin,
  can,
  ApiError,
  type Client,
  type Credential,
  type CredentialInput,
} from "@/lib/admin/client";

/**
 * The logins a client's work needs: their hosting, their CMS, the booking
 * platform, the social accounts.
 *
 * Kept against the client rather than one job, because the hosting for a
 * riad is the same hosting whether this month's work is a rebuild or a
 * retainer. Each one can say which work it belongs to, and most do.
 *
 * Passwords are encrypted in the database and are not in the list at all —
 * the row says that one exists, and asks for it only when you press Show.
 * That keeps every password on the page out of the response, the browser
 * cache and anything watching the network, to draw a row of dots.
 */
type WorkFilter = "all" | "none" | number;
type SecretFilter = "all" | "with" | "without";
type SortOrder = "name" | "recent" | "oldest";

export function Logins({ client, signalNew }: { client: Client; signalNew?: number }) {
  const user = useAdminUser();
  const mayReveal = can(user, "logins.reveal");
  const mayManage = can(user, "logins.manage");
  const [rows, setRows] = useState<Credential[]>(client.credentials ?? []);
  const [open, setOpen] = useState<number | "new" | null>(null);
  const [selected, setSelected] = useState<Set<number>>(new Set());

  /* The page's "+ Login" quick action bumps this after switching tabs. */
  const [seenSignal, setSeenSignal] = useState(0);
  if (signalNew && signalNew !== seenSignal) {
    setSeenSignal(signalNew);
    setOpen("new");
  }
  const [protect, setProtect] = useState(true);
  const [emailing, setEmailing] = useState(false);
  const [to, setTo] = useState(client.email ?? "");
  const [whatsapping, setWhatsapping] = useState(false);
  const [phone, setPhone] = useState(client.phone ?? "");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const [handed, setHanded] = useState<{
    password: string | null;
    sentTo?: string;
    via?: "email" | "whatsapp";
  } | null>(null);
  const ask = useConfirm();

  const works = useMemo(() => client.engagements ?? [], [client.engagements]);
  const ids = rows.filter((r) => selected.has(r.id)).map((r) => r.id);

  /*
   * Filters, for the client with thirty logins across four jobs. Applied in
   * the browser: the list is already here (without secrets), so a search is
   * instant and costs no request.
   */
  const [query, setQuery] = useState("");
  const [workFilter, setWorkFilter] = useState<WorkFilter>("all");
  const [secretFilter, setSecretFilter] = useState<SecretFilter>("all");
  const [sort, setSort] = useState<SortOrder>("name");
  const filtering = query.trim() !== "" || workFilter !== "all" || secretFilter !== "all";

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const titleOf = (id: number | null) => works.find((w) => w.id === id)?.title ?? "";
    const time = (r: Credential) => (r.updated_at ? Date.parse(r.updated_at) : 0);

    return rows
      .filter((r) => {
        if (workFilter === "none" && r.engagement_id !== null) return false;
        if (typeof workFilter === "number" && r.engagement_id !== workFilter) return false;
        if (secretFilter === "with" && !r.has_secret) return false;
        if (secretFilter === "without" && r.has_secret) return false;
        if (!needle) return true;
        return [r.label, r.url ?? "", r.username ?? "", titleOf(r.engagement_id)].some((field) =>
          field.toLowerCase().includes(needle),
        );
      })
      .sort((a, b) =>
        sort === "recent"
          ? time(b) - time(a)
          : sort === "oldest"
            ? time(a) - time(b)
            : a.label.localeCompare(b.label),
      );
  }, [rows, works, query, workFilter, secretFilter, sort]);

  const clearFilters = () => {
    setQuery("");
    setWorkFilter("all");
    setSecretFilter("all");
  };

  // "Select all" means the rows on screen. A selection a filter now hides is
  // still sent, so the header says how many of those there are.
  const all = visible.length > 0 && visible.every((r) => selected.has(r.id));
  const hiddenSelected = ids.filter((id) => !visible.some((r) => r.id === id)).length;

  const toggle = (id: number) =>
    setSelected((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  /** Decoded in the browser and saved; the PDF never sits behind a URL. */
  async function downloadSheet() {
    setBusy(true);
    setHanded(null);
    try {
      const sheet = await admin.credentialSheet(client.id, ids, protect);
      const bytes = Uint8Array.from(atob(sheet.pdf), (c) => c.charCodeAt(0));
      const url = URL.createObjectURL(new Blob([bytes], { type: "application/pdf" }));
      const a = document.createElement("a");
      a.href = url;
      a.download = sheet.filename;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
      if (sheet.password) setHanded({ password: sheet.password });
      toast.success(
        "The PDF is downloading.",
        sheet.password ? "Its password is shown below, once." : "It has no password.",
      );
    } catch (e) {
      toast.error(e, "Could not make the PDF.");
    } finally {
      setBusy(false);
    }
  }

  async function emailSheet() {
    const recipient = to.trim() || client.email || "";
    const count = `${ids.length} ${ids.length === 1 ? "login" : "logins"}`;
    if (
      !(await ask({
        title: `Email ${count} to ${recipient}?`,
        body: protect
          ? [
              "They go as a password-protected PDF.",
              "The password is not in the email. You will see it here, to send by phone or WhatsApp.",
            ]
          : [
              "They go as a PDF with no password: anyone who gets the email can read them.",
              "Tick “Protect with a password” first if that is not what you want.",
            ],
        confirmLabel: "Send",
      }))
    ) {
      return;
    }
    setBusy(true);
    setHanded(null);
    try {
      const sent = await admin.sendCredentials(
        client.id,
        ids,
        to.trim() || null,
        note.trim() || null,
        protect,
      );
      if (sent.password) setHanded({ password: sent.password, sentTo: sent.sent_to, via: "email" });
      toast.success(
        `Emailed to ${sent.sent_to}.`,
        sent.password ? "Now give them the password shown below, by phone or WhatsApp." : "Sent without a password.",
      );
      setEmailing(false);
      setNote("");
    } catch (e) {
      toast.error(e, "Could not send it.");
    } finally {
      setBusy(false);
    }
  }

  async function whatsappSheet() {
    const number = phone.trim();
    const count = `${ids.length} ${ids.length === 1 ? "login" : "logins"}`;
    if (
      !number ||
      !(await ask({
        title: `Send ${count} on WhatsApp to ${number}?`,
        body: protect
          ? [
              "They go as a password-protected PDF.",
              "The password is not in the message. You will see it here — give it by phone or SMS, not in the same WhatsApp chat.",
            ]
          : [
              "They go as a PDF with no password: anyone who sees the chat can read them.",
              "Tick “Protect with a password” first if that is not what you want.",
            ],
        confirmLabel: "Send",
      }))
    ) {
      return;
    }
    setBusy(true);
    setHanded(null);
    try {
      const sent = await admin.sendCredentialsWhatsApp(client.id, ids, protect, number);
      if (sent.password) setHanded({ password: sent.password, sentTo: `+${sent.sent_to}`, via: "whatsapp" });
      toast.success(
        `Sent on WhatsApp to +${sent.sent_to}.`,
        sent.password ? "Now give them the password shown below, by phone or SMS." : "Sent without a password.",
      );
      setWhatsapping(false);
    } catch (e) {
      toast.error(e, "Could not send it.");
    } finally {
      setBusy(false);
    }
  }

  return (
    // Passwords and usernames: the writing assistant stays out of here.
    <section data-ai="off" className="border border-[var(--hairline)] bg-[var(--panel)]">
      <header className="flex flex-wrap items-baseline justify-between gap-3 border-b border-[var(--hairline)] px-5 py-3.5">
        <div className="flex items-center gap-3">
          {rows.length > 0 && mayReveal && (
            <input
              type="checkbox"
              aria-label={filtering ? "Select every login shown" : "Select every login"}
              checked={all}
              onChange={() =>
                setSelected((s) => {
                  const next = new Set(s);
                  for (const r of visible) {
                    if (all) next.delete(r.id);
                    else next.add(r.id);
                  }
                  return next;
                })
              }
            />
          )}
          <h2 className="font-mono text-[0.66rem] uppercase tracking-[0.14em] text-[var(--fg-dim)]">
            {rows.length === 0
              ? "Logins"
              : ids.length > 0
                ? `${ids.length} of ${rows.length} selected${hiddenSelected > 0 ? ` · ${hiddenSelected} hidden by filters` : ""}`
                : filtering
                  ? `${visible.length} of ${rows.length} logins`
                  : `${rows.length} ${rows.length === 1 ? "login" : "logins"}`}
          </h2>
        </div>
        {mayManage && <button
          type="button"
          onClick={() => setOpen(open === "new" ? null : "new")}
          className="font-mono text-[0.66rem] uppercase tracking-[0.12em] text-[var(--link)]"
        >
          {open === "new" ? "Cancel" : "+ Add login"}
        </button>}
      </header>

      {rows.length > 1 && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-3 border-b border-[var(--hairline)] px-5 py-3 text-xs">
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search name, address, username, work…"
            aria-label="Search logins"
            className="min-w-[14rem] flex-1 border border-[var(--hairline)] bg-transparent px-3 py-2 text-sm outline-none placeholder:text-[var(--fg-faint)]"
          />
          {works.length > 0 && (
            <select
              value={String(workFilter)}
              onChange={(e) => {
                const v = e.target.value;
                setWorkFilter(v === "all" || v === "none" ? v : Number(v));
              }}
              aria-label="Filter by work"
              className="border border-[var(--hairline)] bg-transparent px-2 py-2"
            >
              <option value="all">All work</option>
              {works.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.title}
                </option>
              ))}
              <option value="none">Not tied to a work</option>
            </select>
          )}
          <select
            value={secretFilter}
            onChange={(e) => setSecretFilter(e.target.value as SecretFilter)}
            aria-label="Filter by password"
            className="border border-[var(--hairline)] bg-transparent px-2 py-2"
          >
            <option value="all">Any password</option>
            <option value="with">With a password</option>
            <option value="without">Missing a password</option>
          </select>
          <select
            value={sort}
            onChange={(e) => setSort(e.target.value as SortOrder)}
            aria-label="Sort logins"
            className="border border-[var(--hairline)] bg-transparent px-2 py-2"
          >
            <option value="name">Name A–Z</option>
            <option value="recent">Recently changed</option>
            <option value="oldest">Not changed longest</option>
          </select>
          {filtering && (
            <button
              type="button"
              onClick={clearFilters}
              className="text-[var(--fg-faint)] hover:text-[var(--fg)]"
            >
              Clear filters
            </button>
          )}
        </div>
      )}

      {/* Handing logins over. Only shown once something is chosen, so the
          everyday view stays a plain list. */}
      {ids.length > 0 && (
        <div className="border-b border-[var(--hairline)] bg-[color-mix(in_oklab,var(--fg)_3%,transparent)] px-5 py-4">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
            <button
              type="button"
              onClick={downloadSheet}
              disabled={busy}
              className="bg-[var(--fg)] px-4 py-2 font-mono text-[0.66rem] uppercase tracking-[0.12em] text-[var(--ground)] disabled:opacity-35"
            >
              {busy && !emailing && !whatsapping ? "Making it…" : "Download PDF"}
            </button>
            <label className="flex cursor-pointer items-center gap-2 text-xs text-[var(--fg-dim)]">
              <input
                type="checkbox"
                checked={protect}
                onChange={(e) => setProtect(e.target.checked)}
              />
              Protect with a password
              <span className="text-[var(--fg-faint)]">(download, email and WhatsApp)</span>
            </label>
            <button
              type="button"
              onClick={() => {
                setEmailing((v) => !v);
                setWhatsapping(false);
              }}
              disabled={busy}
              className="border border-[var(--hairline)] px-4 py-2 font-mono text-[0.66rem] uppercase tracking-[0.12em] disabled:opacity-35"
            >
              {emailing ? "Close" : "Email to client"}
            </button>
            <button
              type="button"
              onClick={() => {
                setWhatsapping((v) => !v);
                setEmailing(false);
              }}
              disabled={busy}
              className="border border-[var(--hairline)] px-4 py-2 font-mono text-[0.66rem] uppercase tracking-[0.12em] disabled:opacity-35"
            >
              {whatsapping ? "Close" : "WhatsApp to client"}
            </button>
            <button
              type="button"
              onClick={() => {
                setSelected(new Set());
                setEmailing(false);
                setWhatsapping(false);
              }}
              className="text-xs text-[var(--fg-faint)] hover:text-[var(--fg)]"
            >
              Clear selection
            </button>
          </div>

          {emailing && (
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <Field label="Send to" hint="Their address, or whoever you deal with">
                <input
                  type="email"
                  className="admin-input"
                  value={to}
                  placeholder={client.email ?? "name@company.ma"}
                  onChange={(e) => setTo(e.target.value)}
                />
              </Field>
              <Field label="A line of your own" hint="Optional, added to the email">
                <input
                  className="admin-input"
                  maxLength={1000}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                />
              </Field>
              <div className="flex flex-wrap items-center gap-4 sm:col-span-2">
                <button
                  type="button"
                  onClick={emailSheet}
                  disabled={busy || !(to.trim() || client.email)}
                  className="bg-[var(--fg)] px-4 py-2 font-mono text-[0.66rem] uppercase tracking-[0.12em] text-[var(--ground)] disabled:opacity-35"
                >
                  {busy ? "Sending…" : "Send"}
                </button>
                <Protection protect={protect} where="email" />
              </div>
            </div>
          )}

          {whatsapping && (
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <Field
                label="Send to"
                hint={client.phone ? "Their number, or whoever you deal with" : "This client has no number on file."}
              >
                <input
                  className="admin-input tabular-nums"
                  inputMode="tel"
                  maxLength={30}
                  value={phone}
                  placeholder="0612345678"
                  onChange={(e) => setPhone(e.target.value)}
                />
              </Field>
              <div className="flex flex-wrap items-center gap-4 sm:col-span-2">
                <button
                  type="button"
                  onClick={whatsappSheet}
                  disabled={busy || !phone.trim()}
                  className="bg-[var(--fg)] px-4 py-2 font-mono text-[0.66rem] uppercase tracking-[0.12em] text-[var(--ground)] disabled:opacity-35"
                >
                  {busy ? "Sending…" : "Send"}
                </button>
                <Protection protect={protect} where="chat" />
              </div>
            </div>
          )}
        </div>
      )}

      {handed && <Handed result={handed} onDone={() => setHanded(null)} />}

      {open === "new" && (
        <LoginEditor
          client={client}
          value={{ label: "", engagement_id: null, url: null, username: null, secret: "", notes: "" }}
          onCancel={() => setOpen(null)}
          onSave={async (input) => {
            const created = await admin.createCredential(client.id, input);
            setRows((r) => [...r, created].sort((a, b) => a.label.localeCompare(b.label)));
            setOpen(null);
            toast.success(`“${created.label}” added.`);
          }}
        />
      )}

      {rows.length === 0 && open !== "new" ? (
        <div className="px-5 py-8">
          <p className="max-w-[60ch] text-sm text-[var(--fg-faint)]">
            Hosting, the CMS, the booking platform, the social accounts —
            whatever you have to sign into to do their work. Passwords are
            encrypted, and shown one at a time.
          </p>
          <p className="mt-3 max-w-[60ch] text-xs text-[var(--fg-faint)]">
            Not for anything that moves money: keep bank logins and payment
            details out of here.
          </p>
        </div>
      ) : (
        <ul>
          {visible.length === 0 && (
            <li className="px-5 py-8 text-sm text-[var(--fg-faint)]">
              No login matches these filters.{" "}
              <button type="button" onClick={clearFilters} className="text-[var(--link)] hover:underline">
                Clear filters
              </button>
            </li>
          )}
          {visible.map((row) => (
            <li key={row.id} className="border-t border-[var(--hairline)]">
              {open === row.id ? (
                <LoginEditor
                  client={client}
                  credential={row}
                  value={{
                    label: row.label,
                    engagement_id: row.engagement_id,
                    url: row.url,
                    username: row.username,
                  }}
                  onCancel={() => setOpen(null)}
                  onSave={async (input) => {
                    const next = await admin.updateCredential(row.id, input);
                    setRows((r) => r.map((x) => (x.id === row.id ? next : x)));
                    setOpen(null);
                    toast.success(`“${next.label}” saved.`);
                  }}
                  onDeleted={async () => {
                    await admin.removeCredential(row.id);
                    setRows((r) => r.filter((x) => x.id !== row.id));
                    setSelected((s) => {
                      const left = new Set(s);
                      left.delete(row.id);
                      return left;
                    });
                    setOpen(null);
                    toast.success(`“${row.label}” deleted.`);
                  }}
                />
              ) : (
                <div className="flex items-start">
                  {mayReveal && (
                    <input
                      type="checkbox"
                      aria-label={`Select ${row.label}`}
                      className="mt-[1.15rem] ml-5 shrink-0"
                      checked={selected.has(row.id)}
                      onChange={() => toggle(row.id)}
                    />
                  )}
                  <div className="min-w-0 flex-1">
                    <LoginRow
                      credential={row}
                      mayReveal={mayReveal}
                      mayManage={mayManage}
                      showUpdated={sort !== "name"}
                      work={works.find((w) => w.id === row.engagement_id)?.title ?? null}
                      onEdit={() => setOpen(row.id)}
                    />
                  </div>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** Under the Send button: what the choice above means for this way out. */
function Protection({ protect, where }: { protect: boolean; where: "email" | "chat" }) {
  return protect ? (
    <p className="text-xs text-[var(--fg-faint)]">
      🔒 Sent protected. The password stays here —{" "}
      {where === "email" ? "never in the email." : "give it another way, never in the same chat."}
    </p>
  ) : (
    <p className="text-xs text-[var(--color-signal)]">
      Sent without a password — anyone who sees the {where} can open it.
    </p>
  );
}

/**
 * The password that did not go with the file.
 *
 * Shown once. Closing it does not bring it back: a new PDF means a new
 * password, which is the point.
 */
function Handed({
  result,
  onDone,
}: {
  result: { password: string | null; sentTo?: string; via?: "email" | "whatsapp" };
  onDone: () => void;
}) {
  const [copied, setCopied] = useState(false);

  return (
    <div className="border-b border-[var(--hairline)] px-5 py-4" role="status">
      <p className="text-sm">
        {result.sentTo ? (
          <>
            Sent to <strong>{result.sentTo}</strong>.
          </>
        ) : (
          "The PDF is downloading."
        )}
      </p>
      {result.password && (
        <div className="mt-3 flex flex-wrap items-center gap-4">
          <span className="font-mono text-[0.6rem] uppercase tracking-[0.14em] text-[var(--fg-faint)]">
            PDF password
          </span>
          <span className="select-all border border-[var(--hairline)] bg-[var(--panel)] px-3 py-1.5 font-mono text-base tracking-wider">
            {result.password}
          </span>
          <button
            type="button"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(result.password ?? "");
                setCopied(true);
                setTimeout(() => setCopied(false), 1500);
              } catch {
                // The value is selectable, so copying by hand still works.
              }
            }}
            className="text-xs text-[var(--fg-dim)] hover:text-[var(--fg)]"
          >
            {copied ? "Copied" : "Copy"}
          </button>
        </div>
      )}
      {result.password && (
        <p className="mt-2 max-w-[60ch] text-xs text-[var(--color-signal)]">
          {result.via === "whatsapp"
            ? "Give this by phone or SMS, not in the same WhatsApp chat. It is shown once."
            : result.sentTo
              ? "Send this by phone or WhatsApp, not by email. It is shown once."
              : "Keep it apart from the file. It is shown once."}
        </p>
      )}
      <button
        type="button"
        onClick={onDone}
        className="mt-3 text-xs text-[var(--fg-faint)] hover:text-[var(--fg)]"
      >
        Done
      </button>
    </div>
  );
}

function LoginRow({
  credential,
  work,
  showUpdated,
  mayReveal = true,
  mayManage = true,
  onEdit,
}: {
  credential: Credential;
  work: string | null;
  mayReveal?: boolean;
  mayManage?: boolean;
  /** When sorted by date, the date is what the order means. */
  showUpdated?: boolean;
  onEdit: () => void;
}) {
  const [secret, setSecret] = useState<string | null>(null);
  const [notes, setNotes] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState<"user" | "secret" | null>(null);
  const toast = useToast();

  async function reveal() {
    if (secret !== null) {
      setSecret(null);
      setNotes(null);
      return;
    }
    setBusy(true);
    try {
      const got = await admin.revealCredential(credential.id);
      setSecret(got.secret);
      setNotes(got.notes);
    } catch (e) {
      toast.error(e, "Could not fetch it.");
    } finally {
      setBusy(false);
    }
  }

  /** Copies without showing: most of the time you want to paste, not read. */
  async function copy(what: "user" | "secret") {
    try {
      const value =
        what === "user"
          ? (credential.username ?? "")
          : (secret ?? (await admin.revealCredential(credential.id)).secret);
      await navigator.clipboard.writeText(value);
      setCopied(what);
      setTimeout(() => setCopied(null), 1500);
    } catch {
      toast.error("The browser would not let me copy. Press Show and copy by hand.");
    }
  }

  return (
    <div className="px-5 py-4">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2">
        <div className="min-w-0">
          <p className="text-sm font-medium">
            {credential.label}
            {work && <span className="font-normal text-[var(--fg-faint)]"> · {work}</span>}
          </p>
          <p className="mt-1 flex flex-wrap items-baseline gap-x-3 text-xs text-[var(--fg-faint)]">
            {credential.url && (
              <a
                href={credential.url}
                target="_blank"
                rel="noreferrer noopener"
                className="text-[var(--link)] underline-offset-4 hover:underline"
              >
                {credential.url.replace(/^https?:\/\//, "")} ↗
              </a>
            )}
            {credential.username && <span>{credential.username}</span>}
            {!credential.has_secret && (
              <span className="text-[var(--color-signal)]">No password</span>
            )}
            {showUpdated && credential.updated_at && (
              <span>
                Changed{" "}
                {new Date(credential.updated_at).toLocaleDateString("en-GB", {
                  day: "numeric",
                  month: "short",
                  year: "numeric",
                })}
              </span>
            )}
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-4 text-xs">
          {credential.username && (
            <button
              type="button"
              onClick={() => copy("user")}
              className="text-[var(--fg-dim)] hover:text-[var(--fg)]"
            >
              {copied === "user" ? "Copied" : "Copy user"}
            </button>
          )}
          {credential.has_secret && mayReveal && (
            <>
              <button
                type="button"
                onClick={() => copy("secret")}
                className="text-[var(--fg-dim)] hover:text-[var(--fg)]"
              >
                {copied === "secret" ? "Copied" : "Copy password"}
              </button>
              <button
                type="button"
                onClick={reveal}
                disabled={busy}
                className="text-[var(--fg-dim)] hover:text-[var(--fg)] disabled:opacity-40"
              >
                {busy ? "…" : secret !== null ? "Hide" : "Show"}
              </button>
            </>
          )}
          {mayManage && (
            <button
              type="button"
              onClick={onEdit}
              className="text-[var(--fg-dim)] hover:text-[var(--fg)]"
            >
              Edit
            </button>
          )}
        </div>
      </div>

      {secret !== null && (
        <div className="mt-3 border border-[var(--hairline)] bg-[color-mix(in_oklab,var(--fg)_3%,transparent)] px-4 py-3">
          <p className="font-mono text-sm break-all select-all">{secret || "— none stored —"}</p>
          {notes && (
            <p className="mt-2 text-xs whitespace-pre-wrap text-[var(--fg-dim)]">{notes}</p>
          )}
        </div>
      )}

    </div>
  );
}

function LoginEditor({
  client,
  credential,
  value,
  onSave,
  onCancel,
  onDeleted,
}: {
  client: Client;
  credential?: Credential;
  value: CredentialInput;
  onSave: (input: CredentialInput) => Promise<void>;
  onCancel: () => void;
  onDeleted?: () => Promise<void>;
}) {
  const [input, setInput] = useState<CredentialInput>(value);
  const [secret, setSecret] = useState("");
  const [notes, setNotes] = useState("");
  const [touchedSecret, setTouchedSecret] = useState(!credential);
  /* Typed in the open by default: a password you cannot read is a password
     you mistype, and nobody is reading over your shoulder here. */
  const [showSecret, setShowSecret] = useState(true);
  const ask = useConfirm();
  const [touchedNotes, setTouchedNotes] = useState(!credential);
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [busy, setBusy] = useState(false);
  const toast = useToast();

  const err = (key: string) => errors[key]?.[0];
  const works = client.engagements ?? [];

  async function submit() {
    setBusy(true);
    setErrors({});
    try {
      /*
       * The password is sent only when it was typed. Sending an empty
       * field on every save would wipe the stored one each time the label
       * was corrected.
       */
      await onSave({
        ...input,
        ...(touchedSecret ? { secret: secret || null } : {}),
        ...(touchedNotes ? { notes: notes || null } : {}),
      });
    } catch (e) {
      if (e instanceof ApiError && e.status === 422) setErrors(e.errors);
      toast.error(e, "Saving failed.");
      setBusy(false);
    }
  }

  async function remove() {
    if (!onDeleted) return;
    if (
      !(await ask({
        title: `Delete "${input.label || "this login"}"?`,
        body: "The stored password goes with it, and cannot be recovered from here.",
        confirmLabel: "Delete",
        tone: "danger",
      }))
    ) {
      return;
    }
    setBusy(true);
    try {
      await onDeleted();
    } catch (e) {
      toast.error(e, "Could not delete it.");
      setBusy(false);
    }
  }

  return (
    <div className="bg-[color-mix(in_oklab,var(--fg)_3%,transparent)] px-5 py-5">
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="What is it" hint="Hosting, WordPress, Instagram…" error={err("label")}>
          <input
            className="admin-input"
            maxLength={120}
            value={input.label}
            aria-invalid={!!err("label")}
            onChange={(e) => setInput((i) => ({ ...i, label: e.target.value }))}
          />
        </Field>

        {works.length > 0 && (
          <Field label="For which work" hint="Optional" error={err("engagement_id")}>
            <select
              className="admin-input"
              value={input.engagement_id ?? ""}
              onChange={(e) =>
                setInput((i) => ({
                  ...i,
                  engagement_id: e.target.value === "" ? null : Number(e.target.value),
                }))
              }
            >
              <option value="">Not tied to one</option>
              {works.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.title}
                </option>
              ))}
            </select>
          </Field>
        )}

        <Field label="Where you sign in" error={err("url")}>
          <input
            className="admin-input"
            maxLength={190}
            placeholder="https://"
            value={input.url ?? ""}
            onChange={(e) => setInput((i) => ({ ...i, url: e.target.value.trim() || null }))}
          />
        </Field>

        <Field label="User" error={err("username")}>
          <input
            className="admin-input"
            maxLength={190}
            autoComplete="off"
            value={input.username ?? ""}
            onChange={(e) => setInput((i) => ({ ...i, username: e.target.value || null }))}
          />
        </Field>

        <Field
          label="Password"
          hint={
            credential
              ? "Leave empty to keep the one already stored"
              : "Encrypted before it is written down"
          }
          error={err("secret")}
        >
          <span className="relative block">
            <input
              type={showSecret ? "text" : "password"}
              className="admin-input pr-16 font-mono"
              maxLength={500}
              autoComplete="new-password"
              spellCheck={false}
              value={secret}
              onChange={(e) => {
                setSecret(e.target.value);
                setTouchedSecret(true);
              }}
            />
            <button
              type="button"
              onClick={() => setShowSecret((v) => !v)}
              className="absolute inset-y-0 right-0 px-3 font-mono text-[0.6rem] uppercase tracking-[0.12em] text-[var(--fg-dim)] hover:text-[var(--fg)]"
            >
              {showSecret ? "Hide" : "Show"}
            </button>
          </span>
        </Field>

        <Field
          label="Notes"
          hint={
            credential
              ? "Leave empty to keep what is there. Encrypted too."
              : "Recovery email, which account, anything else. Encrypted too."
          }
          error={err("notes")}
        >
          <textarea
            rows={2}
            maxLength={2000}
            className="admin-input resize-y leading-relaxed"
            value={notes}
            onChange={(e) => {
              setNotes(e.target.value);
              setTouchedNotes(true);
            }}
          />
        </Field>
      </div>

      <div className="mt-5 flex flex-wrap items-center justify-end gap-3">
        <div className="flex items-center gap-4">
          {onDeleted && (
            <button
              type="button"
              onClick={remove}
              disabled={busy}
              className="text-xs text-[var(--fg-dim)] hover:text-[var(--color-signal)]"
            >
              Delete
            </button>
          )}
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            className="px-3 py-2 text-sm text-[var(--fg-dim)] hover:text-[var(--fg)]"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={submit}
            disabled={busy || !input.label.trim()}
            className="bg-[var(--fg)] px-4 py-2 font-mono text-[0.66rem] uppercase tracking-[0.12em] text-[var(--ground)] disabled:opacity-35"
          >
            {busy ? "Saving…" : "Save"}
          </button>
        </div>
      </div>
    </div>
  );
}
