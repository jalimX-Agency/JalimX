"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { ClientMark } from "@/components/admin/client-mark";
import { useConfirm } from "@/components/admin/confirm";
import { LeadReply } from "@/components/admin/lead-reply";
import { LeadStatusChip, STATUS_LABEL } from "@/components/admin/lead-status";
import { Modal, ModalClose } from "@/components/admin/modal";
import { useToast } from "@/components/admin/toast";
import { admin, isSignedOut, LEAD_STATUSES, type Lead, type LeadStatus } from "@/lib/admin/client";

/**
 * One enquiry, read and answered without leaving the list.
 *
 * Same frame as the work dialog: a navbar says who this is and keeps the
 * deciding facts (budget, when it arrived) on screen from every section;
 * the sidebar is the section navigation plus the one-click status move;
 * the main area shows one section at a time. On the phone it is a
 * full-screen sheet with the sections behind a drawer.
 */

export type LeadSection = "message" | "reply" | "note";

/** wa.me wants the number in international form with no symbols. Most of
    these arrive as a local Moroccan 06/07 number, which is 212 plus the rest. */
export function whatsappLink(phone: string): string | null {
  let digits = phone.replace(/\D/g, "");
  if (digits.startsWith("00")) digits = digits.slice(2);
  else if (digits.length === 10 && digits.startsWith("0")) digits = `212${digits.slice(1)}`;
  return digits.length >= 8 ? `https://wa.me/${digits}` : null;
}

const ACT =
  "btn-secondary";
const ACT_PRIMARY =
  "btn-primary";

const MessageIcon = () => (
  <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
    <rect x="1.5" y="3" width="13" height="10" rx="1.5" />
    <path d="M2.5 4.5L8 9l5.5-4.5" />
  </svg>
);
const ReplyIcon = () => (
  <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
    <path d="M6.5 4.5L3 8l3.5 3.5" />
    <path d="M3 8h7a3 3 0 0 1 3 3v1.5" />
  </svg>
);
const NoteIcon = () => (
  <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
    <path d="M11 2.5l2.5 2.5L6 12.5H3.5V10L11 2.5z" />
  </svg>
);

export function LeadModal({
  leadId,
  section: initialSection = "message",
  onClose,
  onChanged,
}: {
  leadId: number | null;
  /** The section to open on, when the click that opened the modal came with an intent. */
  section?: LeadSection;
  onClose: () => void;
  /** The list behind wants a reload after status, delete or convert. */
  onChanged: () => void;
}) {
  const router = useRouter();
  const toast = useToast();
  const ask = useConfirm();

  const [lead, setLead] = useState<Lead | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [section, setSection] = useState<LeadSection>(initialSection);
  const [navOpen, setNavOpen] = useState(false);
  /** The lead whose reply was opened: kept while you look at the other sections. */
  const [replyFor, setReplyFor] = useState<number | null>(null);
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState<"status" | "note" | null>(null);
  const [saved, setSaved] = useState(false);
  const [converting, setConverting] = useState(false);

  useEffect(() => {
    if (leadId === null) return;
    setSection(initialSection);
    setReplyFor(initialSection === "reply" ? leadId : null);
    setNavOpen(false);
    let live = true;
    admin.lead(leadId).then(
      (l) => {
        if (!live) return;
        setLead(l);
        setNote(l.note ?? "");
        setError(null);
      },
      (e) => live && !isSignedOut(e) && setError(e.status === 404 ? "This lead no longer exists." : e.message),
    );
    return () => {
      live = false;
    };
  }, [leadId, initialSection]);

  async function setStatus(status: LeadStatus) {
    if (!lead || status === lead.status) return;
    setSaving("status");
    const previous = lead;
    setLead({ ...lead, status }); // the button answers the click, not the network
    try {
      setLead(await admin.updateLead(lead.id, { status }));
      toast.success(`Marked ${STATUS_LABEL[status].toLowerCase()}.`);
      onChanged();
    } catch (e) {
      setLead(previous);
      toast.error(e, "Could not change the status.");
    } finally {
      setSaving(null);
    }
  }

  async function saveNote() {
    if (!lead) return;
    setSaving("note");
    try {
      setLead(await admin.updateLead(lead.id, { note: note.trim() || null }));
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
      toast.success("Note saved.");
    } catch (e) {
      toast.error(e, "Could not save the note.");
    } finally {
      setSaving(null);
    }
  }

  /**
   * The enquiry becomes a client. Deliberately does not touch the lead's
   * status: making a client record is bookkeeping, not a closed deal, and
   * deciding it was "won" is a judgement only the person can make.
   */
  async function convert() {
    if (!lead) return;
    const sure = await ask({
      title: `Make ${lead.company || lead.name} a client?`,
      body: [
        "A client page is made with their name, email and phone, and it opens.",
        `The lead stays here, marked ${STATUS_LABEL[lead.status].toLowerCase()} as it is now.`,
      ],
      confirmLabel: "Make the client",
    });
    if (!sure) return;
    setConverting(true);
    try {
      const client = await admin.convertLead(lead.id);
      toast.success(`${client.name} is now a client.`);
      router.push(`/admin/clients/${client.id}`);
    } catch (e) {
      toast.error(e, "Could not create the client.");
      setConverting(false);
    }
  }

  async function markUnread() {
    if (!lead) return;
    await admin.updateLead(lead.id, { is_read: false });
    onChanged();
    onClose();
  }

  async function remove() {
    if (!lead) return;
    if (
      !(await ask({
        title: `Delete the enquiry from ${lead.name}?`,
        body: "This is for spam. For a real enquiry that went nowhere, mark it Lost instead — it keeps the history.",
        confirmLabel: "Delete",
        tone: "danger",
      }))
    ) {
      return;
    }
    try {
      await admin.removeLead(lead.id);
      toast.success("Enquiry deleted.");
      onChanged();
      onClose();
    } catch (e) {
      toast.error(e, "Could not delete it.");
    }
  }

  const noteDirty = lead !== null && note.trim() !== (lead.note ?? "");
  const wa = lead?.phone ? whatsappLink(lead.phone) : null;
  const received = lead
    ? new Date(lead.created_at).toLocaleString("en-GB", {
        weekday: "short",
        day: "numeric",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
      })
    : "";
  const sentCount = lead?.replies?.length ?? 0;

  const navItem = (key: LeadSection, label: string, icon: React.ReactNode, meta?: string) => {
    const active = section === key;
    return (
      <button
        key={key}
        type="button"
        aria-current={active ? "page" : undefined}
        onClick={() => {
          setSection(key);
          if (key === "reply" && lead) setReplyFor(lead.id);
          setNavOpen(false);
        }}
        className={`flex w-full items-center gap-2.5 border-b border-[var(--hairline)] border-l-2 px-3 py-2.5 text-left text-sm transition-colors ${
          active
            ? "border-l-[var(--link)] bg-[var(--panel)] font-medium text-[var(--fg)]"
            : "border-l-transparent text-[var(--fg-dim)] hover:text-[var(--fg)]"
        }`}
      >
        <span className={active ? "text-[var(--link)]" : undefined}>{icon}</span>
        <span className="min-w-0 flex-1">{label}</span>
        {meta && (
          <span
            className={`shrink-0 font-mono text-[0.75rem] uppercase tracking-[0.12em] ${
              active ? "text-[var(--link)]" : "text-[var(--fg-faint)]"
            }`}
          >
            {meta}
          </span>
        )}
      </button>
    );
  };

  const sideNav = lead && (
    <div className="flex h-full flex-col p-4">
      <nav aria-label="Lead sections" className="border-t border-[var(--hairline)]">
        {navItem("message", "Message", <MessageIcon />)}
        {navItem("reply", "Reply by email", <ReplyIcon />, sentCount ? `${sentCount} sent` : undefined)}
        {navItem("note", "Note", <NoteIcon />)}
      </nav>

      <div className="mt-4">
        <p className="mb-1.5 px-1 font-mono text-[0.75rem] uppercase tracking-[0.14em] text-[var(--fg-faint)]">
          Move to
        </p>
        <div role="radiogroup" aria-label="Status">
          {LEAD_STATUSES.map((s) => {
            const active = s === lead.status;
            return (
              <button
                key={s}
                type="button"
                role="radio"
                aria-checked={active}
                disabled={saving === "status"}
                onClick={() => setStatus(s)}
                className={`flex w-full items-center justify-between rounded-md px-3 py-1.5 text-left text-sm transition-colors ${
                  active ? "bg-[var(--panel)] font-medium text-[var(--fg)]" : "text-[var(--fg-dim)] hover:text-[var(--fg)]"
                }`}
              >
                {STATUS_LABEL[s]}
                {active && <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-[var(--link)]" />}
              </button>
            );
          })}
        </div>
      </div>

      <div className="mt-4">
        {lead.client ? (
          <a href={`/admin/clients/${lead.client.id}`} className={`${ACT} block w-full text-center`}>
            <ClientMark id={lead.client.id} name={lead.client.name} className="mr-2" />
            {lead.client.name} ↗
          </a>
        ) : (
          <button type="button" onClick={convert} disabled={converting} className={`${ACT_PRIMARY} w-full`}>
            {converting ? "Creating…" : "Convert to client"}
          </button>
        )}
      </div>

      <div className="mt-auto flex items-center justify-between pt-6 text-xs">
        <button type="button" onClick={markUnread} className="text-[var(--fg-faint)] hover:text-[var(--fg)]">
          Mark as unread
        </button>
        <button type="button" onClick={remove} className="text-[var(--fg-faint)] hover:text-[var(--signal-ink)]">
          Delete as spam
        </button>
      </div>
    </div>
  );

  return (
    <Modal open={leadId !== null} onClose={onClose} label={lead?.name ?? "Lead"} huge guard>
      <div
        data-guard={noteDirty ? "dirty" : undefined}
        className="relative flex h-full flex-col sm:h-[min(42rem,calc(100dvh-4rem))]"
      >
        {/* The desktop navbar: who this is, the budget, when it arrived. */}
        <div className="hidden items-center gap-4 border-b border-[var(--hairline)] px-6 py-3 sm:flex">
          <div className="min-w-0">
            <p className="font-mono text-[0.75rem] uppercase tracking-[0.14em] text-[var(--fg-faint)]">
              Lead{lead?.service_interest ? ` · ${lead.service_interest}` : " · Contact form"}
            </p>
            <h3 className="mt-0.5 flex items-center gap-2.5 font-display text-lg font-semibold tracking-[-0.01em]">
              <span className="truncate">{lead?.name ?? "…"}</span>
              {lead && <LeadStatusChip status={lead.status} />}
            </h3>
          </div>
          <div className="ml-auto flex shrink-0 gap-7">
            <span>
              <span className="block font-mono text-[0.75rem] uppercase tracking-[0.14em] text-[var(--fg-faint)]">
                Budget
              </span>
              <span className="mt-0.5 block text-sm tabular-nums">{lead?.budget_range ?? "—"}</span>
            </span>
            <span>
              <span className="block font-mono text-[0.75rem] uppercase tracking-[0.14em] text-[var(--fg-faint)]">
                Received
              </span>
              <span className="mt-0.5 block text-sm text-[var(--fg-dim)]">{received}</span>
            </span>
          </div>
        </div>

        {/* The phone top bar: sections behind a drawer, close always here. */}
        <div className="flex items-center gap-2.5 border-b border-[var(--hairline)] px-4 py-2.5 sm:hidden">
          <button
            type="button"
            onClick={() => setNavOpen(true)}
            aria-label="Sections"
            className="shrink-0 rounded-md border border-[var(--hairline)] px-2.5 py-1.5 font-mono text-[0.75rem] uppercase tracking-[0.1em] text-[var(--fg-dim)]"
          >
            ☰ Sections
          </button>
          <span className="min-w-0 flex-1 truncate text-sm font-medium">{lead?.name ?? "…"}</span>
          {lead && <LeadStatusChip status={lead.status} />}
          <ModalClose className="shrink-0 rounded-md border border-[var(--hairline)] px-2.5 py-1.5 text-sm leading-none text-[var(--fg-dim)] hover:text-[var(--fg)]" />
        </div>

        {/* The phone's fact line: the navbar's facts, one quiet row. */}
        <p className="border-b border-[var(--hairline)] px-4 py-1.5 font-mono text-[0.75rem] uppercase tracking-[0.1em] text-[var(--fg-faint)] sm:hidden">
          {[lead?.service_interest, lead?.budget_range, received].filter(Boolean).join(" · ")}
        </p>

        <div className="relative flex min-h-0 flex-1">
          <aside className="hidden w-56 shrink-0 overflow-y-auto border-r border-[var(--hairline)] bg-[var(--color-ink-wash)] sm:block">
            {sideNav}
          </aside>

          <div className="flex min-w-0 flex-1 flex-col overflow-hidden bg-[var(--ground)]">
            {error && (
              <div className="flex-1 overflow-y-auto px-5 py-5 sm:px-6">
                <p role="alert" className="text-sm text-[var(--signal-ink)]">{error}</p>
              </div>
            )}
            {!lead && !error && (
              <div className="flex-1 px-5 py-5 sm:px-6">
                <p className="text-sm text-[var(--fg-faint)]">Loading…</p>
              </div>
            )}

            {lead && section === "message" && (
              <div className="flex-1 overflow-y-auto px-5 py-5 sm:px-6">
                <div className="rounded-md border border-[var(--hairline)] bg-[var(--panel)]">
                  <dl className="grid grid-cols-2 border-b border-[var(--hairline)] text-sm">
                    <div className="border-r border-[var(--hairline)] px-4 py-3">
                      <dt className="font-mono text-[0.75rem] uppercase tracking-[0.14em] text-[var(--fg-faint)]">Service</dt>
                      <dd className="mt-1">{lead.service_interest || "—"}</dd>
                    </div>
                    <div className="px-4 py-3">
                      <dt className="font-mono text-[0.75rem] uppercase tracking-[0.14em] text-[var(--fg-faint)]">Budget</dt>
                      <dd className="mt-1">{lead.budget_range || "—"}</dd>
                    </div>
                  </dl>
                  <p className="whitespace-pre-wrap px-4 py-4 text-sm leading-relaxed">{lead.message}</p>
                </div>
                <p className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
                  <span className="font-mono text-[0.75rem] uppercase tracking-[0.14em] text-[var(--fg-faint)]">
                    Reach them:
                  </span>
                  <a href={`mailto:${lead.email}`} className="break-all text-[var(--link)] underline-offset-4 hover:underline">
                    {lead.email}
                  </a>
                  {lead.phone && (
                    <a href={`tel:${lead.phone.replace(/[^\d+]/g, "")}`} className="tabular-nums text-[var(--link)] underline-offset-4 hover:underline">
                      {lead.phone}
                    </a>
                  )}
                  {wa && (
                    <a href={wa} target="_blank" rel="noreferrer" className="text-[var(--link)] underline-offset-4 hover:underline">
                      WhatsApp ↗
                    </a>
                  )}
                </p>
              </div>
            )}

            {/* Once opened it stays, so a look back at the message does not lose the reply. */}
            {lead && (section === "reply" || replyFor === lead.id) && (
              <div hidden={section !== "reply"} className="flex-1 overflow-y-auto px-5 py-5 sm:px-6">
                <LeadReply key={lead.id} lead={lead} onSent={setLead} />
              </div>
            )}

            {lead && section === "note" && (
              <>
                <div className="flex-1 overflow-y-auto px-5 py-5 sm:px-6">
                  <p className="mb-2 font-mono text-[0.75rem] uppercase tracking-[0.14em] text-[var(--fg-faint)]">
                    Note · only the team sees this
                  </p>
                  <textarea
                    value={note}
                    data-guard="clean"
                    onChange={(e) => setNote(e.target.value)}
                    rows={8}
                    maxLength={5000}
                    placeholder="What was said on the call, what to send next…"
                    aria-label="Note"
                    className="admin-input block w-full resize-y text-sm leading-relaxed"
                  />
                </div>
                {/* The save bar is pinned: the note can be long, the action
                    never scrolls away. */}
                <div className="flex flex-none items-center gap-3 border-t border-[var(--hairline)] bg-[var(--panel)] px-5 py-3.5 sm:px-6">
                  <span className="hidden font-mono text-[0.75rem] uppercase tracking-[0.14em] text-[var(--fg-faint)] sm:inline">
                    Esc closes
                  </span>
                  <div className="ml-auto flex items-center gap-3">
                    {saved && <span className="text-xs text-[var(--link)]">Saved</span>}
                    <button
                      type="button"
                      onClick={saveNote}
                      disabled={!noteDirty || saving === "note"}
                      className={ACT_PRIMARY}
                    >
                      {saving === "note" ? "Saving…" : "Save note"}
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>

          {/* The phone's section drawer: the same sidebar over the panel. */}
          {navOpen && (
            <div className="absolute inset-0 z-10 sm:hidden">
              <div
                className="absolute inset-0 bg-[color-mix(in_oklab,var(--ground)_45%,transparent)]"
                onClick={() => setNavOpen(false)}
              />
              <div className="absolute inset-y-0 left-0 w-[85%] overflow-y-auto border-r border-[var(--hairline)] bg-[var(--color-ink-wash)]">
                <div className="border-b border-[var(--hairline)] px-4 py-3">
                  <button
                    type="button"
                    onClick={() => setNavOpen(false)}
                    className="link-action"
                  >
                    ← Back
                  </button>
                </div>
                {sideNav}
              </div>
            </div>
          )}
        </div>

        <p className="hidden border-t border-[var(--hairline)] px-6 py-3 font-mono text-[0.75rem] uppercase tracking-[0.12em] text-[var(--fg-faint)] sm:block">
          Esc closes
        </p>
      </div>
    </Modal>
  );
}
