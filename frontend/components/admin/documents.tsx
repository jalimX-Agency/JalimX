"use client";

import { useEffect, useRef, useState } from "react";

import { useAdminUser } from "@/app/admin/(panel)/layout";
import { billedOn } from "@/components/admin/billed";
import { DateInput } from "@/components/admin/date-input";
import { useConfirm } from "@/components/admin/confirm";
import { createDocumentGuarded } from "@/components/admin/guarded-create";
import { Field } from "@/components/admin/fields";
import { Modal, ModalFoot } from "@/components/admin/modal";
import { AmendForm, CreditNoteForm, RevisionHistory } from "@/components/admin/issued-tools";
import { confirmOverpayment } from "@/components/admin/record-payment";
import { useToast } from "@/components/admin/toast";
import {
  admin,
  can,
  ApiError,
  PAYMENT_METHODS,
  type BillingDocument,
  type Client,
  type ClientPhone,
  type DiscountType,
  type DocumentInput,
  type DocumentType,
  type Engagement,
  type LineItemInput,
  type PaymentMethod,
} from "@/lib/admin/client";
import { amountOf, decimal, isAmount } from "@/lib/admin/decimal";

/**
 * Quotes and invoices, on the client's own page.
 *
 * The line that runs through all of it: a draft is paper you are still
 * writing, an issued document is paper you have handed over. Drafts show a
 * form; issued ones show what was sent and what has been paid against it.
 * Nothing here lets you edit a number that is already in someone's inbox.
 */

const money = (amount: string, currency: string) =>
  `${Number(amount).toLocaleString("en-GB", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} ${currency}`;

const day = (iso: string | null) =>
  iso
    ? new Date(`${iso}T00:00:00`).toLocaleDateString("en-GB", {
        day: "numeric",
        month: "short",
        year: "numeric",
      })
    : null;

/** The day here, not in London, written as 2026-12-30. */
const today = () => new Date().toLocaleDateString("en-CA");

/** The first day of a month, as the API wants it. */
const monthKey = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-01`;

const monthName = (key: string) =>
  new Date(`${key}T00:00:00`).toLocaleDateString("en-GB", { month: "long", year: "numeric" });

/**
 * The months a retainer could be billed for: this one and the five before
 * it, stopping at the month the work started. Far enough back to catch up
 * on one you forgot, short enough to stay a row of buttons.
 */
function billableMonths(startsOn: string | null): string[] {
  const out: string[] = [];
  const now = new Date();
  const from = startsOn ? new Date(`${startsOn}T00:00:00`) : null;

  for (let back = 0; back < 6; back++) {
    const d = new Date(now.getFullYear(), now.getMonth() - back, 1);
    if (from && d < new Date(from.getFullYear(), from.getMonth(), 1)) break;
    out.push(monthKey(d));
  }

  return out;
}

const daysBetween = (from: string, to: string) =>
  Math.round((Date.parse(to) - Date.parse(from)) / 86400000);

/* Chip colours, quietest to loudest: dim rest, blue waiting, green done, orange act. */
const CHIP_DIM = "bg-[var(--color-ink-wash)] text-[var(--fg-dim)]";
const CHIP_BLUE = "bg-[var(--color-jx-wash)] text-[var(--link)]";
const CHIP_GREEN = "bg-[#e8f4ee] text-[#1f7a4d]";
const CHIP_ORANGE = "bg-[var(--color-signal-wash)] text-[var(--signal-ink)]";

/**
 * What the row says about where the document stands, in time rather than
 * status codes: "8 days late" is information, "Part paid" is a riddle.
 */
function state(doc: BillingDocument): { label: string; chip: string } {
  if (doc.status === "draft") return { label: "Draft", chip: CHIP_DIM };
  if (doc.status === "cancelled") return { label: "Cancelled", chip: CHIP_DIM };
  if (doc.status === "declined") return { label: "Declined", chip: CHIP_DIM };
  if (doc.type === "credit_note") return { label: "Credit note", chip: CHIP_BLUE };
  if (doc.type === "quote") {
    if (doc.status === "accepted") return { label: "Accepted", chip: CHIP_GREEN };
    if (doc.issue_date) {
      const days = daysBetween(doc.issue_date, today());
      return { label: days > 0 ? `Waiting ${days} ${days === 1 ? "day" : "days"}` : "Sent today", chip: CHIP_BLUE };
    }
    return { label: "Sent", chip: CHIP_BLUE };
  }
  if (doc.settled) {
    const last = doc.payments[doc.payments.length - 1];
    return {
      label: last ? `Paid ${day(last.paid_on)?.replace(/ \d{4}$/, "") ?? ""}` : "Paid",
      chip: CHIP_GREEN,
    };
  }
  if (doc.due_date && doc.due_date < today()) {
    const late = daysBetween(doc.due_date, today());
    return { label: `${late} ${late === 1 ? "day" : "days"} late`, chip: CHIP_ORANGE };
  }
  if (doc.due_date) {
    const left = daysBetween(today(), doc.due_date);
    if (left === 0) return { label: "Due today", chip: CHIP_ORANGE };
    return { label: `Due in ${left} ${left === 1 ? "day" : "days"}`, chip: CHIP_DIM };
  }
  return { label: "Sent", chip: CHIP_DIM };
}

/** The questions this list gets asked. Each paper answers one, a part-paid invoice still "to pay". */
const PILES = [
  { key: "due", label: "To pay" },
  { key: "draft", label: "Drafts" },
  { key: "quote", label: "Quotes" },
  { key: "paid", label: "Paid" },
  { key: "other", label: "Cancelled and credits" },
] as const;
type Pile = (typeof PILES)[number]["key"];

function pileOf(doc: BillingDocument): Pile {
  if (doc.status === "draft") return "draft";
  if (doc.status === "cancelled" || doc.type === "credit_note") return "other";
  if (doc.type === "quote") return "quote";
  return doc.settled ? "paid" : "due";
}

export function Documents({
  client,
  signalStart,
  openDoc,
  incoming,
  onRows,
}: {
  client: Client;
  /** A draft made elsewhere on the page (from a piece of work). */
  incoming?: BillingDocument | null;
  /** Tells the page the papers changed, so what it says is owed stays true. */
  onRows?: (rows: BillingDocument[]) => void;
  /** A document to open at once: the search box links to it. */
  openDoc?: number | null;
  /** The page's "+ Invoice" / "+ Quote" quick actions bump this after switching tabs. */
  signalStart?: { type: DocumentType; n: number };
}) {
  const [rows, setRows] = useState<BillingDocument[]>(client.documents ?? []);
  useEffect(() => onRows?.(rows), [rows, onRows]);
  const [seenIncoming, setSeenIncoming] = useState<BillingDocument | null>(null);
  if (incoming && incoming !== seenIncoming) {
    setSeenIncoming(incoming);
    setRows((r) => (r.some((d) => d.id === incoming.id) ? r : [incoming, ...r]));
  }
  const [open, setOpen] = useState<number | null>(null);
  const [starting, setStarting] = useState<DocumentType | null>(null);
  const [busy, setBusy] = useState(false);
  const [draftDirty, setDraftDirty] = useState(false);
  const [pile, setPile] = useState<Pile | null>(null);
  const mayManage = can(useAdminUser(), "money.manage");
  const toast = useToast();
  const ask = useConfirm();

  const [seenStart, setSeenStart] = useState(0);
  if (signalStart && signalStart.n !== seenStart) {
    setSeenStart(signalStart.n);
    setStarting(signalStart.type);
  }

  const [seenOpen, setSeenOpen] = useState<number | null>(null);
  if (openDoc && openDoc !== seenOpen) {
    setSeenOpen(openDoc);
    setOpen(openDoc);
  }

  /** An empty draft made a moment ago and never saved: closing it leaves nothing behind. */
  const untouched = useRef<number | null>(null);

  const openedDoc = rows.find((d) => d.id === open) ?? null;

  /* Closing a half-written draft throws the typing away, so it asks first. */
  async function closeDoc() {
    if (openedDoc?.editable && draftDirty) {
      if (
        !(await ask({
          title: "Close without saving?",
          body: "What you typed is lost.",
          confirmLabel: "Close it",
          cancelLabel: "Keep editing",
        }))
      ) {
        return;
      }
    }
    setDraftDirty(false);
    setOpen(null);
    if (openedDoc && untouched.current === openedDoc.id) {
      untouched.current = null;
      const id = openedDoc.id;
      admin.removeDocument(id).then(
        () => setRows((r) => r.filter((d) => d.id !== id)),
        () => undefined,
      );
    }
  }

  const engagements = client.engagements ?? [];

  const replace = (next: BillingDocument) => {
    if (untouched.current === next.id) untouched.current = null;
    setRows((r) => r.map((d) => (d.id === next.id ? next : d)));
    // An issued credit note changes what the invoice it corrects owes.
    if (next.type === "credit_note" && next.status === "sent") {
      admin.client(client.id).then(
        (c) => setRows(c.documents ?? []),
        () => undefined,
      );
    }
  };

  /** Documents made from another one (a credit note, a corrected copy). */
  const added = (...docs: BillingDocument[]) => {
    setRows((r) => [...docs, ...r]);
    setOpen(docs[docs.length - 1].id);
  };

  async function create(
    type: DocumentType,
    engagementId: number | null,
    preset?: "deposit" | "balance" | "full" | "month",
    period?: string,
  ) {
    setBusy(true);
    try {
      const doc = await createDocumentGuarded(ask, client.id, {
        type,
        engagement_id: engagementId,
        preset,
        period,
      });
      if (!doc) return;
      setRows((r) => [doc, ...r]);
      setStarting(null);
      untouched.current = doc.items.length === 0 ? doc.id : null;
      setOpen(doc.id);
    } catch (e) {
      toast.error(e, "Could not start it.");
    } finally {
      setBusy(false);
    }
  }

  /* What was invoiced and what came in. What is owed is in the page's opening sentence. */
  const issued = rows.filter((d) => d.type === "invoice" && d.status === "sent");
  const invoicedTotal = issued.reduce((sum, d) => sum + Number(d.totals.total) - Number(d.totals.credited ?? 0), 0);
  const paidTotal = issued.reduce((sum, d) => sum + Number(d.totals.paid), 0);
  const piles = PILES.map((p) => ({ ...p, n: rows.filter((d) => pileOf(d) === p.key).length })).filter((p) => p.n > 0);
  // A pile that just emptied (its last invoice was paid) shows everything again.
  const showing = piles.some((p) => p.key === pile) ? pile : null;
  const listed = showing ? rows.filter((d) => pileOf(d) === showing) : rows;

  return (
    <section className="border border-[var(--hairline)] bg-[var(--panel)]">
      <header className="flex flex-wrap items-baseline justify-between gap-3 border-b border-[var(--hairline)] px-5 py-3.5">
        <div>
          <h2 className="panel-title">Quotes & invoices</h2>
          {issued.length > 0 && (
            <p className="mt-0.5 text-sm text-[var(--fg-dim)]">
              {money(String(invoicedTotal), client.currency)} invoiced · {money(String(paidTotal), client.currency)} paid
            </p>
          )}
        </div>
        {/* Only once there is something to sort through. */}
        {rows.length > 3 && piles.length > 1 && (
          <div role="group" aria-label="Show" className="flex flex-wrap gap-1.5">
            {[{ key: null, label: "All", n: rows.length }, ...piles].map((p) => (
              <button
                key={p.label}
                type="button"
                aria-pressed={showing === p.key}
                onClick={() => setPile(p.key)}
                className={`min-h-9 rounded-full border px-3 text-xs tabular-nums sm:min-h-7 ${
                  showing === p.key
                    ? "border-[var(--link)] bg-[var(--color-jx-wash)] text-[var(--link)]"
                    : "border-[var(--hairline)] text-[var(--fg-dim)] hover:text-[var(--fg)]"
                }`}
              >
                {p.label} {p.n}
              </button>
            ))}
          </div>
        )}
      </header>

      {starting && (
        <Starter
          type={starting}
          engagements={engagements}
          documents={rows}
          currency={client.currency}
          busy={busy}
          onStart={create}
          onCancel={() => setStarting(null)}
        />
      )}

      {rows.length === 0 && !starting ? (
        <div className="px-5 py-8">
          <p className="text-sm text-[var(--fg-dim)]">Nothing billed yet.</p>
          {mayManage && (
            <div className="mt-4 flex flex-wrap gap-2">
              <button type="button" onClick={() => setStarting("invoice")} className="btn-primary">
                First invoice
              </button>
              <button type="button" onClick={() => setStarting("quote")} className="btn-secondary">
                Quote first
              </button>
            </div>
          )}
        </div>
      ) : (
        <ul>
          {listed.map((doc) => {
            const s = state(doc);
            const partPaid =
              doc.type === "invoice" && !doc.settled && Number(doc.totals.paid) > 0;
            return (
              <li key={doc.id} className="border-t border-[var(--hairline)] first:border-t-0">
                <button
                  type="button"
                  onClick={() => setOpen(doc.id)}
                  className="flex w-full flex-wrap items-baseline justify-between gap-x-6 gap-y-1 px-5 py-4 text-left hover:bg-[color-mix(in_oklab,var(--fg)_3%,transparent)]"
                >
                  <span className="min-w-0">
                    <span className="block text-sm font-medium">
                      {doc.number ?? (doc.type === "invoice" ? "Invoice" : doc.type === "credit_note" ? "Credit note" : "Quote")}
                      {doc.subject ? (
                        <span className="font-normal text-[var(--fg-dim)]"> · {doc.subject}</span>
                      ) : null}
                    </span>
                    <span className="mt-1 block text-xs text-[var(--fg-faint)]">
                      {[
                        day(doc.issue_date),
                        doc.type === "invoice" && doc.due_date ? `due ${day(doc.due_date)}` : null,
                        doc.status === "draft" ? "Not sent yet" : null,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  </span>
                  <span className="flex shrink-0 flex-col items-end gap-1 text-sm">
                    {partPaid ? (
                      <span className="tabular-nums">
                        {money(doc.totals.due, doc.currency)}{" "}
                        <span className="text-xs text-[var(--fg-faint)]">
                          left of {money(doc.totals.total, doc.currency)}
                        </span>
                      </span>
                    ) : (
                      <span className="tabular-nums text-[var(--fg-dim)]">
                        {money(doc.totals.total, doc.currency)}
                      </span>
                    )}
                    <span
                      className={`rounded-full px-2 py-0.5 font-mono text-[0.75rem] uppercase tracking-[0.1em] ${s.chip}`}
                    >
                      {s.label}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {/* A document opens as a dialog, never as an expanding row: the list
          stays the list, and the paper gets the whole stage. */}
      <Modal
        open={!!openedDoc}
        onClose={closeDoc}
        label={openedDoc?.number ?? "Document"}
        wide
        // A draft watches itself (draftDirty); the forms on an issued one do not.
        guard={!!openedDoc && !openedDoc.editable}
      >
        {openedDoc &&
          (openedDoc.editable && mayManage ? (
            <div>
              <div className="max-h-[calc(100dvh-10rem)] overflow-y-auto px-6 pt-6">
                <p className="font-mono text-[0.75rem] uppercase tracking-[0.16em] text-[var(--fg-faint)]">
                  {openedDoc.type === "quote" ? "Draft quote" : "Draft invoice"}
                </p>
                <DraftEditor
                  doc={openedDoc}
                  client={client}
                  engagements={engagements}
                  onSaved={replace}
                  onDirtyChange={setDraftDirty}
                  onDeleted={() => {
                    setRows((r) => r.filter((d) => d.id !== openedDoc.id));
                    setDraftDirty(false);
                    setOpen(null);
                  }}
                />
              </div>
              <ModalFoot />
            </div>
          ) : (
            <IssuedPanel
              doc={openedDoc}
              clientPhone={client.phone}
              clientPhones={client.phones ?? []}
              clientEmail={client.email}
              mayManage={mayManage}
              onChanged={replace}
              onCreated={added}
              onDeleted={() => {
                setRows((r) => r.filter((d) => d.id !== openedDoc.id));
                setOpen(null);
              }}
            />
          ))}
      </Modal>
    </section>
  );
}

/**
 * The step between "+ Invoice" and a draft: which work is it for, and is
 * this the half up front or the half after. Skipped entirely when the
 * client has no projects to bill against.
 */
function Starter({
  type,
  engagements,
  documents,
  currency,
  busy,
  onStart,
  onCancel,
}: {
  type: DocumentType;
  engagements: Engagement[];
  documents: BillingDocument[];
  currency: string;
  busy: boolean;
  onStart: (
    type: DocumentType,
    engagementId: number | null,
    preset?: "deposit" | "balance" | "full" | "month",
    period?: string,
  ) => void;
  onCancel: () => void;
}) {
  const [engagementId, setEngagementId] = useState<number | null>(
    (engagements.find((e) => e.status !== "done" && e.status !== "cancelled") ?? engagements[0])?.id ?? null,
  );
  const chosen = engagements.find((e) => e.id === engagementId) ?? null;
  const monthly = chosen?.billing === "monthly";
  const months = monthly ? billableMonths(chosen?.starts_on ?? null) : [];
  /* Cancelled invoices do not count as billed: that month is owed again. */
  const billed = new Set(
    documents
      .filter((d) => d.engagement_id === engagementId && d.period && d.status !== "cancelled")
      .map((d) => d.period as string),
  );
  const budget = chosen?.budget ? Number(chosen.budget) : 0;
  /*
   * Halved the way the server halves it — in centimes, rounding down, with
   * the stray centime left on the balance. A button that promises 16,000.01
   * and then writes 16,000.00 is a button nobody trusts twice.
   */
  const half = Math.floor(Math.round(budget * 100) / 2) / 100;
  /* A quote bills nothing; on an invoice, what is already out decides what is offered. */
  const already = billedOn(type === "invoice" && !monthly ? chosen : null, documents);

  // On a phone it opens below the fold, and the button that opened it looks broken.
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // Braces matter: newer browsers return a promise here, which an effect may not.
    box.current?.scrollIntoView({ block: "nearest" });
  }, []);

  return (
    <div
      ref={box}
      className="scroll-mb-24 border-b border-[var(--hairline)] bg-[color-mix(in_oklab,var(--fg)_3%,transparent)] px-5 py-5"
    >
      <p className="font-mono text-[0.75rem] uppercase tracking-[0.14em] text-[var(--fg-dim)]">
        New {type}
      </p>

      {engagements.length > 0 && (
        <div className="mt-4 max-w-md">
          <Field label="For which work" hint="Fills in the subject, and lets you split the budget">
            <select
              className="admin-input"
              value={engagementId ?? ""}
              onChange={(e) => setEngagementId(e.target.value === "" ? null : Number(e.target.value))}
            >
              <option value="">Not tied to a project</option>
              {engagements.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.title}
                  {e.budget ? ` — ${money(e.budget, currency)}` : ""}
                </option>
              ))}
            </select>
          </Field>
        </div>
      )}

      {/* A retainer is billed by the month, so the choice is which month,
          not which half. Months already invoiced say so rather than
          disappearing — the answer to "did I bill March?" is the point. */}
      {monthly && budget > 0 && (
        <div className="mt-5">
          <span className="mb-2 block font-mono text-[0.75rem] uppercase tracking-[0.14em] text-[var(--fg-faint)]">
            Which month
          </span>
          <div className="flex flex-wrap gap-2">
            {months.map((key) => {
              const done = billed.has(key);
              return (
                <button
                  key={key}
                  type="button"
                  disabled={busy || done}
                  onClick={() => onStart(type, engagementId, "month", key)}
                  className={`border px-3 py-2 text-sm ${
                    done
                      ? "border-[var(--hairline)] text-[var(--fg-faint)]"
                      : "border-[var(--fg)] hover:bg-[var(--fg)] hover:text-[var(--ground)]"
                  } disabled:cursor-not-allowed`}
                >
                  {monthName(key)}
                  {done && <span className="ml-2 text-xs">billed</span>}
                </button>
              );
            })}
          </div>
          <p className="mt-2 text-xs text-[var(--fg-faint)]">
            {money(String(budget), currency)} a month.
          </p>
        </div>
      )}

      {already.invoices.length > 0 && (
        <p className="mt-4 max-w-[60ch] text-sm" role="status">
          <span className="font-medium">
            {money(String(already.billed), currency)}
            {budget > 0 ? ` of ${money(String(budget), currency)}` : ""} already billed
          </span>
          <span className="text-[var(--fg-dim)]">
            {" "}
            on {already.invoices.map((d) => d.number ?? "a draft").join(", ")}.
            {already.full ? " Nothing is left on this work." : ""}
          </span>
        </p>
      )}

      <div className="mt-5 flex flex-wrap items-center gap-3">
        {!monthly && budget > 0 && already.billed > 0 && !already.full && (
          <button
            type="button"
            disabled={busy}
            onClick={() => onStart(type, engagementId, "balance")}
            className="btn-primary"
          >
            The rest — {money(String(already.left), currency)}
          </button>
        )}
        {!monthly && budget > 0 && already.billed <= 0 && (
          <>
            <button
              type="button"
              disabled={busy}
              onClick={() => onStart(type, engagementId, "deposit")}
              className="btn-primary"
            >
              Deposit 50% — {money(String(half), currency)}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => onStart(type, engagementId, "balance")}
              className="btn-secondary"
            >
              Balance 50%
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => onStart(type, engagementId, "full")}
              className="btn-secondary"
            >
              The whole budget
            </button>
          </>
        )}
        <button
          type="button"
          disabled={busy}
          onClick={() => onStart(type, engagementId)}
          className={budget > 0 ? "btn-secondary" : "btn-primary"}
        >
          {busy ? "Starting…" : "Write the lines myself"}
        </button>
        <button
          type="button"
          onClick={onCancel}
          className="px-2 py-2 text-sm text-[var(--fg-dim)] hover:text-[var(--fg)]"
        >
          Cancel
        </button>
      </div>
    </div>
  );
}

function DraftEditor({
  doc,
  client,
  engagements,
  onSaved,
  onDeleted,
  onDirtyChange,
}: {
  doc: BillingDocument;
  client: Client;
  engagements: Engagement[];
  onSaved: (next: BillingDocument) => void;
  onDeleted: () => void;
  /** Tells the dialog whether closing would throw typing away. */
  onDirtyChange?: (dirty: boolean) => void;
}) {
  const [input, setInput] = useState<DocumentInput>({
    engagement_id: doc.engagement_id,
    issue_date: doc.issue_date,
    due_date: doc.due_date,
    period: doc.period,
    tva_rate: doc.tva_rate,
    discount_type: doc.discount_type,
    discount_value: doc.discount_value,
    discount_label: doc.discount_label,
    subject: doc.subject,
    notes: doc.notes,
    terms: doc.terms,
    // An empty document opens on its first line, ready to be typed in.
    items: doc.items.length
      ? doc.items.map((i) => ({
          description: i.description,
          quantity: i.quantity,
          unit_price: i.unit_price,
        }))
      : [{ description: "", quantity: "1", unit_price: "" }],
  });
  /** The line just added by hand, which takes the cursor. */
  const [grown, setGrown] = useState(-1);
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [busy, setBusy] = useState(false);
  const ask = useConfirm();
  const toast = useToast();

  const err = (key: string) => errors[key]?.[0];
  const dirty = () => onDirtyChange?.(true);
  const set = <K extends keyof DocumentInput>(key: K, value: DocumentInput[K]) => {
    dirty();
    setInput((i) => ({ ...i, [key]: value }));
  };

  const work = engagements.find((e) => e.id === input.engagement_id) ?? null;

  const addLine = (line: LineItemInput) => {
    dirty();
    setInput((i) => ({ ...i, items: [...i.items, line] }));
  };

  const setItem = (index: number, patch: Partial<LineItemInput>) => {
    dirty();
    setInput((i) => ({
      ...i,
      items: i.items.map((item, n) => (n === index ? { ...item, ...patch } : item)),
    }));
  };

  // Added up here as well as on the server, so the figure answers typing
  // rather than the network.
  const gross = input.items.reduce(
    (sum, i) => sum + Math.round(amountOf(i.quantity) * amountOf(i.unit_price) * 100),
    0,
  );
  // The same rule as the server: never more than the lines come to.
  const discountValue = amountOf(input.discount_value);
  const discount = !input.discount_type
    ? 0
    : Math.min(
        gross,
        input.discount_type === "percent"
          ? Math.round((gross * Math.min(discountValue, 100)) / 100)
          : Math.round(discountValue * 100),
      );
  const subtotal = gross - discount;
  const tva = Math.round((subtotal * amountOf(input.tva_rate)) / 100);
  const c = (centimes: number) => money((centimes / 100).toFixed(2), doc.currency);

  // A line nobody wrote on is not a line.
  const written = input.items.filter((i) => i.description.trim() || amountOf(i.unit_price) !== 0);

  /** What stands between the form and a document that can be saved, in plain words. */
  function problem(): string | null {
    for (const item of written) {
      const line = `Line ${input.items.indexOf(item) + 1}`;
      if (!item.description.trim()) return `${line} needs a description.`;
      if (!isAmount(item.quantity)) return `${line}: the quantity is not a number.`;
      if (!isAmount(item.unit_price)) return `${line}: the price is not a number.`;
    }
    if (!isAmount(input.tva_rate || "0")) return "The VAT rate is not a number.";
    if (input.discount_type && !isAmount(input.discount_value || "0")) return "The discount is not a number.";
    return null;
  }

  async function save(then?: "issue") {
    const wrong = problem();
    if (wrong) {
      toast.error(wrong);
      return;
    }
    setBusy(true);
    setErrors({});
    try {
      let next = await admin.updateDocument(doc.id, {
        ...input,
        tva_rate: decimal(input.tva_rate || "0"),
        discount_value: input.discount_value ? decimal(input.discount_value) : null,
        items: written.map((i) => ({
          description: i.description,
          quantity: decimal(i.quantity),
          unit_price: decimal(i.unit_price),
        })),
      });
      if (then === "issue") next = await admin.issueDocument(doc.id);
      onDirtyChange?.(false);
      onSaved(next);
      toast.success(then === "issue" ? `${next.number ?? "It"} is issued.` : "Draft saved.");
    } catch (e) {
      if (e instanceof ApiError && e.status === 422) setErrors(e.errors);
      toast.error(e, "Saving failed.");
    } finally {
      setBusy(false);
    }
  }

  async function issue() {
    const wrong = written.length === 0 ? "Write at least one line first." : problem();
    if (wrong) {
      toast.error(wrong);
      return;
    }
    const invoice = doc.type === "invoice";
    if (
      !(await ask({
        title: `Issue this ${doc.type === "credit_note" ? "credit note" : doc.type} for ${client.name}?`,
        body: [
          `${c(subtotal + tva)}${invoice && input.due_date ? `, due ${day(input.due_date)}` : ""}.`,
          invoice
            ? "It gets its number. A mistake can still be corrected afterwards with “Fix this invoice”, and the number stays."
            : "It gets its number and can no longer be edited.",
          ...(invoice && !client.ice
            ? ["This client has no ICE on file, so the invoice goes out without it. You can add it later and update the PDF."]
            : []),
        ],
        confirmLabel: "Issue",
      }))
    ) {
      return;
    }
    await save("issue");
  }

  async function remove() {
    if (
      !(await ask({
        title: "Delete this draft?",
        body: "Nothing has been sent, so nothing is lost.",
        confirmLabel: "Delete",
        tone: "danger",
      }))
    ) {
      return;
    }
    setBusy(true);
    try {
      await admin.removeDocument(doc.id);
      onDeleted();
      toast.success("Draft deleted.");
    } catch (e) {
      toast.error(e, "Could not delete it.");
      setBusy(false);
    }
  }

  return (
    <div className="pt-4">
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Subject" hint="What this is for, in one line" error={err("subject")}>
          <input
            className="admin-input"
            maxLength={190}
            value={input.subject ?? ""}
            onChange={(e) => set("subject", e.target.value || null)}
          />
        </Field>

        {engagements.length > 0 && (
          <Field label="Project" error={err("engagement_id")}>
            <select
              className="admin-input"
              value={input.engagement_id ?? ""}
              onChange={(e) =>
                set("engagement_id", e.target.value === "" ? null : Number(e.target.value))
              }
            >
              <option value="">Not tied to a project</option>
              {engagements.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.title}
                </option>
              ))}
            </select>
          </Field>
        )}

        <div className="grid grid-cols-2 gap-3">
          <Field label="Date" error={err("issue_date")}>
            <DateInput
              className="admin-input"
              value={input.issue_date ?? ""}
              onChange={(e) => set("issue_date", e.target.value || null)}
            />
          </Field>
          {doc.type === "invoice" && (
            <Field label="Due" error={err("due_date")}>
              <DateInput
                className="admin-input"
                value={input.due_date ?? ""}
                aria-invalid={!!err("due_date")}
                onChange={(e) => set("due_date", e.target.value || null)}
              />
            </Field>
          )}
        </div>

        <Field
          label="VAT %"
          hint="Zero until JalimX is registered for it"
          error={err("tva_rate")}
        >
          <input
            inputMode="decimal"
            className="admin-input tabular-nums"
            value={input.tva_rate}
            aria-invalid={!!err("tva_rate")}
            onChange={(e) => set("tva_rate", e.target.value.trim())}
          />
        </Field>
      </div>

      <div className="mt-6 border border-[var(--hairline)] bg-[var(--panel)]">
        <div className="hidden border-b border-[var(--hairline)] px-4 py-2 font-mono text-[0.75rem] uppercase tracking-[0.14em] text-[var(--fg-faint)] sm:grid sm:grid-cols-[1fr_5rem_8rem_7rem_2rem] sm:gap-3">
          <span>Description</span>
          <span className="text-right">Qty</span>
          <span className="text-right">Unit price</span>
          <span className="text-right">Amount</span>
          <span />
        </div>

        {input.items.length === 0 && (
          <p className="px-4 py-5 text-sm text-[var(--fg-faint)]">
            No lines yet.
          </p>
        )}

        {input.items.map((item, index) => {
          const lineTotal = Math.round(
            amountOf(item.quantity) * amountOf(item.unit_price) * 100,
          );
          return (
            <div
              key={index}
              className="grid gap-3 border-b border-[var(--hairline)] px-4 py-3 sm:grid-cols-[1fr_5rem_8rem_7rem_2rem] sm:items-center"
            >
              <input
                autoFocus={index === grown}
                className="admin-input"
                maxLength={500}
                aria-label={`Line ${index + 1} description`}
                placeholder="What they are paying for"
                value={item.description}
                aria-invalid={!!err(`items.${index}.description`)}
                onChange={(e) => setItem(index, { description: e.target.value })}
              />
              <input
                inputMode="decimal"
                aria-label={`Line ${index + 1} quantity`}
                className="admin-input text-right tabular-nums"
                value={item.quantity}
                aria-invalid={!!item.quantity && !isAmount(item.quantity)}
                onChange={(e) => setItem(index, { quantity: e.target.value })}
              />
              <input
                inputMode="decimal"
                aria-label={`Line ${index + 1} unit price`}
                className="admin-input text-right tabular-nums"
                value={item.unit_price}
                placeholder="0"
                aria-invalid={!!item.unit_price && !isAmount(item.unit_price)}
                onChange={(e) => setItem(index, { unit_price: e.target.value })}
              />
              <span className="text-right text-sm tabular-nums text-[var(--fg-dim)]">
                {c(lineTotal)}
              </span>
              <button
                type="button"
                aria-label={`Remove line ${index + 1}`}
                onClick={() => {
                  dirty();
                  setInput((i) => ({ ...i, items: i.items.filter((_, n) => n !== index) }));
                }}
                className="justify-self-end px-2 text-[var(--fg-faint)] hover:text-[var(--signal-ink)]"
              >
                ×
              </button>
            </div>
          );
        })}

        <div className="flex flex-wrap items-start justify-between gap-4 px-4 py-3">
          <div className="flex flex-wrap items-center gap-4">
            <button
              type="button"
              onClick={() => {
                setGrown(input.items.length);
                addLine({ description: "", quantity: "1", unit_price: "" });
              }}
              className="link-action"
            >
              + Add line
            </button>

            {/* Straight off the work rather than typed again: the price and
                the wording are already agreed, and retyping them is how the
                invoice ends up saying something the client never saw. */}
            {work && (
              <>
                <span className="text-[var(--fg-faint)]">|</span>
                <button
                  type="button"
                  onClick={() =>
                    addLine({
                      description:
                        work.billing === "monthly"
                          ? `${work.title} — ${monthName(input.period ?? monthKey(new Date()))}`
                          : work.title,
                      quantity: "1",
                      unit_price: work.budget ?? "0",
                    })
                  }
                  className="font-mono text-[0.75rem] uppercase tracking-[0.12em] text-[var(--fg-dim)] hover:text-[var(--fg)]"
                >
                  + {work.billing === "monthly" ? "The month" : "The whole job"}
                </button>
                {work.work_types.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() =>
                      addLine({ description: `${t.name} — ${work.title}`, quantity: "1", unit_price: "0" })
                    }
                    className="font-mono text-[0.75rem] uppercase tracking-[0.12em] text-[var(--fg-dim)] hover:text-[var(--fg)]"
                  >
                    + {t.name}
                  </button>
                ))}
              </>
            )}
          </div>

          <dl className="min-w-[14rem] text-sm">
            {discount > 0 && (
              <>
                <div className="flex justify-between gap-6">
                  <dt className="text-[var(--fg-faint)]">Lines</dt>
                  <dd className="tabular-nums">{c(gross)}</dd>
                </div>
                <div className="mt-1 flex justify-between gap-6 text-[#1f7a4d]">
                  <dt>
                    {input.discount_label?.trim() || "Discount"}
                    {input.discount_type === "percent" ? ` ${discountValue}%` : ""}
                  </dt>
                  <dd className="tabular-nums">− {c(discount)}</dd>
                </div>
              </>
            )}
            <div className={`flex justify-between gap-6 ${discount > 0 ? "mt-1" : ""}`}>
              <dt className="text-[var(--fg-faint)]">Before VAT</dt>
              <dd className="tabular-nums">{c(subtotal)}</dd>
            </div>
            <div className="mt-1 flex justify-between gap-6">
              <dt className="text-[var(--fg-faint)]">VAT {input.tva_rate || 0}%</dt>
              <dd className="tabular-nums">{c(tva)}</dd>
            </div>
            <div className="mt-2 flex justify-between gap-6 border-t border-[var(--hairline)] pt-2 font-medium">
              <dt>Total</dt>
              <dd className="tabular-nums">{c(subtotal + tva)}</dd>
            </div>
          </dl>
        </div>
      </div>

      <DiscountFields
        input={input}
        currency={doc.currency}
        error={err("discount_value") ?? err("discount_type") ?? err("discount_label")}
        onChange={(change) => {
          dirty();
          setInput((i) => ({ ...i, ...change }));
        }}
      />

      <div className="mt-6 grid gap-5 sm:grid-cols-2">
        <Field label="Payment terms" hint="Printed on the document" error={err("terms")}>
          <textarea
            rows={3}
            maxLength={2000}
            className="admin-input resize-y leading-relaxed"
            value={input.terms ?? ""}
            onChange={(e) => set("terms", e.target.value || null)}
          />
        </Field>
        <Field label="Notes" hint="Also printed — not a private note" error={err("notes")}>
          <textarea
            rows={3}
            maxLength={2000}
            className="admin-input resize-y leading-relaxed"
            value={input.notes ?? ""}
            onChange={(e) => set("notes", e.target.value || null)}
          />
        </Field>
      </div>

      {/* Always in reach: a long invoice used to hide its own Issue button. */}
      <div className="sticky bottom-0 z-10 -mx-6 mt-5 flex flex-wrap items-center justify-end gap-3 border-t border-[var(--hairline)] bg-[var(--panel)] px-6 py-3">
        <div className="flex flex-wrap items-center gap-4">
          <button
            type="button"
            onClick={remove}
            disabled={busy}
            className="text-xs text-[var(--fg-dim)] hover:text-[var(--signal-ink)]"
          >
            Delete draft
          </button>
          <a
            href={admin.documentPdf(doc.id)}
            target="_blank"
            rel="noreferrer"
            className="px-3 py-2 text-sm text-[var(--fg-dim)] hover:text-[var(--fg)]"
          >
            Preview PDF ↗
          </a>
          <button
            type="button"
            onClick={() => save()}
            disabled={busy}
            className="btn-secondary"
          >
            {busy ? "Working…" : "Save draft"}
          </button>
          <button
            type="button"
            onClick={issue}
            disabled={busy}
            className="btn-primary"
          >
            Issue
          </button>
        </div>
      </div>
    </div>
  );
}

/** An issued document: what was sent, and what has come back against it. */
/**
 * A discount on the whole document: none, a percentage, or a fixed sum.
 * Taken off before VAT, the way a Moroccan invoice shows a "Remise".
 */
function DiscountFields({
  input,
  currency,
  error,
  onChange,
}: {
  input: DocumentInput;
  currency: string;
  error?: string;
  onChange: (change: Partial<DocumentInput>) => void;
}) {
  const kind = input.discount_type;
  const choices: { value: DiscountType | null; label: string }[] = [
    { value: null, label: "No discount" },
    { value: "percent", label: "%" },
    { value: "amount", label: currency },
  ];

  return (
    <div className="mt-6 grid gap-5 sm:grid-cols-[auto_10rem_1fr] sm:items-start">
      <Field label="Discount" hint="Taken off before VAT" group>
        <div role="radiogroup" aria-label="Discount" className="flex border border-[var(--hairline)] bg-[var(--panel)]">
          {choices.map((ch) => (
            <button
              key={ch.label}
              type="button"
              role="radio"
              aria-checked={kind === ch.value}
              onClick={() =>
                onChange(
                  ch.value
                    ? { discount_type: ch.value }
                    : { discount_type: null, discount_value: null, discount_label: null },
                )
              }
              className={`px-3 py-2 text-xs whitespace-nowrap ${
                kind === ch.value
                  ? "bg-[var(--fg)] text-[var(--ground)]"
                  : "text-[var(--fg-dim)] hover:text-[var(--fg)]"
              }`}
            >
              {ch.label}
            </button>
          ))}
        </div>
      </Field>
      {kind && (
        <>
          <Field label={kind === "percent" ? "Percent" : `Amount (${currency})`} error={error}>
            <input
              inputMode="decimal"
              autoFocus
              className="admin-input tabular-nums"
              placeholder={kind === "percent" ? "10" : "500"}
              value={input.discount_value ?? ""}
              aria-invalid={!!error}
              onChange={(e) => onChange({ discount_value: e.target.value || null })}
            />
          </Field>
          <Field label="Shown as" hint="On the PDF. “Remise” when empty">
            <input
              className="admin-input"
              maxLength={120}
              placeholder="Remise fidélité"
              value={input.discount_label ?? ""}
              onChange={(e) => onChange({ discount_label: e.target.value || null })}
            />
          </Field>
        </>
      )}
    </div>
  );
}

/**
 * Which of the client's numbers this send goes to: one, or several at once.
 *
 * An invoice often has to reach two people — the owner and whoever pays — so
 * the field takes a set. It is one line that holds the chosen numbers as
 * slips of paper and a search box after them: type a label ("Accounts") or
 * part of a number, and the list narrows; a click or Enter adds that number to
 * the send, the list stays open for the next one. Each slip comes off with its
 * own × or with Backspace in an empty search. The primary starts on the send,
 * and the whole choice is for this send only, never written back.
 */
function PhoneMultiChoice({
  phones,
  values,
  onChange,
}: {
  phones: ClientPhone[];
  values: string[];
  onChange: (numbers: string[]) => void;
}) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [manualOpen, setManualOpen] = useState(phones.length === 0);
  const [extra, setExtra] = useState("");
  const boxRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const labelOf = (number: string) => {
    const phone = phones.find((p) => p.number === number);
    if (!phone) return "Other";
    return phone.label || (phone.is_primary ? "Default" : "Number");
  };
  const isPrimary = (number: string) =>
    phones.find((p) => p.number === number)?.is_primary ?? false;

  const needle = query.trim().toLowerCase();
  const remaining = phones.filter((p) => !values.includes(p.number));
  const matches = needle
    ? remaining.filter((p) =>
        `${labelOf(p.number)} ${p.number}`.toLowerCase().includes(needle)
      )
    : remaining;

  // Picking a number takes its row out of the list, and a click whose own row
  // vanishes mid-dispatch reaches the page a second time, on whatever took its
  // place — which can be the cross of the chip that just appeared. So the
  // change waits until the click is over, and a removal is never taken in the
  // instant after an addition.
  const justAdded = useRef(0);
  const afterClick = (change: () => void) => setTimeout(change, 0);

  const add = (number: string) => {
    const clean = number.trim();
    if (!clean || values.includes(clean)) return;
    justAdded.current = Date.now();
    onChange([...values, clean]);
    setQuery("");
    setActive(0);
  };
  const remove = (number: string) => {
    if (Date.now() - justAdded.current < 400) return;
    onChange(values.filter((v) => v !== number));
  };

  // A click anywhere else on the page puts the list away.
  useEffect(() => {
    if (!open) return;
    const onDown = (event: MouseEvent) => {
      if (boxRef.current && !boxRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [open]);

  return (
    <div className="flex flex-col gap-2">
      <div ref={boxRef} className="relative">
        <div
          role="group"
          aria-label="Numbers this invoice goes to"
          onClick={() => {
            inputRef.current?.focus();
            setOpen(true);
          }}
          className="flex min-h-[2.6rem] cursor-text flex-wrap items-stretch gap-1.5 border border-[var(--hairline)] bg-[var(--ground)] p-1.5 focus-within:border-[var(--link)]"
        >
          {values.map((number) => (
            <span
              key={number}
              className={`inline-flex items-stretch bg-[var(--panel)] ${
                isPrimary(number)
                  ? "border border-[var(--link)]"
                  : "border border-[var(--hairline)]"
              }`}
            >
              <span className="flex flex-col px-2 py-1 leading-tight">
                <span className="text-[0.7rem] text-[var(--fg-dim)]">
                  {labelOf(number)}
                </span>
                <span className="tabular-nums text-[0.8rem] text-[var(--fg)]">
                  {number}
                </span>
              </span>
              <button
                type="button"
                aria-label={`Remove ${labelOf(number)} ${number} from this send`}
                onMouseDown={(event) => {
                  event.stopPropagation();
                  event.preventDefault();
                  remove(number);
                }}
                className="border-l border-[var(--hairline)] px-1.5 text-sm leading-none text-[var(--fg-faint)] hover:text-[var(--signal-ink)]"
              >
                ×
              </button>
            </span>
          ))}
          <input
            ref={inputRef}
            role="combobox"
            aria-expanded={open}
            aria-controls="phone-multi-options"
            aria-autocomplete="list"
            aria-activedescendant={
              open && matches[active] ? `phone-multi-option-${active}` : undefined
            }
            aria-label="Search the client's numbers by label"
            className="min-w-[7rem] flex-1 bg-transparent px-1 py-1 text-sm text-[var(--fg)] outline-none placeholder:text-[var(--fg-faint)]"
            placeholder={values.length ? "Add another…" : "Search by label…"}
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setActive(0);
              setOpen(true);
            }}
            onFocus={() => setOpen(true)}
            onKeyDown={(event) => {
              if (event.key === "ArrowDown") {
                event.preventDefault();
                setOpen(true);
                setActive((i) => Math.min(i + 1, Math.max(matches.length - 1, 0)));
              } else if (event.key === "ArrowUp") {
                event.preventDefault();
                setActive((i) => Math.max(i - 1, 0));
              } else if (event.key === "Enter") {
                if (open && matches[active]) {
                  event.preventDefault();
                  add(matches[active].number);
                }
              } else if (event.key === "Escape") {
                setOpen(false);
              } else if (
                event.key === "Backspace" &&
                query === "" &&
                values.length > 0
              ) {
                event.preventDefault();
                remove(values[values.length - 1]);
              }
            }}
          />
        </div>
        {open && (
          <div className="mt-1 border border-[var(--hairline)] bg-[var(--ground)]">
            <p className="flex items-center justify-between gap-3 border-b border-[var(--hairline)] px-3 py-1.5 text-[0.7rem] text-[var(--fg-dim)]">
              <span>
                {needle
                  ? `${matches.length} ${matches.length === 1 ? "match" : "matches"}`
                  : "The client's numbers"}
              </span>
              <span>
                {values.length} of {phones.length} on this send
              </span>
            </p>
            <ul
              id="phone-multi-options"
              role="listbox"
              aria-multiselectable="true"
              aria-label="The client's numbers"
              className="max-h-56 overflow-y-auto"
            >
              {matches.map((phone, index) => {
                const on = values.includes(phone.number);
                return (
                  <li
                    key={phone.id ?? phone.number}
                    id={`phone-multi-option-${index}`}
                    role="option"
                    aria-selected={on}
                    onMouseEnter={() => setActive(index)}
                    onClick={() => {
                      const number = phone.number;
                      afterClick(() => (on ? remove(number) : add(number)));
                    }}
                    className={`flex cursor-pointer items-center gap-3 border-l-2 px-3 py-2 ${
                      index === active
                        ? "border-[var(--link)] bg-[var(--panel)]"
                        : "border-transparent"
                    }`}
                  >
                    <span className="w-3 text-center font-mono text-[0.7rem] text-[var(--link)]">
                      {on ? "✓" : ""}
                    </span>
                    <span className="flex-1">
                      <span className="block text-[0.7rem] text-[var(--fg-dim)]">
                        {labelOf(phone.number)}
                        {phone.is_primary ? " · default" : ""}
                      </span>
                      <span className="block tabular-nums text-sm text-[var(--fg)]">
                        {phone.number}
                      </span>
                    </span>
                    <span className="text-[0.7rem] text-[var(--fg-dim)]">
                      {on ? "remove" : "add"}
                    </span>
                  </li>
                );
              })}
              {matches.length === 0 && (
                <li className="px-3 py-3 text-sm text-[var(--fg-faint)]">
                  {needle
                    ? `No number matches “${query.trim()}”.`
                    : "Every number on file is already on this send."}
                </li>
              )}
            </ul>
            <div className="border-t border-[var(--hairline)] px-3 py-2">
              {manualOpen ? (
                <div className="flex items-center gap-2">
                  <input
                    autoFocus
                    className="admin-input tabular-nums"
                    inputMode="tel"
                    maxLength={30}
                    placeholder="0612345678"
                    aria-label="Another number to send to"
                    value={extra}
                    onChange={(event) => setExtra(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" && extra.trim()) {
                        event.preventDefault();
                        add(extra);
                        setExtra("");
                        setManualOpen(false);
                      }
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (extra.trim()) {
                        add(extra);
                        setExtra("");
                        setManualOpen(false);
                      }
                    }}
                    className="font-mono text-[0.6rem] uppercase tracking-[0.12em] text-[var(--link)]"
                  >
                    Add
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setManualOpen(true)}
                  className="text-xs text-[var(--fg-dim)] hover:text-[var(--link)]"
                >
                  + A number that is not on file
                </button>
              )}
            </div>
          </div>
        )}
      </div>
      <p
        aria-live="polite"
        className="text-xs text-[var(--fg-dim)]"
      >
        {values.length === 0
          ? "Choose at least one number"
          : phones.length > 0
            ? `${values.length} of ${phones.length} numbers on this send`
            : `${values.length} number${values.length > 1 ? "s" : ""} on this send`}
      </p>
    </div>
  );
}

/**
 * The issued invoice, sent to the client on WhatsApp with the same PDF as
 * "Open the PDF". The number defaults to the client's and can be changed
 * for this one send — to the person who actually pays, say.
 */
function SendInvoiceOnWhatsApp({
  open,
  setOpen,
  doc,
  clientPhone,
  clientPhones,
}: {
  /** One way of sending is open at a time: two Send buttons is one too many. */
  open: boolean;
  setOpen: (open: boolean) => void;
  doc: BillingDocument;
  clientPhone: string | null;
  clientPhones: ClientPhone[];
}) {
  const [to, setTo] = useState<string[]>([]);
  // The client's numbers can arrive after this panel does, so the primary is
  // put on the send as soon as there is one — and never again once the sender
  // has made a choice of their own.
  const picked = useRef(false);
  useEffect(() => {
    if (picked.current || to.length > 0) return;
    const seed =
      clientPhones.find((p) => p.is_primary)?.number ??
      clientPhone ??
      clientPhones[0]?.number ??
      null;
    if (seed) setTo([seed]);
  }, [clientPhones, clientPhone, to.length]);
  const [busy, setBusy] = useState(false);
  const [sentTo, setSentTo] = useState<string[] | null>(null);
  const ask = useConfirm();
  const toast = useToast();

  async function send() {
    const numbers = to.map((n) => n.trim()).filter(Boolean);
    if (numbers.length === 0 || busy) return;
    if (
      !(await ask({
        title:
          numbers.length === 1
            ? `Send ${doc.number} on WhatsApp?`
            : `Send ${doc.number} to ${numbers.length} numbers on WhatsApp?`,
        body: [
          `To ${numbers.join(", ")}, with the invoice PDF attached.`,
          "The client must have agreed to receive WhatsApp messages from you.",
        ],
        confirmLabel: numbers.length === 1 ? "Send" : `Send to ${numbers.length}`,
      }))
    ) {
      return;
    }
    setBusy(true);
    const sent: string[] = [];
    const failed: string[] = [];
    let why = "";
    try {
      for (const number of numbers) {
        try {
          const r = await admin.sendInvoiceWhatsApp(doc.id, number);
          sent.push(r.sent_to);
        } catch (e) {
          if (e instanceof Error) why = e.message;
          failed.push(number);
        }
      }
      if (sent.length) {
        setSentTo(sent);
        toast.success(
          sent.length === 1
            ? `${doc.number} sent on WhatsApp to +${sent[0]}.`
            : `${doc.number} sent on WhatsApp to ${sent.length} numbers: ${sent.map((n) => `+${n}`).join(", ")}.`
        );
        if (!failed.length) setOpen(false);
      }
      if (failed.length) {
        // Those that went are off the list, so Send again only goes to the rest.
        if (sent.length) setTo(failed);
        toast.error(`${doc.number} was not sent to ${failed.join(", ")}. ${why}`.trim());
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="contents">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className={`${ACT} ${open ? "border-[var(--link)] text-[var(--link)]" : ""}`}
      >
        Send on WhatsApp
      </button>
      {open && (
        <div className="order-1 w-full border border-[var(--hairline)] bg-[var(--panel)] p-4">
          <p className="font-mono text-[0.75rem] uppercase tracking-[0.14em] text-[var(--fg-faint)]">
            Send on WhatsApp
          </p>
          <div className="mt-3">
            <Field
              label="To"
              group
              hint={
                clientPhones.length > 0
                  ? "One or several of the client's numbers; this choice is for this send only."
                  : clientPhone
                    ? "The client's number; this choice is for this send only."
                    : "This client has no number on file."
              }
            >
              <PhoneMultiChoice
                phones={clientPhones}
                values={to}
                onChange={(numbers) => {
                  picked.current = true;
                  setTo(numbers);
                }}
              />
            </Field>
          </div>
          <div className="mt-3 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="px-2 py-2 text-sm text-[var(--fg-dim)] hover:text-[var(--fg)]"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={send}
              disabled={busy || to.filter((n) => n.trim()).length === 0}
              className="btn-primary"
            >
              {busy ? "Sending…" : "Send"}
            </button>
          </div>
        </div>
      )}
      {sentTo && (
        <p className="order-2 w-full text-xs text-[var(--link)]">
          Sent on WhatsApp to {sentTo.map((n) => `+${n}`).join(", ")} just now.
        </p>
      )}
      {/* How far the last one got, from WhatsApp's own receipts. */}
      {!sentTo && doc.whatsapp && (
        <p
          className={`order-2 w-full text-xs ${doc.whatsapp.status === "failed" ? "text-[var(--signal-ink)]" : "text-[var(--fg-faint)]"}`}
        >
          Sent on WhatsApp
          {doc.whatsapp.sent_at
            ? ` ${new Date(doc.whatsapp.sent_at).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}`
            : ""}
          {" · "}
          {doc.whatsapp.status === "read"
            ? "read ✓✓"
            : doc.whatsapp.status === "delivered"
              ? "delivered ✓✓"
              : doc.whatsapp.status === "failed"
                ? `not delivered${doc.whatsapp.error ? ` — ${doc.whatsapp.error}` : ""}`
                : "sent ✓"}
        </p>
      )}
    </div>
  );
}

/**
 * The same invoice by email, with the same PDF. The address defaults to the
 * client's and can be changed for this one send. Answers come back to the
 * agency's own address, not to the one it is sent from.
 */
function SendInvoiceByEmail({
  open,
  setOpen,
  doc,
  clientEmail,
  onSent,
}: {
  open: boolean;
  setOpen: (open: boolean) => void;
  doc: BillingDocument;
  clientEmail: string | null;
  onSent: (next: BillingDocument) => void;
}) {
  const [to, setTo] = useState(clientEmail ?? "");
  const [busy, setBusy] = useState(false);
  const toast = useToast();

  async function send() {
    const address = to.trim();
    if (!address || busy) return;
    setBusy(true);
    try {
      const r = await admin.sendInvoiceEmail(doc.id, address);
      onSent(r.document);
      toast.success(`${doc.number} emailed to ${r.sent_to}.`);
      setOpen(false);
    } catch (e) {
      toast.error(e, "It was not sent.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="contents">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className={`${ACT} ${open ? "border-[var(--link)] text-[var(--link)]" : ""}`}
      >
        Send by email
      </button>
      {open && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            send();
          }}
          className="order-1 w-full border border-[var(--hairline)] bg-[var(--panel)] p-4"
        >
          <Field
            label="Email the invoice to"
            hint={clientEmail ? "The client's address; change it for this send only." : "This client has no email on file."}
          >
            <input
              className="admin-input"
              type="email"
              required
              maxLength={190}
              value={to}
              onChange={(e) => setTo(e.target.value)}
            />
          </Field>
          <p className="mt-2 text-xs text-[var(--fg-faint)]">A short message in French, with the invoice PDF attached.</p>
          <div className="mt-3 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="px-2 py-2 text-sm text-[var(--fg-dim)] hover:text-[var(--fg)]"
            >
              Cancel
            </button>
            <button type="submit" disabled={busy || !to.trim()} className={ACT_PRIMARY}>
              {busy ? "Sending…" : "Send"}
            </button>
          </div>
        </form>
      )}
      {doc.emailed_at && (
        <p className="order-2 w-full text-xs text-[var(--fg-dim)]">
          Emailed {day(doc.emailed_at.slice(0, 10))}
          {doc.emailed_to ? ` to ${doc.emailed_to}` : ""}
        </p>
      )}
    </div>
  );
}

const ACT =
  "btn-secondary";
const ACT_PRIMARY =
  "btn-primary";
const ACT_HOT =
  "btn-secondary border-[var(--color-signal)] bg-[var(--color-signal-wash)] text-[var(--signal-ink)]";

/** One line that says where an issued document stands, in time. */
function issuedSentence(doc: BillingDocument): { head: string; hot: boolean; tail: string | null } {
  if (doc.type === "quote") {
    if (doc.status === "accepted") {
      return { head: `${money(doc.totals.total, doc.currency)} quoted - accepted.`, hot: false, tail: null };
    }
    if (doc.status === "declined") {
      return { head: `${money(doc.totals.total, doc.currency)} quoted - declined.`, hot: false, tail: null };
    }
    const tail = doc.whatsapp?.sent_at
      ? `Sent on WhatsApp ${day(doc.whatsapp.sent_at.slice(0, 10))}${
          doc.whatsapp.status === "read"
            ? " - read ✓✓"
            : doc.whatsapp.status === "delivered"
              ? " - delivered ✓✓"
              : doc.whatsapp.status === "failed"
                ? " - not delivered"
                : ""
        }.`
      : null;
    return { head: `${money(doc.totals.total, doc.currency)} quoted, no answer yet.`, hot: false, tail };
  }
  if (doc.settled) {
    const last = doc.payments[doc.payments.length - 1];
    const extra = Number(doc.totals.paid) - Number(doc.totals.total);
    return {
      head: `Paid in full${last ? ` on ${day(last.paid_on)}` : ""}.`,
      hot: false,
      tail: extra >= 0.005 ? `They paid ${money(String(extra), doc.currency)} more than the total.` : null,
    };
  }
  const t = today();
  const lateDays = doc.due_date && doc.due_date < t ? daysBetween(doc.due_date, t) : 0;
  const when =
    lateDays > 0
      ? `due ${day(doc.due_date as string)}, ${lateDays} ${lateDays === 1 ? "day" : "days"} late`
      : doc.due_date
        ? daysBetween(t, doc.due_date) === 0
          ? "due today"
          : `due in ${daysBetween(t, doc.due_date)} days`
        : "with no due date set";
  const head = `${money(doc.totals.due, doc.currency)} left of ${money(doc.totals.total, doc.currency)} - ${when}.`;
  const tail = doc.reminders_sent
    ? `${doc.reminders_sent === 1 ? "One reminder" : `${doc.reminders_sent} reminders`} sent${
        doc.last_reminded_at ? `, last on ${day(doc.last_reminded_at.slice(0, 10))}` : ""
      }, no answer yet.`
    : "No reminder sent yet.";
  return { head, hot: lateDays > 0, tail };
}

function IssuedPanel({
  doc,
  clientPhone,
  clientPhones,
  clientEmail,
  mayManage,
  onChanged,
  onCreated,
  onDeleted,
}: {
  doc: BillingDocument;
  clientPhone: string | null;
  clientPhones: ClientPhone[];
  clientEmail: string | null;
  /** Without it the paper is only read. */
  mayManage: boolean;
  onChanged: (next: BillingDocument) => void;
  onCreated: (...docs: BillingDocument[]) => void;
  onDeleted: () => void;
}) {
  const [tool, setTool] = useState<"amend" | "credit" | "history" | null>(null);
  const [sending, setSending] = useState<"email" | "whatsapp" | null>(null);
  const [amount, setAmount] = useState(doc.totals.due);
  const [paidOn, setPaidOn] = useState(today());
  const [method, setMethod] = useState<PaymentMethod>("transfer");
  const [reference, setReference] = useState("");
  // On by default when there is a number to send it to.
  const [confirmOnWhatsApp, setConfirmOnWhatsApp] = useState(
    !!clientPhone || clientPhones.length > 0
  );
  const [confirmTo, setConfirmTo] = useState<string[]>([]);
  // The client's numbers can arrive after this form does, so the primary is
  // put on the confirmation as soon as there is one — and never again once
  // the sender has made a choice of their own.
  const picked = useRef(false);
  useEffect(() => {
    if (picked.current || confirmTo.length > 0) return;
    const seed =
      clientPhones.find((p) => p.is_primary)?.number ??
      clientPhone ??
      clientPhones[0]?.number ??
      null;
    if (seed) setConfirmTo([seed]);
  }, [clientPhones, clientPhone, confirmTo.length]);
  // Email is on by default only when WhatsApp cannot be, so nobody is told twice unasked.
  const [confirmByEmail, setConfirmByEmail] = useState(!clientPhone && !!clientEmail);
  const [confirmEmail, setConfirmEmail] = useState(clientEmail ?? "");
  const ask = useConfirm();
  const [busy, setBusy] = useState(false);
  const toast = useToast();

  /**
   * Tells the client the money arrived. A failure here does not undo the
   * payment: it is recorded either way, and can be confirmed again from
   * its row.
   */
  async function confirmPayment(paymentId: number, numbers: string[]) {
    const sent: string[] = [];
    const failed: string[] = [];
    let why = "";
    for (const number of numbers) {
      try {
        const r = await admin.sendPaymentWhatsApp(paymentId, number);
        onChanged(r.document);
        sent.push(r.sent_to);
      } catch (e) {
        if (e instanceof Error) why = e.message;
        failed.push(number);
      }
    }
    if (sent.length) {
      toast.success(
        sent.length === 1
          ? `Payment confirmation sent on WhatsApp to +${sent[0]}.`
          : `Payment confirmation sent on WhatsApp to ${sent.length} numbers: ${sent.map((n) => `+${n}`).join(", ")}.`
      );
    }
    if (failed.length) {
      toast.error(
        `The payment is recorded, but the confirmation was not sent to ${failed.join(", ")}. ${why}`.trim(),
      );
    }
  }

  async function confirmPaymentByEmail(paymentId: number, to: string) {
    try {
      const r = await admin.sendPaymentEmail(paymentId, to);
      onChanged(r.document);
      toast.success(`Payment confirmation emailed to ${r.sent_to}.`);
    } catch (e) {
      toast.error(e, "The email confirmation was not sent.");
    }
  }

  /** `done` is what the alert says once it worked. */
  async function run(work: () => Promise<BillingDocument>, done?: string) {
    setBusy(true);
    try {
      onChanged(await work());
      if (done) toast.success(done);
    } catch (e) {
      toast.error(e, "That did not work.");
    } finally {
      setBusy(false);
    }
  }

  const canBePaid = mayManage && doc.type === "invoice" && doc.status === "sent" && !doc.settled;

  const typeLabel = doc.type === "quote" ? "Quote" : doc.type === "credit_note" ? "Credit note" : "Invoice";
  const [view, setView] = useState<"doc" | "pay">("doc");
  const s = state(doc);
  const sentence = issuedSentence(doc);
  if (view === "pay") {
    return (
      <div>
        <div className="max-h-[calc(100dvh-10rem)] overflow-y-auto px-6 pt-6 pb-4">
          <p className="font-mono text-[0.75rem] uppercase tracking-[0.14em] text-[var(--fg-faint)]">
            Record a payment
          </p>
          <h3 className="mt-1 font-display text-xl font-semibold tracking-[-0.01em]">
            {doc.number ?? "Invoice"}
          </h3>
          <p className="mt-1 text-sm text-[var(--fg-dim)]">
            {money(doc.totals.due, doc.currency)} still owed
          </p>
          <div className="mt-4 flex flex-col gap-3">
            <Field label={`Amount (${doc.currency})`}>
              <input
                inputMode="decimal"
                className="admin-input tabular-nums"
                value={amount}
                aria-invalid={!!amount && !isAmount(amount)}
                onChange={(e) => setAmount(e.target.value)}
              />
            </Field>
            <Field label="Date">
              <DateInput
                className="admin-input"
                value={paidOn}
                onChange={(e) => setPaidOn(e.target.value)}
              />
            </Field>
            <Field label="How">
              <select
                className="admin-input"
                value={method}
                onChange={(e) => setMethod(e.target.value as PaymentMethod)}
              >
                {PAYMENT_METHODS.map((m) => (
                  <option key={m} value={m}>
                    {m[0].toUpperCase() + m.slice(1)}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Reference" hint="Cheque number, transfer note">
              <input
                className="admin-input"
                maxLength={120}
                value={reference}
                onChange={(e) => setReference(e.target.value)}
              />
            </Field>
            <label className="flex cursor-pointer items-start gap-2 text-xs text-[var(--fg-dim)]">
              <input
                type="checkbox"
                className="mt-0.5"
                checked={confirmOnWhatsApp}
                onChange={(e) => setConfirmOnWhatsApp(e.target.checked)}
              />
              <span>Confirm it to the client on WhatsApp, with the updated invoice</span>
            </label>
            {confirmOnWhatsApp && (
              <Field
                label="To"
                group
                hint={
                  clientPhones.length > 0
                    ? "One or several of the client's numbers; this choice is for this confirmation only."
                    : clientPhone
                      ? "The client's number; this choice is for this confirmation only."
                      : "This client has no number on file."
                }
              >
                <PhoneMultiChoice
                  phones={clientPhones}
                  values={confirmTo}
                  onChange={(numbers) => {
                    picked.current = true;
                    setConfirmTo(numbers);
                  }}
                />
              </Field>
            )}
            <label className="flex cursor-pointer items-start gap-2 text-xs text-[var(--fg-dim)]">
              <input
                type="checkbox"
                className="mt-0.5"
                checked={confirmByEmail}
                onChange={(e) => setConfirmByEmail(e.target.checked)}
              />
              <span>Confirm it to the client by email, with the updated invoice</span>
            </label>
            {confirmByEmail && (
              <Field label="Email" hint={clientEmail ? undefined : "This client has no email on file."}>
                <input
                  className="admin-input"
                  type="email"
                  maxLength={190}
                  value={confirmEmail}
                  onChange={(e) => setConfirmEmail(e.target.value)}
                />
              </Field>
            )}
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--hairline)] px-6 py-3">
          <button
            type="button"
            onClick={() => setView("doc")}
            className="text-xs text-[var(--fg-dim)] hover:text-[var(--fg)]"
          >
            ← Back to the invoice
          </button>
          <button
            type="button"
            disabled={busy || amountOf(amount) <= 0 || (confirmOnWhatsApp && confirmTo.filter((n) => n.trim()).length === 0) || (confirmByEmail && !confirmEmail.trim())}
            onClick={async () => {
              if (!(await confirmOverpayment(ask, amount, doc.totals.due, doc.currency))) return;
              const before = new Set(doc.payments.map((p) => p.id));
              let added: number | null = null;
              await run(async () => {
                const next = await admin.addPayment(doc.id, {
                  amount: decimal(amount),
                  paid_on: paidOn,
                  method,
                  reference: reference || null,
                });
                setReference("");
                setAmount(next.totals.due);
                added = next.payments.find((p) => !before.has(p.id))?.id ?? null;
                return next;
              }, "Payment recorded.");
              // Refused: the form stays, with what was typed.
              if (added === null) return;
              setView("doc");
              if (added !== null && confirmOnWhatsApp) {
                setBusy(true);
                await confirmPayment(added, confirmTo.map((n) => n.trim()).filter(Boolean));
                setBusy(false);
              }
              if (added !== null && confirmByEmail) {
                setBusy(true);
                await confirmPaymentByEmail(added, confirmEmail.trim());
                setBusy(false);
              }
            }}
            className="btn-primary"
          >
            {busy ? "Saving…" : "Record it"}
          </button>
        </div>
      </div>
    );
  }
  return (
    <div>
      <div className="max-h-[calc(100dvh-10rem)] overflow-y-auto px-6 pt-6 pb-4">
        <p className="font-mono text-[0.75rem] uppercase tracking-[0.14em] text-[var(--fg-faint)]">
          {typeLabel}
        </p>
        <h3 className="mt-1 flex flex-wrap items-center gap-3 font-display text-xl font-semibold tracking-[-0.01em]">
          {doc.number ?? typeLabel}
          <span
            className={`rounded-full px-2 py-0.5 font-mono text-[0.75rem] font-normal uppercase tracking-[0.1em] ${s.chip}`}
          >
            {s.label}
          </span>
        </h3>
        <p className="mt-1 text-sm text-[var(--fg-dim)]">
          {[doc.subject, doc.issue_date ? `issued ${day(doc.issue_date)}` : null].filter(Boolean).join(" · ")}
        </p>

        {mayManage && doc.client_details_changed && (
          <div className="border border-[var(--color-signal)] bg-[var(--panel)] p-4 text-xs">
            <p className="text-[var(--fg)]">
              The client&apos;s details changed after this was issued. The PDF still shows the old ones.
            </p>
            <button
              type="button"
              disabled={busy}
              onClick={async () => {
                if (
                  await ask({
                    title: `Update the client on ${doc.number ?? `this ${doc.type}`}?`,
                    body: [
                      "Their current name, address, ICE and email are copied into it.",
                      "The number, the date and the lines stay as they are. If the client already has the old PDF, send them the new one.",
                    ],
                    confirmLabel: "Update",
                  })
                ) {
                  run(() => admin.refreshDocumentClient(doc.id), "Client details updated on the PDF.");
                }
              }}
              className="btn-secondary mt-3"
            >
              Update client details
            </button>
          </div>
        )}

        <p className="mt-4 text-sm leading-relaxed">
          <span className={sentence.hot ? "font-medium text-[var(--signal-ink)]" : "font-medium"}>
            {sentence.head}
          </span>
          {sentence.tail ? <span className="text-[var(--fg-dim)]"> {sentence.tail}</span> : null}
        </p>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          {canBePaid && (
            <button type="button" className={ACT_PRIMARY} onClick={() => setView("pay")}>
              Record a payment
            </button>
          )}
          {canBePaid && clientPhone && (
            <button
              type="button"
              disabled={busy}
              onClick={async () => {
                if (
                  await ask({
                    title: "Remind the client on WhatsApp?",
                    body: [
                      `To ${clientPhone}: the invoice with ${money(doc.totals.due, doc.currency)} still to pay and its due date.`,
                      doc.reminders_sent ? `${doc.reminders_sent} reminder(s) were already sent.` : "No reminder has been sent yet.",
                    ],
                    confirmLabel: "Send",
                  })
                ) {
                  run(() => admin.remindDocument(doc.id), "Reminder sent on WhatsApp.");
                }
              }}
              className={doc.overdue ? ACT_HOT : ACT}
            >
              Remind{doc.reminders_sent ? ` (${doc.reminders_sent} sent)` : ""}
            </button>
          )}
          {mayManage && doc.type === "invoice" && doc.status === "sent" && doc.number && (
            <>
              <SendInvoiceByEmail
                open={sending === "email"}
                setOpen={(o) => setSending(o ? "email" : null)}
                doc={doc}
                clientEmail={clientEmail}
                onSent={onChanged}
              />
              <SendInvoiceOnWhatsApp
                open={sending === "whatsapp"}
                setOpen={(o) => setSending(o ? "whatsapp" : null)}
                doc={doc} clientPhone={clientPhone} clientPhones={clientPhones} />
            </>
          )}
          <a href={admin.documentPdf(doc.id)} target="_blank" rel="noreferrer" className={ACT}>
            Open the PDF ↗
          </a>
          {mayManage && doc.type === "quote" && doc.status === "sent" && (
            <>
              <button
                type="button"
                disabled={busy}
                onClick={() => run(() => admin.setDocumentStatus(doc.id, "accepted"), "Marked accepted.")}
                className={ACT_PRIMARY}
              >
                Mark accepted
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => run(() => admin.setDocumentStatus(doc.id, "declined"), "Marked declined.")}
                className={ACT}
              >
                Mark declined
              </button>
            </>
          )}
        </div>

        <div className="mt-5 grid gap-5 sm:grid-cols-[1fr_13rem]">
          <div>
            <ul className="border border-[var(--hairline)] bg-[var(--panel)]">
              {doc.items.map((item) => (
                <li
                  key={item.id}
                  className="flex flex-wrap items-baseline justify-between gap-4 border-b border-[var(--hairline)] px-4 py-3 text-sm last:border-b-0"
                >
                  <span className="min-w-0">{item.description}</span>
                  <span className="shrink-0 tabular-nums text-[var(--fg-dim)]">
                    {Number(item.quantity) !== 1 ? `${item.quantity} × ` : ""}
                    {money(item.unit_price, doc.currency)}
                  </span>
                </li>
              ))}
            </ul>

            {doc.payments.length > 0 && (
              <ul className="mt-5 text-sm">
                {doc.payments.map((p) => (
                  <li
                    key={p.id}
                    className="flex flex-wrap items-baseline justify-between gap-3 border-b border-[var(--hairline)] py-2"
                  >
                    <span className="text-[var(--fg-dim)]">
                      {day(p.paid_on)} · {p.method}
                      {p.reference ? ` · ${p.reference}` : ""}
                    </span>
                    <span className="flex flex-wrap items-baseline gap-x-4 gap-y-1 whitespace-nowrap">
                      <span className="tabular-nums">{money(p.amount, doc.currency)}</span>
                      {p.whatsapp_sent_at ? (
                        <span
                          className="text-xs text-[#1f7a4d]"
                          title={`Confirmed on WhatsApp ${new Date(p.whatsapp_sent_at).toLocaleString("en-GB")}`}
                        >
                          ✓ WhatsApp
                        </span>
                      ) : (
                        mayManage && clientPhone && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={async () => {
                              if (
                                !(await ask({
                                  title: "Confirm this payment on WhatsApp?",
                                  body: [
                                    `To ${clientPhone}: “payment of ${money(p.amount, doc.currency)} received”, with the invoice as it now stands attached.`,
                                  ],
                                  confirmLabel: "Send",
                                }))
                              ) {
                                return;
                              }
                              setBusy(true);
                              await confirmPayment(p.id, [clientPhone]);
                              setBusy(false);
                            }}
                            className="text-xs text-[var(--link)] hover:underline disabled:opacity-40"
                          >
                            Confirm on WhatsApp
                          </button>
                        )
                      )}
                      {p.emailed_at ? (
                        <span
                          className="text-xs text-[#1f7a4d]"
                          title={`Confirmed by email ${new Date(p.emailed_at).toLocaleString("en-GB")}`}
                        >
                          ✓ Email
                        </span>
                      ) : (
                        mayManage &&
                        clientEmail &&
                        doc.status === "sent" && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={async () => {
                              if (
                                !(await ask({
                                  title: "Confirm this payment by email?",
                                  body: [
                                    `To ${clientEmail}: “payment of ${money(p.amount, doc.currency)} received”, with the invoice as it now stands attached.`,
                                  ],
                                  confirmLabel: "Send",
                                }))
                              ) {
                                return;
                              }
                              setBusy(true);
                              await confirmPaymentByEmail(p.id, clientEmail);
                              setBusy(false);
                            }}
                            className="text-xs text-[var(--link)] hover:underline disabled:opacity-40"
                          >
                            Confirm by email
                          </button>
                        )
                      )}
                      {mayManage && <button
                        type="button"
                        disabled={busy}
                        onClick={async () => {
                          if (
                            await ask({
                              title: `Remove the payment of ${money(p.amount, doc.currency)}?`,
                              body: `Received ${day(p.paid_on)} by ${p.method}. ${doc.number ?? "The invoice"} goes back to being owed that much.`,
                              confirmLabel: "Remove payment",
                              cancelLabel: "Keep it",
                              tone: "danger",
                            })
                          ) {
                            await run(() => admin.removePayment(p.id), "Payment removed.");
                          }
                        }}
                        className="tap-link text-xs text-[var(--fg-dim)] hover:text-[var(--signal-ink)]"
                      >
                        Remove
                      </button>}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <dl className="text-sm">
            {Number(doc.totals.discount) > 0 && (
              <>
                <div className="flex justify-between gap-6">
                  <dt className="text-[var(--fg-faint)]">Lines</dt>
                  <dd className="tabular-nums">{money(doc.totals.gross, doc.currency)}</dd>
                </div>
                <div className="mt-1 flex justify-between gap-6 text-[#1f7a4d]">
                  <dt>
                    {doc.discount_label || "Discount"}
                    {doc.discount_type === "percent" ? ` ${Number(doc.discount_value)}%` : ""}
                  </dt>
                  <dd className="tabular-nums">− {money(doc.totals.discount, doc.currency)}</dd>
                </div>
              </>
            )}
            <div className={`flex justify-between gap-6 ${Number(doc.totals.discount) > 0 ? "mt-1" : ""}`}>
              <dt className="text-[var(--fg-faint)]">Before VAT</dt>
              <dd className="tabular-nums">{money(doc.totals.subtotal, doc.currency)}</dd>
            </div>
            <div className="mt-1 flex justify-between gap-6">
              <dt className="text-[var(--fg-faint)]">VAT {doc.tva_rate}%</dt>
              <dd className="tabular-nums">{money(doc.totals.tva, doc.currency)}</dd>
            </div>
            <div className="mt-2 flex justify-between gap-6 border-t border-[var(--hairline)] pt-2 font-medium">
              <dt>Total</dt>
              <dd className="tabular-nums">{money(doc.totals.total, doc.currency)}</dd>
            </div>
            {Number(doc.totals.credited ?? 0) > 0 && (
              <div className="mt-1 flex justify-between gap-6">
                <dt className="text-[var(--fg-faint)]">Credit notes</dt>
                <dd className="tabular-nums">− {money(doc.totals.credited ?? "0", doc.currency)}</dd>
              </div>
            )}
            {Number(doc.totals.paid) > 0 && (
              <>
                <div className="mt-1 flex justify-between gap-6">
                  <dt className="text-[var(--fg-faint)]">Paid</dt>
                  <dd className="tabular-nums">− {money(doc.totals.paid, doc.currency)}</dd>
                </div>
                {/* Only while something is actually owed: "Still owed 0.00"
                    in red is a warning about nothing. */}
                {Number(doc.totals.due) > 0 && (
                  <div className="mt-1 flex justify-between gap-6 font-medium text-[var(--signal-ink)]">
                    <dt>Still owed</dt>
                    <dd className="tabular-nums">{money(doc.totals.due, doc.currency)}</dd>
                  </div>
                )}
              </>
            )}
          </dl>
        </div>

        {mayManage && doc.type === "invoice" && doc.status === "sent" && doc.number && (
          <details className="mt-5 border-t border-[var(--hairline)] pt-3">
            <summary className="cursor-pointer text-sm text-[var(--fg-dim)] hover:text-[var(--fg)]">
              Fix this invoice
            </summary>
            <div className="mt-3 flex flex-wrap gap-2">
              <ToolButton active={tool === "amend"} onClick={() => setTool(tool === "amend" ? null : "amend")}>
                Change prices or dates
              </ToolButton>
              <ToolButton active={tool === "credit"} onClick={() => setTool(tool === "credit" ? null : "credit")}>
                Write a credit note
              </ToolButton>
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  if (
                    await ask({
                      title: `Correct ${doc.number} with a new invoice?`,
                      body: [
                        "A credit note cancels this invoice in full, and a fresh draft copy is made for you to fix and issue under a new number.",
                        "Both start as drafts. Nothing reaches the client until you issue and send them.",
                      ],
                      confirmLabel: "Make them",
                    })
                  ) {
                    setBusy(true);
                    admin.correctDocument(doc.id).then(
                      (r) => {
                        onCreated(r.credit_note, r.replacement);
                        toast.success("Credit note and replacement draft made.");
                      },
                      (e) => {
                        toast.error(e, "Could not correct it.");
                        setBusy(false);
                      },
                    );
                  }
                }}
                className="border border-[var(--hairline)] px-3 py-2 text-left text-xs hover:border-[var(--fg)] disabled:opacity-40"
              >
                Cancel it and start a new one
              </button>
              <ToolButton active={tool === "history"} onClick={() => setTool(tool === "history" ? null : "history")}>
                History of changes
              </ToolButton>
            </div>
          </details>
        )}

        {tool && (
          <div className="mt-6">
            {tool === "amend" && (
              <AmendForm doc={doc} onSaved={onChanged} onClose={() => setTool("history")} />
            )}
            {tool === "credit" && (
              <CreditNoteForm doc={doc} onCreated={(n) => onCreated(n)} onClose={() => setTool(null)} />
            )}
            {tool === "history" && <RevisionHistory doc={doc} />}
          </div>
        )}

        {mayManage && <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          {doc.status !== "cancelled" ? (
            <button
              type="button"
              disabled={busy}
              onClick={async () => {
                if (
                  await ask({
                    title: `Cancel ${doc.number ?? `this ${doc.type}`}?`,
                    body: "It keeps its number and stays in the list, marked cancelled.",
                    confirmLabel: "Cancel it",
                    cancelLabel: "Keep it",
                  })
                ) {
                  run(() => admin.setDocumentStatus(doc.id, "cancelled"), `${doc.number ?? "It"} is cancelled.`);
                }
              }}
              className="text-xs text-[var(--fg-dim)] hover:text-[var(--signal-ink)]"
            >
              Cancel this {doc.type}
            </button>
          ) : (
            <span />
          )}

          {/* Deleting an issued document leaves a hole in the numbering,
              so the question says exactly that, and exactly what else
              disappears with it. */}
          <button
            type="button"
            disabled={busy}
            onClick={async () => {
              const parts = [
                doc.payments.length > 0
                  ? `The ${doc.payments.length === 1 ? "payment" : `${doc.payments.length} payments`} recorded against it go too.`
                  : null,
                doc.number
                  ? `${doc.number} will be missing from the numbering, which is the first thing an inspector asks about. Cancelling keeps the number and marks it cancelled.`
                  : null,
              ].filter((p): p is string => Boolean(p));

              if (
                await ask({
                  title: `Delete ${doc.number ?? `this ${doc.type}`} for good?`,
                  body: parts,
                  confirmLabel: "Delete",
                  tone: "danger",
                })
              ) {
                setBusy(true);
                admin.removeDocument(doc.id).then(
                  () => {
                    onDeleted();
                    toast.success(`${doc.number ?? `The ${doc.type}`} deleted.`);
                  },
                  (e) => {
                    toast.error(e, "Could not delete it.");
                    setBusy(false);
                  },
                );
              }
            }}
            className="text-xs text-[var(--fg-faint)] hover:text-[var(--signal-ink)]"
          >
            Delete
          </button>
        </div>}
      </div>
      <ModalFoot />
    </div>
  );
}

function ToolButton({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-expanded={active}
      className={`border px-3 py-2 text-left text-xs hover:border-[var(--fg)] ${
        active ? "border-[var(--fg)]" : "border-[var(--hairline)]"
      }`}
    >
      {children}
    </button>
  );
}
