"use client";

import { useEffect, useState } from "react";

import { DateInput } from "@/components/admin/date-input";
import { Icon } from "@/components/admin/client-parts";
import { Field } from "@/components/admin/fields";
import { useToast } from "@/components/admin/toast";
import {
  admin,
  ApiError,
  type AmendInput,
  type BillingDocument,
  type DiscountType,
  type LineItemInput,
  type Revision,
} from "@/lib/admin/client";
import { amountOf, decimal, isAmount } from "@/lib/admin/decimal";

/**
 * What can still be done to an invoice once it has a number: change its
 * prices or dates (the number stays, every change is recorded), write a
 * credit note against it, or read the record of what changed.
 */

const money = (amount: string | number, currency: string) =>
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
    : "none";

const cents = (v: string) => Math.round(amountOf(v) * 100);

/** The total the server will work out, for the preview only: it checks again. */
function previewTotal(items: LineItemInput[], type: DiscountType | null, value: string | null, tva: string) {
  const gross = items.reduce((sum, i) => sum + Math.round(amountOf(i.quantity) * cents(i.unit_price)), 0);
  const v = amountOf(value);
  const off = !type || v <= 0 ? 0 : Math.min(gross, type === "percent" ? Math.round((gross * Math.min(v, 100)) / 100) : cents(value ?? "0"));
  const sub = gross - off;
  return sub + Math.round((sub * Number(tva || 0)) / 100);
}

export function AmendForm({
  doc,
  onSaved,
  onClose,
}: {
  doc: BillingDocument;
  onSaved: (next: BillingDocument) => void;
  onClose: () => void;
}) {
  const toast = useToast();
  const [items, setItems] = useState<LineItemInput[]>(
    doc.items.map((i) => ({ description: i.description, quantity: i.quantity, unit_price: i.unit_price })),
  );
  const [issue, setIssue] = useState(doc.issue_date ?? "");
  const [due, setDue] = useState(doc.due_date ?? "");
  const [dType, setDType] = useState<DiscountType | null>(doc.discount_type);
  const [dValue, setDValue] = useState(doc.discount_value ?? "");
  const [reason, setReason] = useState("");
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [busy, setBusy] = useState(false);

  const total = previewTotal(items, dType, dValue, doc.tva_rate);
  const floor = cents(doc.totals.paid) + cents(doc.totals.credited ?? "0");
  const tooLow = total < floor;
  const changed = total !== cents(doc.totals.total) || issue !== (doc.issue_date ?? "") || due !== (doc.due_date ?? "");

  const set = (i: number, key: keyof LineItemInput, value: string) =>
    setItems((rows) => rows.map((r, n) => (n === i ? { ...r, [key]: value } : r)));

  async function save() {
    if (items.some((i) => !isAmount(i.quantity) || !isAmount(i.unit_price))) {
      toast.error("One of the lines has a quantity or a price that is not a number.");
      return;
    }
    setBusy(true);
    setErrors({});
    const input: AmendInput = {
      issue_date: issue || null,
      due_date: due || null,
      discount_type: dType,
      discount_value: dValue ? decimal(dValue) : null,
      discount_label: doc.discount_label,
      reason: reason.trim() || null,
      items: items.map((i) => ({ ...i, quantity: decimal(i.quantity), unit_price: decimal(i.unit_price) })),
    };
    try {
      onSaved(await admin.amendDocument(doc.id, input));
      toast.success(`${doc.number} updated. It keeps its number; the change is in the history.`);
      onClose();
    } catch (e) {
      if (e instanceof ApiError && e.status === 422) setErrors(e.errors);
      toast.error(e, "Could not change it.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="rounded-[6px] border border-[var(--hairline)] bg-[var(--ground)] p-4 [&_.admin-input]:bg-[var(--panel)]">
      <p className="text-sm font-medium">
        Change {doc.number}: prices and dates
      </p>
      <p className="mt-1 max-w-[62ch] text-xs text-[var(--fg-dim)]">
        The number stays the same and the change is recorded. If the client already has the old PDF, send them the new one.
      </p>

      <ul className="mt-4 flex flex-col gap-3">
        {items.map((item, i) => (
          <li key={i} className="grid grid-cols-[4.5rem_1fr_auto] items-end gap-2 max-sm:[&>:first-child]:col-span-3 sm:grid-cols-[1fr_4rem_7rem_auto]">
            <Field label={i === 0 ? "Line" : ""}>
              <input
                aria-label={`Line ${i + 1} description`}
                className="admin-input"
                maxLength={500}
                value={item.description}
                onChange={(e) => set(i, "description", e.target.value)}
              />
            </Field>
            <Field label={i === 0 ? "Qty" : ""}>
              <input
                aria-label={`Line ${i + 1} quantity`}
                inputMode="decimal"
                className="admin-input tabular-nums"
                value={item.quantity}
                onChange={(e) => set(i, "quantity", e.target.value)}
              />
            </Field>
            <Field label={i === 0 ? `Unit price (${doc.currency})` : ""}>
              <input
                aria-label={`Line ${i + 1} unit price`}
                inputMode="decimal"
                className="admin-input tabular-nums"
                value={item.unit_price}
                onChange={(e) => set(i, "unit_price", e.target.value)}
              />
            </Field>
            <button
              type="button"
              disabled={items.length === 1}
              onClick={() => setItems((rows) => rows.filter((_, n) => n !== i))}
              aria-label={`Remove line ${i + 1}`}
              className="grid size-11 place-items-center rounded-[6px] text-[var(--fg-faint)] hover:bg-[var(--color-ink-wash)] hover:text-[var(--signal-ink)] disabled:opacity-30 sm:size-9"
            >
              <Icon name="remove" className="size-3.5" />
            </button>
          </li>
        ))}
      </ul>
      <button
        type="button"
        onClick={() => setItems((rows) => [...rows, { description: "", quantity: "1", unit_price: "0" }])}
        className="link-action mt-3 text-[0.8125rem]"
      >
        + Add a line
      </button>
      {errors.items && <p className="mt-2 text-xs text-[var(--signal-ink)]">{errors.items[0]}</p>}

      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        <Field label="Issue date" error={errors.issue_date?.[0]}>
          <DateInput className="admin-input" value={issue} onChange={(e) => setIssue(e.target.value)} />
        </Field>
        <Field label="Due date" error={errors.due_date?.[0]}>
          <DateInput className="admin-input" value={due} onChange={(e) => setDue(e.target.value)} />
        </Field>
        <Field label="Discount">
          <select
            className="admin-input"
            value={dType ?? ""}
            onChange={(e) => setDType((e.target.value || null) as DiscountType | null)}
          >
            <option value="">None</option>
            <option value="percent">Percent</option>
            <option value="amount">Fixed sum</option>
          </select>
        </Field>
        <Field label={dType === "percent" ? "Discount %" : `Discount (${doc.currency})`}>
          <input
            inputMode="decimal"
            disabled={!dType}
            className="admin-input tabular-nums"
            value={dValue}
            onChange={(e) => setDValue(e.target.value)}
          />
        </Field>
      </div>

      <div className="mt-4">
        <Field label="Why" hint="Kept with the change, in the history (optional)">
          <input className="admin-input" maxLength={190} value={reason} onChange={(e) => setReason(e.target.value)} />
        </Field>
      </div>

      <div className="mt-5 flex flex-wrap items-center justify-between gap-4">
        <p className={`text-sm ${tooLow ? "text-[var(--signal-ink)]" : "text-[var(--fg-dim)]"}`}>
          New total about {money(total / 100, doc.currency)}
          {tooLow
            ? `. That is less than the ${money(floor / 100, doc.currency)} already paid or credited: write a credit note or refund instead.`
            : Number(doc.totals.paid) > 0
              ? `, ${money((total - floor) / 100, doc.currency)} still to pay.`
              : "."}
        </p>
        <div className="flex items-center gap-2">
          <button type="button" onClick={onClose} className="btn-secondary">
            Cancel
          </button>
          <button
            type="button"
            disabled={busy || tooLow || !changed}
            onClick={save}
            className="btn-primary"
          >
            {busy ? "Saving…" : "Save the change"}
          </button>
        </div>
      </div>
    </div>
  );
}

export function CreditNoteForm({
  doc,
  onCreated,
  onClose,
}: {
  doc: BillingDocument;
  onCreated: (note: BillingDocument) => void;
  onClose: () => void;
}) {
  const toast = useToast();
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);

  async function create() {
    setBusy(true);
    try {
      const note = await admin.createCreditNote(doc.id, {
        amount: amount.trim() ? decimal(amount) : undefined,
        reason: reason.trim() || undefined,
      });
      onCreated(note);
      toast.success("Credit note started as a draft. Check it, then issue it.");
      onClose();
    } catch (e) {
      toast.error(e, "Could not start the credit note.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="rounded-[6px] border border-[var(--hairline)] bg-[var(--ground)] p-4 [&_.admin-input]:bg-[var(--panel)]">
      <p className="text-sm font-medium">
        Credit note against {doc.number}
      </p>
      <p className="mt-1 max-w-[62ch] text-xs text-[var(--fg-dim)]">
        A credit note takes money off an invoice that is already issued. It starts as a draft and only counts once you issue it.
      </p>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <Field label={`Amount (${doc.currency})`} hint="Leave empty to credit the whole invoice">
          <input
            inputMode="decimal"
            className="admin-input tabular-nums"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
          />
        </Field>
        <Field label="Why" hint="Printed in the notes">
          <input className="admin-input" maxLength={190} value={reason} onChange={(e) => setReason(e.target.value)} />
        </Field>
      </div>
      <div className="mt-5 flex items-center justify-end gap-3">
        <button type="button" onClick={onClose} className="btn-secondary">
          Cancel
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={create}
          className="btn-primary"
        >
          {busy ? "Starting…" : "Start the credit note"}
        </button>
      </div>
    </div>
  );
}

export function RevisionHistory({ doc }: { doc: BillingDocument }) {
  const [rows, setRows] = useState<Revision[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    admin.documentRevisions(doc.id).then(
      (r) => live && setRows(r),
      (e) => live && setError(e.message),
    );
    return () => {
      live = false;
    };
  }, [doc.id, doc.totals.total, doc.due_date]);

  return (
    <div className="rounded-[6px] border border-[var(--hairline)] bg-[var(--ground)] p-4 [&_.admin-input]:bg-[var(--panel)]">
      <p className="text-sm font-medium">
        Changes to {doc.number}
      </p>
      {error && <p className="mt-3 text-xs text-[var(--signal-ink)]">{error}</p>}
      {rows && rows.length === 0 && (
        <p className="mt-3 text-sm text-[var(--fg-dim)]">Never changed since it was issued.</p>
      )}
      <ul className="mt-3 flex flex-col">
        {rows?.map((r) => (
          <li key={r.id} className="border-b border-[var(--hairline)] py-3 text-sm last:border-b-0">
            <p className="flex flex-wrap items-baseline justify-between gap-2">
              <span>
                {new Date(r.at).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })}
                <span className="text-[var(--fg-faint)]"> · {r.by ?? "someone"}</span>
              </span>
              <span className="tabular-nums">
                {money(r.before.total, doc.currency)} → <strong>{money(r.after.total, doc.currency)}</strong>
              </span>
            </p>
            <p className="mt-1 text-xs text-[var(--fg-dim)]">
              {[
                r.before.due_date !== r.after.due_date
                  ? `Due ${day(r.before.due_date)} → ${day(r.after.due_date)}`
                  : null,
                r.before.issue_date !== r.after.issue_date
                  ? `Issued ${day(r.before.issue_date)} → ${day(r.after.issue_date)}`
                  : null,
                r.reason ? `Why: ${r.reason}` : null,
              ]
                .filter(Boolean)
                .join(" · ") || "Prices changed"}
            </p>
            <ul className="mt-1 text-xs text-[var(--fg-faint)]">
              {r.after.items.map((it, n) => {
                const was = r.before.items[n];
                const moved = !was || was.unit_price !== it.unit_price || was.quantity !== it.quantity;
                return moved ? (
                  <li key={n}>
                    {it.description}: {was ? `${money(was.unit_price, doc.currency)}` : "new line"} →{" "}
                    {money(it.unit_price, doc.currency)}
                  </li>
                ) : null;
              })}
            </ul>
          </li>
        ))}
      </ul>
    </div>
  );
}
