"use client";

import { useEffect, useRef, useState } from "react";

import { Icon } from "@/components/admin/client-parts";
import { Field } from "@/components/admin/fields";
import { DIALOG, DIALOG_BODY, DialogFoot, DialogHead, FieldLabel, Modal } from "@/components/admin/modal";
import { useToast } from "@/components/admin/toast";
import { admin, ApiError, type BillingDocument } from "@/lib/admin/client";
import { amountOf, isAmount } from "@/lib/admin/decimal";

/**
 * An invoice for someone who is not a client: a name typed on the spot,
 * lines, and a PDF. It is issued at once and takes the next invoice
 * number, so the numbering has no gap. Nothing is saved as a client.
 */

type Line = { description: string; quantity: string; price: string };
const blank = (): Line => ({ description: "", quantity: "1", price: "" });

const num = amountOf;
const mad = (n: number) =>
  `${n.toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} MAD`;

export function QuickInvoiceModal({
  open,
  onClose,
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  onCreated: () => void;
}) {
  const toast = useToast();
  const [name, setName] = useState("");
  const [address, setAddress] = useState("");
  const [ice, setIce] = useState("");
  const [subject, setSubject] = useState("");
  const [lines, setLines] = useState<Line[]>([blank()]);
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<BillingDocument | null>(null);
  const wasOpen = useRef(false);

  useEffect(() => {
    if (open && !wasOpen.current) {
      setName("");
      setAddress("");
      setIce("");
      setSubject("");
      setLines([blank()]);
      setErrors({});
      setBusy(false);
      setDone(null);
    }
    wasOpen.current = open;
  }, [open]);

  const err = (key: string) => errors[key]?.[0];
  const total = lines.reduce((n, l) => n + num(l.quantity) * num(l.price), 0);

  function setLine(i: number, change: Partial<Line>) {
    setLines((all) => all.map((l, j) => (j === i ? { ...l, ...change } : l)));
  }

  async function submit() {
    // It is issued at once, so a price that cannot be read must not become a zero.
    if (lines.some((l) => l.description.trim() && !(isAmount(l.quantity) && isAmount(l.price)))) {
      toast.error("One of the lines has no price, or one that is not a number.");
      return;
    }
    setBusy(true);
    setErrors({});
    try {
      const doc = await admin.createQuickInvoice({
        bill_to: { name: name.trim(), address: address.trim() || null, ice: ice.trim() || null },
        subject: subject.trim() || null,
        items: lines
          .filter((l) => l.description.trim() || num(l.price) > 0)
          .map((l) => ({ description: l.description.trim(), quantity: num(l.quantity), unit_price: num(l.price) })),
      });
      setDone(doc);
      onCreated();
    } catch (e) {
      if (e instanceof ApiError && e.status === 422) setErrors(e.errors);
      else toast.error(e, "The invoice was not created.");
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    return (
      <Modal open={open} onClose={onClose} label="Invoice created">
        <div className={DIALOG}>
          <DialogHead icon="check" title={`${done.number} is ready`} note={`Billed to ${name.trim()}`} />
          <div className={DIALOG_BODY}>
            <p className="font-display text-3xl font-semibold leading-none tabular-nums tracking-[-0.01em]">
              {mad(Number(done.totals.total))}
            </p>
            <p className="mt-2.5 text-sm text-[var(--fg-dim)]">It is in the list, marked &ldquo;No client&rdquo;.</p>
          </div>
          <DialogFoot>
            <button type="button" onClick={onClose} className="btn-secondary">
              Close
            </button>
            <a href={admin.documentPdf(done.id)} target="_blank" rel="noreferrer" className="btn-primary">
              Open PDF
            </a>
          </DialogFoot>
        </div>
      </Modal>
    );
  }

  const COLUMNS = "sm:grid-cols-[minmax(0,1fr)_4.5rem_8rem_7rem_2.25rem]";

  return (
    <Modal open={open} onClose={onClose} label="Quick invoice" broad guard>
      <form
        className={DIALOG}
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <DialogHead icon="file" title="Quick invoice" note="For someone who is not a client. Nothing is saved as a client." />
        <div className={DIALOG_BODY}>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Bill to" error={err("bill_to.name")}>
              <input
                autoFocus
                className="admin-input"
                maxLength={190}
                placeholder="Name or company"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </Field>
            <Field label="Title on the invoice (optional)">
              <input className="admin-input" maxLength={190} value={subject} onChange={(e) => setSubject(e.target.value)} />
            </Field>
            <Field label="Address (optional)">
              <input className="admin-input" maxLength={500} value={address} onChange={(e) => setAddress(e.target.value)} />
            </Field>
            <Field label="ICE (optional)">
              <input
                inputMode="numeric"
                className="admin-input tabular-nums"
                maxLength={40}
                value={ice}
                onChange={(e) => setIce(e.target.value)}
              />
            </Field>
          </div>

          <div className="mt-6">
            <div aria-hidden="true" className={`hidden items-baseline gap-2 sm:grid ${COLUMNS}`}>
              <FieldLabel>What it is for</FieldLabel>
              <FieldLabel>Quantity</FieldLabel>
              <FieldLabel>Price (MAD)</FieldLabel>
              <span className="text-right text-xs font-medium text-[var(--fg-faint)]">Amount</span>
            </div>
            <ul className="space-y-2 sm:mt-1.5">
              {lines.map((l, i) => {
                const wrong = err(`items.${i}.description`) ?? err(`items.${i}.unit_price`);
                return (
                  <li key={i} className="max-sm:rounded-[6px] max-sm:border max-sm:border-[var(--hairline)] max-sm:p-3">
                    <div className={`grid grid-cols-[4rem_minmax(0,1fr)_2.75rem] items-center gap-2 ${COLUMNS}`}>
                      <input
                        aria-label={`Line ${i + 1} description`}
                        className="admin-input max-sm:col-span-3"
                        maxLength={500}
                        placeholder="Logo design, for example"
                        value={l.description}
                        onChange={(e) => setLine(i, { description: e.target.value })}
                      />
                      <input
                        aria-label={`Line ${i + 1} quantity`}
                        inputMode="decimal"
                        className="admin-input text-center tabular-nums"
                        value={l.quantity}
                        onChange={(e) => setLine(i, { quantity: e.target.value })}
                      />
                      <input
                        aria-label={`Line ${i + 1} price`}
                        inputMode="decimal"
                        placeholder="Price"
                        className="admin-input tabular-nums"
                        value={l.price}
                        onChange={(e) => setLine(i, { price: e.target.value })}
                      />
                      <span className="hidden text-right text-sm tabular-nums text-[var(--fg-dim)] sm:block">
                        {(num(l.quantity) * num(l.price)).toLocaleString("en-GB", {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })}
                      </span>
                      {lines.length > 1 && (
                        <button
                          type="button"
                          aria-label={`Remove line ${i + 1}`}
                          onClick={() => setLines((all) => all.filter((_, j) => j !== i))}
                          className="grid size-11 place-items-center rounded-[6px] text-[var(--fg-faint)] hover:bg-[var(--color-ink-wash)] hover:text-[var(--fg)] sm:size-9"
                        >
                          <Icon name="remove" className="size-3.5" />
                        </button>
                      )}
                    </div>
                    {wrong && <p className="mt-1 text-xs text-[var(--signal-ink)]">{wrong}</p>}
                  </li>
                );
              })}
            </ul>
            {err("items") && <p className="mt-1 text-xs text-[var(--signal-ink)]">{err("items")}</p>}
            <button
              type="button"
              onClick={() => setLines((all) => [...all, blank()])}
              className="link-action mt-2 min-h-11 text-sm sm:min-h-9"
            >
              + Add a line
            </button>
          </div>

          <div className="mt-4 flex items-baseline justify-between gap-4 border-t border-[var(--hairline)] pt-4">
            <span className="text-sm text-[var(--fg-dim)]">Total before VAT</span>
            <span className="font-display text-2xl font-semibold tabular-nums">{mad(total)}</span>
          </div>
          <p className="mt-2 text-xs text-[var(--fg-dim)]">
            It takes the next invoice number at once. After that it can be cancelled, not edited.
          </p>
        </div>
        <DialogFoot>
          <button type="button" onClick={onClose} className="btn-secondary">
            Cancel
          </button>
          <button type="submit" disabled={busy} className="btn-primary">
            {busy ? "Creating…" : "Create invoice"}
          </button>
        </DialogFoot>
      </form>
    </Modal>
  );
}
