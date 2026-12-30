"use client";

import { useEffect, useRef, useState } from "react";

import { Bar } from "@/components/admin/client-parts";
import { useConfirm, type Ask } from "@/components/admin/confirm";
import { DateInput } from "@/components/admin/date-input";
import { Field } from "@/components/admin/fields";
import { chip, DIALOG, DIALOG_BODY, DialogFoot, DialogHead, FieldLabel, Modal } from "@/components/admin/modal";
import { PhoneMultiChoice } from "@/components/admin/phone-multi-choice";
import { useToast } from "@/components/admin/toast";
import {
  admin,
  PAYMENT_METHODS,
  type BillingDocument,
  type ClientPhone,
  type PaymentMethod,
} from "@/lib/admin/client";
import { amountOf, decimal, isAmount } from "@/lib/admin/decimal";

const money = (n: number, currency: string) =>
  `${n.toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${currency}`;

// The day as the person sees it, not the UTC one.
const today = () => new Date().toLocaleDateString("en-CA");

const REFERENCE: Partial<Record<PaymentMethod, string>> = {
  transfer: "Transfer number",
  cheque: "Cheque number",
};

/** More than what is owed can be right (a client who rounds up), so it is asked, not refused. */
async function confirmOverpayment(ask: Ask, amount: string, due: string, currency: string) {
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

/**
 * Tells the client the money arrived. A failure here does not undo the
 * payment: it is recorded either way, and can be confirmed again from its row.
 */
export function usePaymentConfirmation(onChanged?: (next: BillingDocument) => void) {
  const toast = useToast();
  return {
    async onWhatsApp(paymentId: number, numbers: string[]) {
      const sent: string[] = [];
      const failed: string[] = [];
      let why = "";
      for (const number of numbers) {
        try {
          const r = await admin.sendPaymentWhatsApp(paymentId, number);
          onChanged?.(r.document);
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
            : `Payment confirmation sent on WhatsApp to ${sent.length} numbers: ${sent.map((n) => `+${n}`).join(", ")}.`,
        );
      }
      if (failed.length) {
        toast.error(
          `The payment is recorded, but the confirmation was not sent to ${failed.join(", ")}. ${why}`.trim(),
        );
      }
    },
    async byEmail(paymentId: number, to: string) {
      try {
        const r = await admin.sendPaymentEmail(paymentId, to);
        onChanged?.(r.document);
        toast.success(`Payment confirmation emailed to ${r.sent_to}.`);
      } catch (e) {
        toast.error(e, "The payment is recorded, but the email was not sent.");
      }
    },
  };
}

type Contact = { phone: string | null; phones: ClientPhone[]; email: string | null };

export type PayTarget = { id: number; number: string | null; client_id: number; client: string; due: string; currency: string };

/** A payment from a list (Today, Invoices): the same form the invoice itself has. */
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
    <Modal open={!!target} onClose={onClose} label="Record a payment" wide guard>
      {target && <FromList key={target.id} target={target} onClose={onClose} onDone={onDone} />}
    </Modal>
  );
}

function FromList({ target, onClose, onDone }: { target: PayTarget; onClose: () => void; onDone: () => void }) {
  const [contact, setContact] = useState<Contact | null>(null);
  useEffect(() => {
    let live = true;
    admin.client(target.client_id).then(
      (c) => live && setContact({ phone: c.phone, phones: c.phones ?? [], email: c.email }),
      // Without it the payment can still be recorded; only telling the client is left out.
      () => {},
    );
    return () => {
      live = false;
    };
  }, [target.client_id]);

  return (
    <PaymentForm
      target={target}
      note={`${target.client} · ${target.number ?? "Invoice"}`}
      contact={contact}
      leaveLabel="Cancel"
      onLeave={onClose}
      onChanged={onDone}
      onDone={onClose}
    />
  );
}

/**
 * What came in, when and how, and whether the client is told. It says what
 * the invoice will owe afterwards while the amount is being typed.
 */
export function PaymentForm({
  target,
  note,
  contact,
  tell = false,
  leaveLabel,
  onLeave,
  onChanged,
  onDone,
}: {
  target: { id: number; number: string | null; due: string; total?: string; currency: string };
  note: string;
  /** How to reach the client. Null while it is not known. */
  contact: Contact | null;
  /** Telling the client is on from the start. */
  tell?: boolean;
  leaveLabel: string;
  onLeave: () => void;
  onChanged: (next: BillingDocument) => void;
  /** Everything is done, sending included. */
  onDone: () => void;
}) {
  const toast = useToast();
  const ask = useConfirm();
  const confirm = usePaymentConfirmation(onChanged);
  // The invoice changes under the form once the payment is in; what was asked does not.
  const [due] = useState(target.due);
  const [amount, setAmount] = useState(target.due);
  const [paidOn, setPaidOn] = useState(today);
  const [method, setMethod] = useState<PaymentMethod>("transfer");
  const [reference, setReference] = useState("");
  const [step, setStep] = useState<"form" | "saving" | "sending">("form");
  // Null until chosen: the client's numbers can arrive after the form does.
  const [chosenWhatsApp, setWhatsApp] = useState<boolean | null>(null);
  const [chosenEmail, setEmail] = useState<boolean | null>(null);
  const [chosenNumbers, setNumbers] = useState<string[] | null>(null);
  const [typedEmail, setTypedEmail] = useState<string | null>(null);

  const phones = contact?.phones ?? [];
  const main = phones.find((p) => p.is_primary)?.number ?? contact?.phone ?? phones[0]?.number ?? null;
  const onWhatsApp = !!contact && (chosenWhatsApp ?? (tell && !!main));
  // On by itself only when WhatsApp cannot be, so nobody is told twice unasked.
  const byEmail = !!contact && (chosenEmail ?? (tell && !main && !!contact.email));
  const numbers = (chosenNumbers ?? (main ? [main] : [])).map((n) => n.trim()).filter(Boolean);
  const email = (typedEmail ?? contact?.email ?? "").trim();

  const owed = Number(due);
  const typed = amountOf(amount);
  const half = Math.floor(Math.round(owed * 100) / 2) / 100;
  const left = Math.round((owed - typed) * 100) / 100;
  const readable = isAmount(amount) && typed > 0;
  const busy = step !== "form";
  const valid = readable && !!paidOn && (!onWhatsApp || numbers.length > 0) && (!byEmail || !!email);

  const here = useRef(true);
  useEffect(() => {
    here.current = true;
    return () => {
      here.current = false;
    };
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy || !valid) return;
    if (!(await confirmOverpayment(ask, amount, due, target.currency))) return;
    setStep("saving");
    let next: BillingDocument;
    try {
      next = await admin.addPayment(target.id, {
        amount: decimal(amount),
        paid_on: paidOn,
        method,
        reference: reference.trim() || null,
      });
    } catch (err) {
      // Refused: the form stays, with what was typed.
      toast.error(err, "The payment was not recorded.");
      setStep("form");
      return;
    }
    toast.success(`${money(typed, target.currency)} recorded on ${target.number ?? "the invoice"}.`);
    setStep("sending");
    onChanged(next);
    // The one just made is the newest.
    const paymentId = Math.max(...next.payments.map((p) => p.id));
    if (onWhatsApp) await confirm.onWhatsApp(paymentId, numbers);
    if (byEmail) await confirm.byEmail(paymentId, email);
    if (here.current) onDone();
  }

  const quick: [string, number][] = [["All of it", owed]];
  if (half > 0 && half < owed) quick.push(["Half", half]);

  return (
    // Once it is recorded there is nothing left to lose by closing.
    <form onSubmit={submit} className={DIALOG} data-guard={step === "sending" ? "clean" : undefined}>
      <DialogHead icon="money" title="Record a payment" note={note} />
      <div className={DIALOG_BODY}>
        <label className="block">
          <FieldLabel>Amount received</FieldLabel>
          <span
            className={`mt-1.5 flex items-baseline gap-2 rounded-[6px] border bg-[var(--panel)] px-4 py-2.5 focus-within:border-[var(--link)] ${
              amount.trim() && !isAmount(amount) ? "border-[var(--color-signal)]" : "border-[var(--hairline)]"
            }`}
          >
            <input
              autoFocus
              inputMode="decimal"
              className="min-w-0 flex-1 bg-transparent font-display text-2xl font-semibold tabular-nums outline-none"
              value={amount}
              aria-invalid={!!amount.trim() && !isAmount(amount)}
              onChange={(e) => setAmount(e.target.value)}
              onFocus={(e) => e.currentTarget.select()}
            />
            <span className="text-sm text-[var(--fg-dim)]">{target.currency}</span>
          </span>
        </label>
        <div className="mt-2 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <span className="flex flex-wrap gap-2">
            {quick.map(([label, value]) => (
              <button
                key={label}
                type="button"
                aria-pressed={readable && Math.abs(typed - value) < 0.005}
                onClick={() => setAmount(value.toFixed(2))}
                className={`${chip(readable && Math.abs(typed - value) < 0.005)} tabular-nums`}
              >
                {label}
              </button>
            ))}
          </span>
          <p aria-live="polite" className="text-[0.8125rem] tabular-nums text-[var(--fg-dim)]">
            {!amount.trim() ? (
              `${money(owed, target.currency)} is owed`
            ) : !readable ? (
              <span className="text-[var(--signal-ink)]">This is not an amount.</span>
            ) : left > 0 ? (
              <>
                <span className="font-medium text-[var(--fg)]">{money(left, target.currency)}</span> still owed after this
              </>
            ) : left < 0 ? (
              <span className="text-[var(--signal-ink)]">{money(-left, target.currency)} more than is owed</span>
            ) : (
              <span className="font-medium text-[#1f7a4d]">Paid in full</span>
            )}
          </p>
        </div>
        <Bar
          value={readable ? Number(target.total ?? due) - Math.max(left, 0) : Number(target.total ?? due) - owed}
          of={Number(target.total ?? due)}
          done={readable && left <= 0}
          className="mt-3"
        />

        <div className="mt-6" role="radiogroup" aria-label="How it was paid">
          <FieldLabel>How</FieldLabel>
          <div className="mt-1.5 flex flex-wrap gap-2">
            {PAYMENT_METHODS.map((m) => (
              <button
                key={m}
                type="button"
                role="radio"
                aria-checked={method === m}
                onClick={() => setMethod(m)}
                className={chip(method === m)}
              >
                {m[0].toUpperCase() + m.slice(1)}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <Field label="Received on">
            <DateInput className="admin-input" value={paidOn} onChange={(e) => setPaidOn(e.target.value)} />
          </Field>
          <Field label="Reference (optional)">
            <input
              className="admin-input"
              maxLength={120}
              placeholder={REFERENCE[method] ?? "Anything to find it by"}
              value={reference}
              onChange={(e) => setReference(e.target.value)}
            />
          </Field>
        </div>

        {contact && (
          <fieldset
            className="mt-6 border-t border-[var(--hairline)] pt-4"
            // Enter in here picks a number; it must not record the payment.
            onKeyDown={(e) => {
              if (e.key === "Enter" && e.target instanceof HTMLInputElement) e.preventDefault();
            }}
          >
            <legend className="float-left mb-3 w-full text-sm font-medium">
              Tell the client
              <span className="block text-xs font-normal text-[var(--fg-dim)]">With the updated invoice attached</span>
            </legend>
            <div className="clear-both flex flex-col gap-3">
              <label className="flex min-h-9 cursor-pointer items-center gap-2.5 text-sm">
                <input type="checkbox" checked={onWhatsApp} onChange={(e) => setWhatsApp(e.target.checked)} />
                On WhatsApp
              </label>
              {onWhatsApp && (
                <Field label="To" group hint={main ? undefined : "This client has no number on file."}>
                  <PhoneMultiChoice phones={phones} values={numbers} onChange={setNumbers} />
                </Field>
              )}
              <label className="flex min-h-9 cursor-pointer items-center gap-2.5 text-sm">
                <input type="checkbox" checked={byEmail} onChange={(e) => setEmail(e.target.checked)} />
                By email
              </label>
              {byEmail && (
                <Field label="Email" hint={contact.email ? undefined : "This client has no email on file."}>
                  <input
                    className="admin-input"
                    type="email"
                    maxLength={190}
                    value={typedEmail ?? contact.email ?? ""}
                    onChange={(e) => setTypedEmail(e.target.value)}
                  />
                </Field>
              )}
            </div>
          </fieldset>
        )}
      </div>
      <DialogFoot>
        <button type="button" onClick={onLeave} disabled={step === "saving"} className="btn-secondary">
          {leaveLabel}
        </button>
        {/* Says so when a message leaves with it. */}
        <button type="submit" disabled={busy || !valid} className="btn-primary">
          {step === "saving"
            ? "Saving…"
            : step === "sending"
              ? "Sending…"
              : onWhatsApp || byEmail
                ? "Record and tell the client"
                : "Record payment"}
        </button>
      </DialogFoot>
    </form>
  );
}
