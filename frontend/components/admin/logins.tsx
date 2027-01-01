"use client";

import { useMemo, useRef, useState } from "react";

import { useAdminUser } from "@/app/admin/(panel)/layout";
import { useConfirm } from "@/components/admin/confirm";
import { Field } from "@/components/admin/fields";
import { COLUMN_HEAD, Icon, PANEL, PANEL_HEAD, ROW, RowChevron } from "@/components/admin/client-parts";
import { chip, DIALOG, DIALOG_BODY, DialogFoot, DialogHead, FieldLabel, Modal, QUIET_HOT } from "@/components/admin/modal";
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
 * list. To hand some over, tick them: a bar rises with "Send to client", and
 * the dialog behind it only asks how. One alone can be sent from its own
 * dialog.
 */
const ACT =
  "btn-secondary";
const ACT_PRIMARY =
  "btn-primary";

/** One value and what can be done with it, in the shape of the field it came from. */
const VALUE_BOX =
  "flex min-h-11 items-center gap-1 rounded-[6px] border border-[var(--hairline)] bg-[var(--ground)] py-1 pl-3 pr-1 text-sm";
const VALUE_ACT =
  "inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-[4px] px-2 text-[0.8125rem] text-[var(--link)] hover:bg-[var(--color-jx-wash)] disabled:opacity-40";

type Channel = "pdf" | "email" | "whatsapp";

export function Logins({ client, signalNew }: { client: Client; signalNew?: number }) {
  const user = useAdminUser();
  const mayReveal = can(user, "logins.reveal");
  const mayManage = can(user, "logins.manage");
  const [rows, setRows] = useState<Credential[]>(client.credentials ?? []);
  const [open, setOpen] = useState<number | "new" | null>(null);
  const [selected, setSelected] = useState<ReadonlySet<number>>(() => new Set());
  /* What the send dialog holds. Its own list: the ticks clear once it is sent, while the dialog still shows the password. */
  const [sending, setSending] = useState<number[] | null>(null);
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
   * Applied in the browser — the list is already here (without secrets), so
   * a search is instant and costs no request.
   */
  const [query, setQuery] = useState("");
  const [workFilter, setWorkFilter] = useState<"all" | number>("all");
  /* Only the work that has logins: any other choice would empty the list. */
  const loginWorks = works.filter((w) => rows.some((r) => r.engagement_id === w.id));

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

  const chosen = rows.filter((r) => selected.has(r.id)).sort((a, b) => a.label.localeCompare(b.label));
  const shownChosen = visible.filter((r) => selected.has(r.id)).length;
  const allShown = visible.length > 0 && shownChosen === visible.length;
  const outOfSight = chosen.length - shownChosen;

  /* Shift and a second tick takes everything between the two. */
  const lastTick = useRef<number | null>(null);
  function tick(id: number, on: boolean, range: boolean) {
    const from = range ? visible.findIndex((r) => r.id === lastTick.current) : -1;
    const at = visible.findIndex((r) => r.id === id);
    const ids = from < 0 ? [id] : visible.slice(Math.min(from, at), Math.max(from, at) + 1).map((r) => r.id);
    lastTick.current = id;
    setSelected((s) => {
      const next = new Set(s);
      for (const i of ids) {
        if (on) next.add(i);
        else next.delete(i);
      }
      return next;
    });
  }

  /** Only what is on screen: a search narrows what "all" means. */
  function tickShown() {
    setSelected((s) => {
      const next = new Set(s);
      for (const r of visible) {
        if (allShown) next.delete(r.id);
        else next.add(r.id);
      }
      return next;
    });
  }

  const openedRow = typeof open === "number" ? (rows.find((r) => r.id === open) ?? null) : null;

  return (
    <>
    {/* Passwords and usernames: the writing assistant stays out of here. */}
    <section aria-label="Logins" data-ai="off" className={PANEL}>
      {rows.length > 0 && (
        <header className={PANEL_HEAD}>
          <h2 className="panel-title">Logins</h2>
          {rows.length > 3 && (
            <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
              {loginWorks.length > 1 && (
                <select
                  value={String(workFilter)}
                  onChange={(e) => setWorkFilter(e.target.value === "all" ? "all" : Number(e.target.value))}
                  aria-label="Filter by work"
                  className="admin-input sm:!w-44"
                >
                  <option value="all">All work</option>
                  {loginWorks.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.title}
                    </option>
                  ))}
                </select>
              )}
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search logins"
                aria-label="Search logins by name, address, user or work"
                className="admin-input sm:!w-56"
              />
            </div>
          )}
        </header>
      )}

      {mayReveal && rows.length > 1 && visible.length > 0 && (
        <div className={`flex items-center ${COLUMN_HEAD} !px-0 !py-0`}>
          <label className="flex min-h-11 cursor-pointer items-center gap-3 pl-4 pr-5 font-sans text-[0.8125rem] normal-case tracking-normal text-[var(--fg-dim)] hover:text-[var(--fg)] sm:pl-5">
            <input
              type="checkbox"
              className="size-4"
              checked={allShown}
              ref={(el) => {
                if (el) el.indeterminate = shownChosen > 0 && !allShown;
              }}
              onChange={tickShown}
            />
            {visible.length < rows.length ? `Select these ${visible.length}` : `Select all ${rows.length}`}
          </label>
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
                selected={selected.has(row.id)}
                onSelect={(on, range) => tick(row.id, on, range)}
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
            onSend={() => {
              setOpen(null);
              setSending([openedRow.id]);
            }}
            onDeleted={async () => {
              await admin.removeCredential(openedRow.id);
              setSelected((s) => new Set([...s].filter((id) => id !== openedRow.id)));
              setRows((r) => r.filter((x) => x.id !== openedRow.id));
              setOpen(null);
              toast.success(`“${openedRow.label}” deleted.`);
            }}
          />
        )}
      </Modal>

      {/* Adding one: the form alone, the row and the rest come after saving. */}
      <Modal open={open === "new"} onClose={() => setOpen(null)} label="New login" guard>
        <div className={DIALOG}>
          <DialogHead icon="login" title="New login" note={client.name} />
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
        </div>
      </Modal>

      {/* Handing over. */}
      <Modal
        open={sending !== null}
        onClose={() => setSending(null)}
        label="Send logins to the client"
        guard
      >
        {sending && (
          <SendDialog
            client={client}
            rows={rows.filter((r) => sending.includes(r.id)).sort((a, b) => a.label.localeCompare(b.label))}
            onDrop={(id) => {
              setSending(sending.filter((x) => x !== id));
              setSelected((s) => new Set([...s].filter((x) => x !== id)));
            }}
            onSent={() => setSelected(new Set())}
            onClose={() => setSending(null)}
          />
        )}
      </Modal>
    </section>

    <p role="status" className="sr-only">
      {chosen.length > 0 ? `${chosen.length} selected` : ""}
    </p>
    {chosen.length > 0 && (
      <>
        {/* Room under the list, so the bar never sits on the last login. */}
        <div aria-hidden="true" className="h-20" />
        <div className="pointer-events-none fixed inset-x-0 bottom-[calc(3.5rem+env(safe-area-inset-bottom)+0.75rem)] z-20 flex justify-center px-3 md:bottom-6 md:left-60 md:px-6">
          <div
            role="group"
            aria-label="Selected logins"
            className="admin-rise pointer-events-auto flex w-full max-w-[38rem] items-center gap-2 rounded-[6px] bg-[var(--fg)] py-2 pl-2 pr-2 text-[var(--ground)] shadow-[0_16px_40px_-12px_rgb(0_0_0/0.5)]"
          >
            <button
              type="button"
              onClick={() => setSelected(new Set())}
              aria-label="Clear the selection"
              title="Clear the selection"
              className="grid size-11 shrink-0 place-items-center rounded-[4px] hover:bg-white/10 md:size-9"
            >
              <Icon name="remove" />
            </button>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium tabular-nums">{chosen.length} selected</p>
              <p className="truncate text-xs opacity-75">
                {outOfSight > 0 ? `${outOfSight} not in this search` : chosen.map((r) => r.label).join(", ")}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setSending(chosen.map((r) => r.id))}
              className="btn-secondary min-h-11 shrink-0 md:min-h-9"
            >
              <Icon name="send" />
              Send to client
            </button>
          </div>
        </div>
      </>
    )}
    </>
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
  selected,
  onSelect,
  onOpen,
}: {
  credential: Credential;
  work: string | null;
  mayReveal: boolean;
  selected: boolean;
  onSelect: (on: boolean, range: boolean) => void;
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
    <div className={`relative flex items-start xl:items-center ${ROW} ${selected ? "bg-[var(--color-jx-wash)]" : ""}`}>
      {mayReveal && (
        // Wider than the box it holds: a near miss ticks, it does not open the login.
        <label className="relative z-[1] -my-3.5 -ml-4 flex min-h-16 shrink-0 cursor-pointer items-center self-stretch pl-4 pr-3 max-xl:items-start max-xl:pt-6 sm:-ml-5 sm:pl-5">
          <input
            type="checkbox"
            className="size-4"
            checked={selected}
            aria-label={`Select ${credential.label}`}
            onChange={(e) => onSelect(e.target.checked, (e.nativeEvent as MouseEvent).shiftKey === true)}
          />
        </label>
      )}
      <div className="grid min-w-0 flex-1 items-center gap-x-6 gap-y-3 xl:grid-cols-[minmax(0,1fr)_minmax(0,13rem)_11rem_0.875rem]">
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
  onSend,
  onDeleted,
}: {
  client: Client;
  credential: Credential;
  work: string | null;
  mayReveal: boolean;
  mayManage: boolean;
  onChanged: (next: Credential) => void;
  onSend: () => void;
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
    <div className={DIALOG}>
      <DialogHead
        icon="login"
        title={credential.label}
        note={
          (credential.url || work) && (
            <>
              {credential.url && (
                <a
                  href={credential.url}
                  target="_blank"
                  rel="noreferrer noopener"
                  className="break-all text-[var(--link)] underline-offset-4 hover:underline"
                >
                  {credential.url.replace(/^https?:\/\//, "")} ↗
                </a>
              )}
              {credential.url && work ? " · " : ""}
              {work}
            </>
          )
        }
      />
        {editing ? (
            <LoginEditor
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
        ) : (
          <>
            <dl className={`${DIALOG_BODY} space-y-4`}>
              <div>
                <dt>
                  <FieldLabel>User</FieldLabel>
                </dt>
                <dd className={`mt-1.5 ${VALUE_BOX}`}>
                  <span className="min-w-0 flex-1 break-all">
                    {credential.username ?? <span className="text-[var(--fg-faint)]">None kept</span>}
                  </span>
                  {credential.username && (
                    <button type="button" onClick={() => copy("user")} className={VALUE_ACT}>
                      <Icon name={copied === "user" ? "check" : "copy"} className="size-3.5" />
                      {copied === "user" ? "Copied" : "Copy"}
                    </button>
                  )}
                </dd>
              </div>
              <div>
                <dt>
                  <FieldLabel>Password</FieldLabel>
                </dt>
                <dd className={`mt-1.5 ${VALUE_BOX}`}>
                  <span className="min-w-0 flex-1 break-all font-mono select-all">
                    {!credential.has_secret ? (
                      <span className="font-sans text-[var(--signal-ink)]">No password stored</span>
                    ) : secret !== null ? (
                      secret || "None stored"
                    ) : (
                      "••••••••••"
                    )}
                  </span>
                  {credential.has_secret && mayReveal && (
                    <>
                      <button type="button" onClick={reveal} disabled={revealing} className={VALUE_ACT}>
                        <Icon name="eye" className="size-3.5" />
                        {revealing ? "…" : secret !== null ? "Hide" : "Show"}
                      </button>
                      <button type="button" onClick={() => copy("secret")} className={VALUE_ACT}>
                        <Icon name={copied === "secret" ? "check" : "copy"} className="size-3.5" />
                        {copied === "secret" ? "Copied" : "Copy"}
                      </button>
                    </>
                  )}
                </dd>
              </div>
              {(credential.has_notes || notes) && (
                <div>
                  <dt>
                    <FieldLabel>Notes</FieldLabel>
                  </dt>
                  <dd className="mt-1.5 whitespace-pre-wrap text-sm">
                    {notes ?? <span className="text-[var(--fg-dim)]">Encrypted, shown with the password.</span>}
                  </dd>
                </div>
              )}
            </dl>
            {(mayManage || mayReveal) && (
              <DialogFoot
                start={
                  mayManage && (
                    <button type="button" disabled={busy} onClick={remove} className={QUIET_HOT}>
                      Delete this login
                    </button>
                  )
                }
              >
                {mayReveal && (
                  <button type="button" disabled={busy} className={ACT} onClick={onSend}>
                    <Icon name="send" />
                    Send to client
                  </button>
                )}
                {mayManage && (
                  <button type="button" className={ACT_PRIMARY} onClick={() => setEditing(true)}>
                    Edit
                  </button>
                )}
              </DialogFoot>
            )}
          </>
        )}
    </div>
  );
}

/**
 * Handing the ticked logins over: which way, protected or not. The sheet
 * never sits behind a URL — it downloads, or goes straight to their inbox
 * or chat. When it is protected, its password shows here, once, after it
 * leaves: never in the same message as the file.
 */
function SendDialog({
  client,
  rows,
  onDrop,
  onSent,
  onClose,
}: {
  client: Client;
  /** The chosen ones, in the order they are listed. */
  rows: Credential[];
  /** Left out after all. */
  onDrop: (id: number) => void;
  /** It went: nothing is waiting to be sent any more. */
  onSent: () => void;
  onClose: () => void;
}) {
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

  const ids = rows.map((r) => r.id);
  const count = `${ids.length} ${ids.length === 1 ? "login" : "logins"}`;
  const bare = rows.filter((r) => !r.has_secret);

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
      onSent();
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
      onSent();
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
      onSent();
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
      <div className={DIALOG}>
        <DialogHead icon="send" title={handed.sentTo ? "Sent" : "Downloading"} />
        <Handed result={handed} onDone={onClose} />
      </div>
    );
  }

  return (
    <div className={DIALOG}>
      <DialogHead icon="send" title="Send logins" note={`${count} to ${client.name}`} />
      <div className={DIALOG_BODY}>
        <ul aria-label="Logins to send" className="flex max-h-40 flex-wrap gap-2 overflow-y-auto">
          {rows.map((r) => (
            <li
              key={r.id}
              className="flex min-h-9 max-w-full items-center rounded-[6px] bg-[var(--color-ink-wash)] pl-3 text-[0.8125rem]"
            >
              <span className="min-w-0 truncate">{r.label}</span>
              {rows.length > 1 ? (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => onDrop(r.id)}
                  aria-label={`Leave out ${r.label}`}
                  title="Leave out"
                  className="grid size-11 shrink-0 place-items-center text-[var(--fg-dim)] hover:text-[var(--fg)] sm:size-9"
                >
                  <Icon name="remove" className="size-3" />
                </button>
              ) : (
                <span className="w-3" />
              )}
            </li>
          ))}
        </ul>
        {bare.length > 0 && (
          <p className="mt-2 text-xs text-[var(--signal-ink)]">
            No password stored for {bare.map((r) => r.label).join(", ")}.
          </p>
        )}

        <div className="mt-5">
          <FieldLabel>How</FieldLabel>
          <div className="mt-1.5 grid grid-cols-3 gap-2">
            {(
              [
                ["whatsapp", "WhatsApp", "chat"],
                ["email", "Email", "mail"],
                ["pdf", "PDF", "download"],
              ] as const
            ).map(([key, label, icon]) => (
              <button
                key={key}
                type="button"
                onClick={() => setChannel(key)}
                aria-pressed={channel === key}
                className={`flex min-h-11 items-center justify-center gap-2 ${chip(channel === key)}`}
              >
                <Icon name={icon} />
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-5 grid gap-4 empty:hidden">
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

        <label className="mt-5 flex cursor-pointer items-start gap-3 rounded-[6px] border border-[var(--hairline)] px-3 py-2.5">
          <input
            type="checkbox"
            className="mt-1"
            checked={protect}
            onChange={(e) => setProtect(e.target.checked)}
          />
          <span>
            <span className="block text-sm font-medium">Protect with a password</span>
            <Protection protect={protect} channel={channel} />
          </span>
        </label>
      </div>
      <DialogFoot>
        <button type="button" onClick={onClose} disabled={busy} className={ACT}>
          Cancel
        </button>
        <button type="button" onClick={send} disabled={sendDisabled} className={ACT_PRIMARY}>
          {busy ? "Working…" : sendLabel}
        </button>
      </DialogFoot>
    </div>
  );
}

/** Under the tick: what it means for this way out. */
function Protection({ protect, channel }: { protect: boolean; channel: Channel }) {
  if (!protect) {
    return <span className="block text-xs text-[var(--signal-ink)]">Anyone who gets the file can open it.</span>;
  }
  return (
    <span className="block text-xs text-[var(--fg-dim)]">
      {channel === "pdf"
        ? "It shows here once. Keep it apart from the file."
        : `It shows here once it is sent. Give it another way, never in the same ${channel === "email" ? "email" : "chat"}.`}
    </span>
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
  const [kept, setKept] = useState(false);

  return (
    <div
      className="flex min-h-0 flex-1 flex-col"
      role="status"
      // Shown once: leaving before it was copied asks first.
      data-guard={result.password && !kept ? "dirty" : "clean"}
      data-guard-title="Close without copying the password?"
      data-guard-body="It is shown once. Without it the client cannot open the PDF."
    >
      <div className={DIALOG_BODY}>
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
        <div className="mt-4">
          <FieldLabel>PDF password</FieldLabel>
          <div className={`mt-1.5 ${VALUE_BOX}`}>
          <span className="min-w-0 flex-1 break-all font-mono text-base tracking-wider select-all">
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
            className={VALUE_ACT}
          >
            <Icon name={copied ? "check" : "copy"} className="size-3.5" />
            {copied ? "Copied" : "Copy"}
          </button>
          </div>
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
      </div>
      <DialogFoot>
        <button type="button" onClick={onDone} className={ACT_PRIMARY}>
          {result.password ? "I have it, close" : "Close"}
        </button>
      </DialogFoot>
    </div>
  );
}

function LoginEditor({
  client,
  credential,
  value,
  onSave,
  onCancel,
}: {
  client: Client;
  credential?: Credential;
  value: CredentialInput;
  onSave: (input: CredentialInput) => Promise<void>;
  onCancel: () => void;
}) {
  const [input, setInput] = useState<CredentialInput>(value);
  const [secret, setSecret] = useState("");
  const [notes, setNotes] = useState("");
  const [touchedSecret, setTouchedSecret] = useState(!credential);
  /* Typed in the open by default: a password you cannot read is a password
     you mistype, and nobody is reading over your shoulder here. */
  const [showSecret, setShowSecret] = useState(true);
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

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className={`${DIALOG_BODY} grid content-start gap-5 sm:grid-cols-2`}>
        <Field label="What is it" hint="Hosting, WordPress, Instagram…" error={err("label")}>
          <input
            data-start={credential ? undefined : true}
            autoFocus={!!credential}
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

        <div className="sm:col-span-2">
        <Field label="Where you sign in" error={err("url")}>
          <input
            className="admin-input"
            maxLength={190}
            placeholder="https://"
            value={input.url ?? ""}
            onChange={(e) => setInput((i) => ({ ...i, url: e.target.value.trim() || null }))}
          />
        </Field>
        </div>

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
              className="absolute inset-y-0 right-0 !min-h-0 px-3 text-[0.8125rem] text-[var(--link)] hover:underline"
            >
              {showSecret ? "Hide" : "Show"}
            </button>
          </span>
        </Field>

        <div className="sm:col-span-2">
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
      </div>

      <DialogFoot>
        <button type="button" onClick={onCancel} disabled={busy} className={ACT}>
          Cancel
        </button>
        <button type="button" onClick={submit} disabled={busy || !input.label.trim()} className={ACT_PRIMARY}>
          {busy ? "Saving…" : "Save"}
        </button>
      </DialogFoot>
    </div>
  );
}
