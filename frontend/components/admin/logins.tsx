"use client";

import { useMemo, useRef, useState } from "react";

import { useAdminUser } from "@/app/admin/(panel)/layout";
import { useConfirm } from "@/components/admin/confirm";
import { Field } from "@/components/admin/fields";
import { Icon, PANEL, PANEL_HEAD, ROW, RowChevron } from "@/components/admin/client-parts";
import { Modal, ModalFoot } from "@/components/admin/modal";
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
 *
 * A login opens as a dialog, never as an expanding row: the list stays the
 * list. Handing logins over is its own dialog too, started from "Send to
 * client" — there is nothing to tick in the everyday view.
 */
const ACT =
  "btn-secondary";
const ACT_PRIMARY =
  "btn-primary";

type Channel = "pdf" | "email" | "whatsapp";

export function Logins({ client, signalNew }: { client: Client; signalNew?: number }) {
  const user = useAdminUser();
  const mayReveal = can(user, "logins.reveal");
  const mayManage = can(user, "logins.manage");
  const [rows, setRows] = useState<Credential[]>(client.credentials ?? []);
  const [open, setOpen] = useState<number | "new" | null>(null);
  const [sendOpen, setSendOpen] = useState(false);
  const toast = useToast();

  /* The page's "+ Login" quick action bumps this after switching tabs. */
  const [seenSignal, setSeenSignal] = useState(0);
  if (signalNew && signalNew !== seenSignal) {
    setSeenSignal(signalNew);
    setOpen("new");
  }

  const works = useMemo(() => client.engagements ?? [], [client.engagements]);
  const workTitle = (id: number | null) => works.find((w) => w.id === id)?.title ?? null;

  /*
   * Search, behind the ⌕ in the header: for the client with thirty logins.
   * Applied in the browser — the list is already here (without secrets), so
   * a search is instant and costs no request.
   */
  const [searching, setSearching] = useState(false);
  const [query, setQuery] = useState("");
  const [workFilter, setWorkFilter] = useState<"all" | number>("all");
  const searchRef = useRef<HTMLInputElement>(null);

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return rows
      .filter((r) => {
        if (workFilter !== "all" && r.engagement_id !== workFilter) return false;
        if (!needle) return true;
        return [r.label, r.url ?? "", r.username ?? "", workTitle(r.engagement_id) ?? ""].some(
          (field) => field.toLowerCase().includes(needle),
        );
      })
      .sort((a, b) => a.label.localeCompare(b.label));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, works, query, workFilter]);

  const clearSearch = () => {
    setQuery("");
    setWorkFilter("all");
  };

  const openedRow = typeof open === "number" ? (rows.find((r) => r.id === open) ?? null) : null;

  return (
    // Passwords and usernames: the writing assistant stays out of here.
    <section aria-label="Logins" data-ai="off" className={PANEL}>
      {rows.length > 0 && (
        <header className={PANEL_HEAD}>
          <h2 className="panel-title">Logins</h2>
          <div className="flex items-center gap-2">
            {rows.length > 1 && (
              <button
                type="button"
                aria-expanded={searching}
                onClick={() => {
                  if (searching) clearSearch();
                  setSearching(!searching);
                  if (!searching) setTimeout(() => searchRef.current?.focus(), 0);
                }}
                className="btn-secondary gap-1.5 px-3 py-1 text-[0.8125rem]"
              >
                <Icon name="search" className="size-3.5" />
                {searching ? "Close search" : "Search"}
              </button>
            )}
            {mayReveal && (
              <button
                type="button"
                onClick={() => setSendOpen(true)}
                className="btn-secondary gap-1.5 px-3 py-1 text-[0.8125rem]"
              >
                <Icon name="send" className="size-3.5" />
                Send to client
              </button>
            )}
          </div>
        </header>
      )}

      {searching && (
        <div className="flex flex-wrap items-center gap-3 border-b border-[var(--hairline)] px-4 py-3 text-xs sm:px-5">
          <input
            ref={searchRef}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search name, address, username, work…"
            aria-label="Search logins"
            className="admin-input !w-auto min-w-[14rem] flex-1"
          />
          {works.length > 0 && (
            <select
              value={String(workFilter)}
              onChange={(e) => {
                const v = e.target.value;
                setWorkFilter(v === "all" ? "all" : Number(v));
              }}
              aria-label="Filter by work"
              className="admin-input !w-auto"
            >
              <option value="all">All work</option>
              {works.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.title}
                </option>
              ))}
            </select>
          )}
          {(query.trim() !== "" || workFilter !== "all") && (
            <button
              type="button"
              onClick={clearSearch}
              className="text-[var(--fg-faint)] hover:text-[var(--fg)]"
            >
              Clear
            </button>
          )}
        </div>
      )}

      {rows.length === 0 ? (
        <div className="flex flex-col items-center px-5 py-12 text-center">
          <span className="grid size-11 place-items-center rounded-full bg-[var(--color-jx-wash)] text-[var(--link)]">
            <Icon name="login" className="size-5" />
          </span>
          <p className="mt-3 text-sm font-medium">No logins yet</p>
          <p className="mt-1 max-w-[44ch] text-sm text-[var(--fg-dim)]">
            Hosting, website, booking platform, social accounts. Never bank or payment logins.
          </p>
          {mayManage && (
            <button type="button" onClick={() => setOpen("new")} className="btn-primary mt-4">
              Add the first login
            </button>
          )}
        </div>
      ) : (
        <ul>
          {visible.length === 0 && (
            <li className="px-5 py-8 text-sm text-[var(--fg-faint)]">
              No login matches this search.{" "}
              <button type="button" onClick={clearSearch} className="text-[var(--link)] hover:underline">
                Clear
              </button>
            </li>
          )}
          {visible.map((row) => (
            <li key={row.id} className="border-t border-[var(--hairline)] first:border-t-0">
              <LoginRow
                credential={row}
                mayReveal={mayReveal}
                work={workTitle(row.engagement_id)}
                onOpen={() => setOpen(row.id)}
              />
            </li>
          ))}
        </ul>
      )}

      {rows.length > 0 && (
        <p className="border-t border-[var(--hairline)] bg-[var(--ground)] px-4 py-2.5 text-xs text-[var(--fg-faint)] sm:px-5">
          Passwords are encrypted, and shown one at a time.
        </p>
      )}

      {/* One login at a time. */}
      <Modal
        open={openedRow !== null}
        onClose={() => setOpen(null)}
        label={openedRow?.label ?? "Login"}
        guard
      >
        {openedRow && (
          <LoginDialog
            client={client}
            credential={openedRow}
            work={workTitle(openedRow.engagement_id)}
            mayReveal={mayReveal}
            mayManage={mayManage}
            onChanged={(next) => {
              setRows((r) => r.map((x) => (x.id === next.id ? next : x)));
            }}
            onDeleted={async () => {
              await admin.removeCredential(openedRow.id);
              setRows((r) => r.filter((x) => x.id !== openedRow.id));
              setOpen(null);
              toast.success(`“${openedRow.label}” deleted.`);
            }}
          />
        )}
      </Modal>

      {/* Adding one: the form alone, the row and the rest come after saving. */}
      <Modal open={open === "new"} onClose={() => setOpen(null)} label="New login" guard>
        <div>
          <div className="max-h-[calc(100dvh-10rem)] overflow-y-auto px-6 pt-6 pb-4">
            <p className="mb-4 font-mono text-[0.75rem] uppercase tracking-[0.14em] text-[var(--fg-faint)]">
              New login
            </p>
            <LoginEditor
              bare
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
          </div>
          <ModalFoot />
        </div>
      </Modal>

      {/* Handing over. */}
      <Modal
        open={sendOpen}
        onClose={() => setSendOpen(false)}
        label="Send logins to the client"
        guard
      >
        {sendOpen && (
          <SendDialog
            client={client}
            rows={rows}
            onClose={() => setSendOpen(false)}
          />
        )}
      </Modal>
    </section>
  );
}

/**
 * A login in the list: what it is, where, and the two copies that cover
 * nearly every visit. Everything else is one click away, in the dialog.
 */
function LoginRow({
  credential,
  work,
  mayReveal,
  onOpen,
}: {
  credential: Credential;
  work: string | null;
  mayReveal: boolean;
  onOpen: () => void;
}) {
  const [copied, setCopied] = useState<"user" | "secret" | null>(null);
  const toast = useToast();

  /** Copies without showing: most of the time you want to paste, not read. */
  async function copy(what: "user" | "secret") {
    let value = credential.username ?? "";
    if (what === "secret") {
      try {
        value = (await admin.revealCredential(credential.id)).secret;
      } catch (e) {
        toast.error(e, "Could not fetch the password.");
        return;
      }
    }
    try {
      await navigator.clipboard.writeText(value);
      setCopied(what);
      setTimeout(() => setCopied(null), 1500);
    } catch {
      toast.error("The browser would not let me copy. Open the login and copy by hand.");
    }
  }

  return (
    // The name is the button and stretches over the row; the link and the copies sit above it.
    <div className={`relative grid items-center gap-x-6 gap-y-3 xl:grid-cols-[minmax(0,1fr)_minmax(0,13rem)_11rem_0.875rem] ${ROW}`}>
      <div className="flex min-w-0 items-center gap-3">
        <span
          aria-hidden="true"
          className="grid size-9 shrink-0 place-items-center rounded-[6px] bg-[var(--color-ink-wash)] font-mono text-sm font-medium uppercase text-[var(--fg-dim)]"
        >
          {[...credential.label.trim()][0] ?? "?"}
        </span>
        <div className="min-w-0">
          <button
            type="button"
            onClick={onOpen}
            className="block max-w-full truncate text-left text-sm font-medium after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-[var(--color-signal)] max-md:!min-h-0"
          >
            {credential.label}
          </button>
          <p className="mt-0.5 flex min-w-0 flex-wrap gap-x-2 text-xs text-[var(--fg-dim)]">
            {credential.url && (
              <a
                href={credential.url}
                target="_blank"
                rel="noreferrer noopener"
                className="relative z-[1] max-w-full truncate text-[var(--link)] underline-offset-4 hover:underline"
              >
                {credential.url.replace(/^https?:\/\//, "")}
              </a>
            )}
            {work && <span>{work}</span>}
          </p>
        </div>
      </div>

      {/* What you came for: each value is the button that copies it. */}
      <div className="relative z-[1] grid min-w-0 grid-cols-2 gap-2 xl:contents">
        {credential.username ? (
          <CopyValue
            label={`Copy the user of ${credential.label}`}
            copied={copied === "user"}
            onCopy={() => copy("user")}
          >
            {credential.username}
          </CopyValue>
        ) : (
          <span className="self-center text-xs text-[var(--fg-faint)]">No user</span>
        )}
        {!credential.has_secret ? (
          <span className="self-center text-xs text-[var(--signal-ink)]">No password</span>
        ) : mayReveal ? (
          <CopyValue
            label={`Copy the password of ${credential.label}`}
            copied={copied === "secret"}
            onCopy={() => copy("secret")}
          >
            <span className="tracking-[0.15em]">••••••••</span>
          </CopyValue>
        ) : (
          <span className="self-center text-xs text-[var(--fg-faint)]">Password kept</span>
        )}
      </div>
      <RowChevron className="max-xl:hidden" />
    </div>
  );
}

/** A value you mostly want on the clipboard: the whole of it is the button. */
function CopyValue({
  label,
  copied,
  onCopy,
  children,
}: {
  label: string;
  copied: boolean;
  onCopy: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onCopy}
      aria-label={copied ? "Copied" : label}
      title={label}
      className={`relative z-[1] flex min-h-9 w-full min-w-0 items-center justify-between gap-2 rounded-[4px] border bg-[var(--panel)] px-2.5 text-left font-mono text-xs transition-colors ${
        copied
          ? "border-[#2f9163] text-[#1f7a4d]"
          : "border-[var(--hairline)] text-[var(--fg-dim)] hover:border-[var(--link)] hover:text-[var(--fg)]"
      }`}
    >
      <span className="min-w-0 truncate">{copied ? "Copied" : children}</span>
      <Icon name={copied ? "check" : "copy"} className="size-3.5" />
    </button>
  );
}

/**
 * One login, in a dialog: user and password on their own lines, revealed
 * one at a time; Edit swaps the view for the form in place.
 */
function LoginDialog({
  client,
  credential,
  work,
  mayReveal,
  mayManage,
  onChanged,
  onDeleted,
}: {
  client: Client;
  credential: Credential;
  work: string | null;
  mayReveal: boolean;
  mayManage: boolean;
  onChanged: (next: Credential) => void;
  onDeleted: () => Promise<void>;
}) {
  const [editing, setEditing] = useState(false);
  const [secret, setSecret] = useState<string | null>(null);
  const [notes, setNotes] = useState<string | null>(null);
  const [revealing, setRevealing] = useState(false);
  const [copied, setCopied] = useState<"user" | "secret" | null>(null);
  const [busy, setBusy] = useState(false);
  const ask = useConfirm();
  const toast = useToast();

  async function reveal() {
    if (secret !== null) {
      setSecret(null);
      setNotes(null);
      return;
    }
    setRevealing(true);
    try {
      const got = await admin.revealCredential(credential.id);
      setSecret(got.secret);
      setNotes(got.notes);
    } catch (e) {
      toast.error(e, "Could not fetch it.");
    } finally {
      setRevealing(false);
    }
  }

  async function copy(what: "user" | "secret") {
    let value = credential.username ?? "";
    if (what === "secret") {
      try {
        value = secret ?? (await admin.revealCredential(credential.id)).secret;
      } catch (e) {
        toast.error(e, "Could not fetch the password.");
        return;
      }
    }
    try {
      await navigator.clipboard.writeText(value);
      setCopied(what);
      setTimeout(() => setCopied(null), 1500);
    } catch {
      toast.error("The browser would not let me copy. Press Show and copy by hand.");
    }
  }

  async function remove() {
    if (
      !(await ask({
        title: `Delete "${credential.label}"?`,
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
    <div>
      <div className="max-h-[calc(100dvh-10rem)] overflow-y-auto px-6 pt-6 pb-4">
        <p className="font-mono text-[0.75rem] uppercase tracking-[0.14em] text-[var(--fg-faint)]">
          Login{work ? ` · ${work}` : ""}
        </p>

        {editing ? (
          <div className="mt-4">
            <LoginEditor
              bare
              client={client}
              credential={credential}
              value={{
                label: credential.label,
                engagement_id: credential.engagement_id,
                url: credential.url,
                username: credential.username,
              }}
              onCancel={() => setEditing(false)}
              onSave={async (input) => {
                const next = await admin.updateCredential(credential.id, input);
                onChanged(next);
                setEditing(false);
                setSecret(null);
                setNotes(null);
                toast.success(`“${next.label}” saved.`);
              }}
            />
          </div>
        ) : (
          <>
            <h3 className="mt-1 font-display text-xl font-semibold tracking-[-0.01em]">
              {credential.label}
            </h3>
            {credential.url && (
              <p className="mt-1 text-sm">
                <a
                  href={credential.url}
                  target="_blank"
                  rel="noreferrer noopener"
                  className="text-[var(--link)] underline-offset-4 hover:underline"
                >
                  {credential.url.replace(/^https?:\/\//, "")} ↗
                </a>
              </p>
            )}

            <ul className="mt-5 border-t border-[var(--hairline)]">
              <li className="flex items-baseline gap-3 border-b border-[var(--hairline)] py-3">
                <span className="w-20 shrink-0 font-mono text-[0.75rem] uppercase tracking-[0.14em] text-[var(--fg-faint)]">
                  User
                </span>
                <span className="min-w-0 flex-1 break-all text-sm">
                  {credential.username ?? <span className="text-[var(--fg-faint)]">—</span>}
                </span>
                {credential.username && (
                  <button
                    type="button"
                    onClick={() => copy("user")}
                    className="shrink-0 text-xs text-[var(--fg-dim)] hover:text-[var(--fg)]"
                  >
                    {copied === "user" ? "Copied" : "Copy"}
                  </button>
                )}
              </li>
              <li className="flex items-baseline gap-3 border-b border-[var(--hairline)] py-3">
                <span className="w-20 shrink-0 font-mono text-[0.75rem] uppercase tracking-[0.14em] text-[var(--fg-faint)]">
                  Password
                </span>
                <span className="min-w-0 flex-1 break-all font-mono text-sm select-all">
                  {!credential.has_secret ? (
                    <span className="font-sans text-[var(--signal-ink)]">No password stored</span>
                  ) : secret !== null ? (
                    secret || "— none stored —"
                  ) : (
                    "••••••••••"
                  )}
                </span>
                {credential.has_secret && mayReveal && (
                  <span className="flex shrink-0 gap-3">
                    <button
                      type="button"
                      onClick={reveal}
                      disabled={revealing}
                      className="text-xs text-[var(--fg-dim)] hover:text-[var(--fg)] disabled:opacity-40"
                    >
                      {revealing ? "…" : secret !== null ? "Hide" : "Show"}
                    </button>
                    <button
                      type="button"
                      onClick={() => copy("secret")}
                      className="text-xs text-[var(--fg-dim)] hover:text-[var(--fg)]"
                    >
                      {copied === "secret" ? "Copied" : "Copy"}
                    </button>
                  </span>
                )}
              </li>
              <li className="flex items-baseline gap-3 py-3">
                <span className="w-20 shrink-0 font-mono text-[0.75rem] uppercase tracking-[0.14em] text-[var(--fg-faint)]">
                  Notes
                </span>
                <span className="min-w-0 flex-1 text-sm whitespace-pre-wrap">
                  {notes !== null ? (
                    notes || <span className="text-[var(--fg-faint)]">—</span>
                  ) : (
                    <span className="text-xs text-[var(--fg-faint)]">
                      {credential.has_notes ? "Encrypted — shown with the password." : "—"}
                    </span>
                  )}
                </span>
              </li>
            </ul>

            {mayManage && (
              <div className="mt-4 flex flex-wrap items-center gap-2">
                <button type="button" className={ACT_PRIMARY} onClick={() => setEditing(true)}>
                  Edit
                </button>
              </div>
            )}

            {mayManage && (
              <div className="mt-5 flex items-center justify-between gap-3">
                <button
                  type="button"
                  disabled={busy}
                  onClick={remove}
                  className="text-xs text-[var(--fg-faint)] hover:text-[var(--signal-ink)]"
                >
                  Delete this login
                </button>
                <span />
              </div>
            )}
          </>
        )}
      </div>
      <ModalFoot />
    </div>
  );
}

/**
 * Handing logins over: which ones, which way, protected or not. The sheet
 * never sits behind a URL — it downloads, or goes straight to their inbox
 * or chat. When it is protected, its password shows here, once, after it
 * leaves: never in the same message as the file.
 */
function SendDialog({
  client,
  rows,
  onClose,
}: {
  client: Client;
  rows: Credential[];
  onClose: () => void;
}) {
  const sorted = useMemo(() => [...rows].sort((a, b) => a.label.localeCompare(b.label)), [rows]);
  const [checked, setChecked] = useState<Set<number>>(() => new Set(sorted.map((r) => r.id)));
  const [channel, setChannel] = useState<Channel>(
    client.phone ? "whatsapp" : client.email ? "email" : "pdf",
  );
  const [protect, setProtect] = useState(true);
  const [to, setTo] = useState(client.email ?? "");
  const [phone, setPhone] = useState(client.phone ?? "");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [handed, setHanded] = useState<{
    password: string | null;
    sentTo?: string;
    via?: "email" | "whatsapp";
  } | null>(null);
  const toast = useToast();

  const ids = sorted.filter((r) => checked.has(r.id)).map((r) => r.id);
  const count = `${ids.length} ${ids.length === 1 ? "login" : "logins"}`;

  const toggle = (id: number) =>
    setChecked((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  /** Decoded in the browser and saved; the PDF never sits behind a URL. */
  async function downloadSheet() {
    setBusy(true);
    try {
      const sheet = await admin.credentialSheet(client.id, ids, protect);
      const bytes = Uint8Array.from(atob(sheet.pdf), (c) => c.charCodeAt(0));
      const url = URL.createObjectURL(new Blob([bytes], { type: "application/pdf" }));
      const a = document.createElement("a");
      a.href = url;
      a.download = sheet.filename;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
      if (sheet.password) {
        setHanded({ password: sheet.password });
      } else {
        toast.success("The PDF is downloading.", "It has no password.");
        onClose();
      }
    } catch (e) {
      toast.error(e, "Could not make the PDF.");
    } finally {
      setBusy(false);
    }
  }

  async function emailSheet() {
    setBusy(true);
    try {
      const sent = await admin.sendCredentials(
        client.id,
        ids,
        to.trim() || null,
        note.trim() || null,
        protect,
      );
      if (sent.password) {
        setHanded({ password: sent.password, sentTo: sent.sent_to, via: "email" });
      } else {
        toast.success(`Emailed to ${sent.sent_to}.`, "Sent without a password.");
        onClose();
      }
    } catch (e) {
      toast.error(e, "Could not send it.");
    } finally {
      setBusy(false);
    }
  }

  async function whatsappSheet() {
    setBusy(true);
    try {
      const sent = await admin.sendCredentialsWhatsApp(client.id, ids, protect, phone.trim());
      if (sent.password) {
        setHanded({ password: sent.password, sentTo: `+${sent.sent_to}`, via: "whatsapp" });
      } else {
        toast.success(`Sent on WhatsApp to +${sent.sent_to}.`, "Sent without a password.");
        onClose();
      }
    } catch (e) {
      toast.error(e, "Could not send it.");
    } finally {
      setBusy(false);
    }
  }

  const send = channel === "pdf" ? downloadSheet : channel === "email" ? emailSheet : whatsappSheet;
  const sendLabel =
    channel === "pdf" ? "Download PDF" : channel === "email" ? "Send by email" : "Send on WhatsApp";
  const sendDisabled =
    busy ||
    ids.length === 0 ||
    (channel === "email" && !(to.trim() || client.email)) ||
    (channel === "whatsapp" && !phone.trim());

  if (handed) {
    return (
      <div>
        <div className="max-h-[calc(100dvh-10rem)] overflow-y-auto px-6 pt-6 pb-4">
          <Handed bare result={handed} onDone={onClose} />
        </div>
        <ModalFoot />
      </div>
    );
  }

  return (
    <div>
      <div className="max-h-[calc(100dvh-10rem)] overflow-y-auto px-6 pt-6 pb-4">
        <p className="font-mono text-[0.75rem] uppercase tracking-[0.14em] text-[var(--fg-faint)]">
          Send to client
        </p>
        <h3 className="mt-1 font-display text-xl font-semibold tracking-[-0.01em]">{count}</h3>
        <p className="mt-1 text-sm text-[var(--fg-dim)]">
          {protect
            ? "The sheet is protected; the password shows here after it is sent, to give by phone or SMS."
            : "The sheet has no password: anyone who gets it can read it."}
        </p>

        <p className="mt-5 font-mono text-[0.75rem] uppercase tracking-[0.14em] text-[var(--fg-faint)]">
          Which
        </p>
        <ul className="mt-2 border-t border-[var(--hairline)]">
          {sorted.map((r) => (
            <li key={r.id} className="border-b border-[var(--hairline)]">
              <label className="flex cursor-pointer items-center gap-3 py-2.5 text-sm">
                <input
                  type="checkbox"
                  checked={checked.has(r.id)}
                  onChange={() => toggle(r.id)}
                />
                <span className="min-w-0 flex-1 truncate">{r.label}</span>
              </label>
            </li>
          ))}
        </ul>

        <p className="mt-5 font-mono text-[0.75rem] uppercase tracking-[0.14em] text-[var(--fg-faint)]">
          How
        </p>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setChannel("pdf")}
            aria-pressed={channel === "pdf"}
            className={channel === "pdf" ? ACT_PRIMARY : ACT}
          >
            Download PDF
          </button>
          <button
            type="button"
            onClick={() => setChannel("email")}
            aria-pressed={channel === "email"}
            className={channel === "email" ? ACT_PRIMARY : ACT}
          >
            Email
          </button>
          <button
            type="button"
            onClick={() => setChannel("whatsapp")}
            aria-pressed={channel === "whatsapp"}
            className={channel === "whatsapp" ? ACT_PRIMARY : ACT}
          >
            WhatsApp
          </button>
        </div>

        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          {channel === "email" && (
            <Field label="Send to" hint="Their address, or whoever you deal with">
              <input
                type="email"
                className="admin-input"
                value={to}
                placeholder={client.email ?? "name@company.ma"}
                onChange={(e) => setTo(e.target.value)}
              />
            </Field>
          )}
          {channel === "whatsapp" && (
            <Field
              label="Send to"
              hint={client.phone ? "Their number, or whoever you deal with" : "This client has no number on file."}
              group
            >
              <input
                className="admin-input tabular-nums"
                inputMode="tel"
                maxLength={30}
                value={phone}
                aria-label="Number to send to"
                placeholder="0612345678"
                onChange={(e) => setPhone(e.target.value)}
              />
              {(client.phones?.length ?? 0) > 1 && (
                <span className="mt-2 flex flex-wrap gap-2">
                  {client.phones!.map((p) => (
                    <button
                      key={p.id ?? p.number}
                      type="button"
                      aria-pressed={phone === p.number}
                      onClick={() => setPhone(p.number)}
                      className={`min-h-9 rounded-[6px] border px-2 text-xs tabular-nums ${
                        phone === p.number
                          ? "border-[var(--link)] text-[var(--link)]"
                          : "border-[var(--hairline)] text-[var(--fg-dim)] hover:text-[var(--fg)]"
                      }`}
                    >
                      {p.label ? `${p.label} · ` : ""}
                      {p.number}
                    </button>
                  ))}
                </span>
              )}
            </Field>
          )}
          {channel === "email" && (
            <Field label="A line of your own" hint="Optional, added to the email">
              <input
                className="admin-input"
                maxLength={1000}
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
            </Field>
          )}
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2">
          <label className="flex cursor-pointer items-center gap-2 text-xs text-[var(--fg-dim)]">
            <input
              type="checkbox"
              checked={protect}
              onChange={(e) => setProtect(e.target.checked)}
            />
            Protect with a password
          </label>
          <Protection protect={protect} where={channel === "whatsapp" ? "chat" : "email"} />
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className="px-3 py-2 text-sm text-[var(--fg-dim)] hover:text-[var(--fg)]"
          >
            Cancel
          </button>
          <button type="button" onClick={send} disabled={sendDisabled} className={ACT_PRIMARY}>
            {busy ? "Working…" : sendLabel}
          </button>
        </div>
      </div>
      <ModalFoot />
    </div>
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
    <p className="text-xs text-[var(--signal-ink)]">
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
  bare,
}: {
  result: { password: string | null; sentTo?: string; via?: "email" | "whatsapp" };
  onDone: () => void;
  bare?: boolean;
}) {
  const [copied, setCopied] = useState(false);
  const [kept, setKept] = useState(false);

  return (
    <div
      className={bare ? "" : "border-b border-[var(--hairline)] px-5 py-4"}
      role="status"
      // Shown once: leaving before it was copied asks first.
      data-guard={result.password && !kept ? "dirty" : "clean"}
      data-guard-title="Close without copying the password?"
      data-guard-body="It is shown once. Without it the client cannot open the PDF."
    >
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
          <span className="font-mono text-[0.75rem] uppercase tracking-[0.14em] text-[var(--fg-faint)]">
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
                setKept(true);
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
        <p className="mt-2 max-w-[60ch] text-xs text-[var(--signal-ink)]">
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
        className="btn-secondary mt-4"
      >
        I have it, close
      </button>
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
  bare,
}: {
  client: Client;
  credential?: Credential;
  value: CredentialInput;
  onSave: (input: CredentialInput) => Promise<void>;
  onCancel: () => void;
  onDeleted?: () => Promise<void>;
  /** Inside a dialog: no wash, no box of its own. */
  bare?: boolean;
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
    <div className={bare ? "" : "bg-[color-mix(in_oklab,var(--fg)_3%,transparent)] px-5 py-5"}>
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
              className="absolute inset-y-0 right-0 px-3 font-mono text-[0.75rem] uppercase tracking-[0.12em] text-[var(--fg-dim)] hover:text-[var(--fg)]"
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
              className="text-xs text-[var(--fg-dim)] hover:text-[var(--signal-ink)]"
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
            className="btn-primary"
          >
            {busy ? "Saving…" : "Save"}
          </button>
        </div>
      </div>
    </div>
  );
}
