"use client";

import { useState } from "react";

import { DateInput } from "@/components/admin/date-input";
import { ClientMark } from "@/components/admin/client-mark";
import { useConfirm, type Ask } from "@/components/admin/confirm";
import { Field } from "@/components/admin/fields";
import { Modal } from "@/components/admin/modal";
import { useToast } from "@/components/admin/toast";
import { admin, PAYMENT_METHODS, type PaymentMethod } from "@/lib/admin/client";
import { amountOf, decimal, isAmount } from "@/lib/admin/decimal";

const money = (n: number, currency: string) =>
  `${n.toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${currency}`;

/** More than what is owed can be right (a client who rounds up), so it is asked, not refused. */
export async function confirmOverpayment(ask: Ask, amount: string, due: string, currency: string) {
  const extra = amountOf(amount) - Number(due);
  if (extra < 0.005) return true;
  return ask({
    title: `Record ${money(extra, currency)} more than is owed?`,
    body: [
      `You typed ${money(amountOf(amount), currency)}, and ${money(Number(due), currency)} is still owed on this invoice.`,
      "Record it only if the client really paid that much.",
    ],
    confirmLabel: "Record it",
    cancelLabel: "Go back",
  });
}

export type PayTarget = { id: number; number: string | null; client_id: number; client: string; due: string; currency: string };

/** A payment from the Today page: the amount, the day and the way it came, all changeable. */
export function RecordPaymentModal({
  target,
  onClose,
  onDone,
}: {
  target: PayTarget | null;
  onClose: () => void;
  onDone: () => void;
}) {
  return (
    <Modal open={!!target} onClose={onClose} label="Record a payment" guard>
      {target && <PaymentForm key={target.id} target={target} onClose={onClose} onDone={onDone} />}
    </Modal>
  );
}

function PaymentForm({ target, onClose, onDone }: { target: PayTarget; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const ask = useConfirm();
  const [amount, setAmount] = useState(target.due);
  const [paidOn, setPaidOn] = useState(() => new Date().toISOString().slice(0, 10));
  const [method, setMethod] = useState<PaymentMethod>("transfer");
  const [reference, setReference] = useState("");
  const [busy, setBusy] = useState(false);
  const valid = amountOf(amount) > 0 && !!paidOn;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy || !valid) return;
    if (!(await confirmOverpayment(ask, amount, target.due, target.currency))) return;
    setBusy(true);
    try {
      await admin.addPayment(target.id, {
        amount: decimal(amount),
        paid_on: paidOn,
        method,
        reference: reference.trim() || null,
      });
      toast.success(`${money(amountOf(amount), target.currency)} recorded on ${target.number ?? "the invoice"}.`);
      onDone();
      onClose();
    } catch (err) {
      toast.error(err, "The payment was not recorded.");
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit}>
      <div className="px-6 pt-6 pb-5">
        <h2 className="font-display text-xl font-semibold">Record a payment</h2>
        <p className="mt-1 text-sm text-[var(--fg-dim)]">
          <ClientMark id={target.client_id} name={target.client} className="mr-2" />
          {target.client} · {target.number ?? "Invoice"} · {money(Number(target.due), target.currency)} owed
        </p>
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <Field
            label={`Amount (${target.currency})`}
            error={amount.trim() && !isAmount(amount) ? "This is not an amount." : undefined}
          >
            <input
              autoFocus
              inputMode="decimal"
              className="admin-input tabular-nums"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              onFocus={(e) => e.currentTarget.select()}
            />
          </Field>
          <Field label="Received on">
            <DateInput className="admin-input" value={paidOn} onChange={(e) => setPaidOn(e.target.value)} />
          </Field>
          <Field label="How">
            <select className="admin-input" value={method} onChange={(e) => setMethod(e.target.value as PaymentMethod)}>
              {PAYMENT_METHODS.map((m) => (
                <option key={m} value={m}>
                  {m[0].toUpperCase() + m.slice(1)}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Reference (optional)">
            <input
              className="admin-input"
              maxLength={120}
              placeholder="Cheque or transfer number"
              value={reference}
              onChange={(e) => setReference(e.target.value)}
            />
          </Field>
        </div>
      </div>
      <div className="flex justify-end gap-3 border-t border-[var(--hairline)] px-6 py-4">
        <button type="button" onClick={onClose} className="px-3 py-2 text-sm text-[var(--fg-dim)] hover:text-[var(--fg)]">
          Cancel
        </button>
        <button type="submit" disabled={busy || !valid} className="btn-primary">
          {busy ? "Saving…" : "Record payment"}
        </button>
      </div>
    </form>
  );
}
