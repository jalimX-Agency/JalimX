"use client";

import { useEffect, useRef, useState } from "react";

import { FieldLabel, Modal } from "@/components/admin/modal";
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
        <div className="px-5 pt-5 pb-4 sm:px-6">
          <h2 className="font-display text-xl font-bold tracking-tight">{done.number} is ready</h2>
          <p className="mt-2 text-sm text-[var(--fg-dim)]">
            Billed to {name.trim()}, {mad(Number(done.totals.total))}. It is in the list with a
            &ldquo;No client&rdquo; tag.
          </p>
        </div>
        <div className="flex items-center justify-end gap-3 border-t border-[var(--hairline)] px-5 py-4 sm:px-6">
          <button
            type="button"
            onClick={onClose}
            className="min-h-11 rounded-[6px] border border-[var(--hairline)] px-4 text-sm"
          >
            Close
          </button>
          <a
            href={admin.documentPdf(done.id)}
            target="_blank"
            rel="noreferrer"
            className="btn-primary"
          >
            Open PDF
          </a>
        </div>
      </Modal>
    );
  }

  return (
    <Modal open={open} onClose={onClose} label="Quick invoice" guard>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <div className="max-h-[calc(100dvh-9rem)] overflow-y-auto px-5 pt-5 pb-4 sm:px-6">
          <h2 className="font-display text-xl font-bold tracking-tight">Quick invoice</h2>
          <p className="mt-1 text-sm text-[var(--fg-dim)]">
            For someone who is not a client. Nothing is saved as a client.
          </p>

          <label className="mt-4 block">
            <FieldLabel>Bill to</FieldLabel>
            <input
              autoFocus
              className="admin-input mt-1 min-h-11"
              maxLength={190}
              placeholder="Name or company"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
            {err("bill_to.name") && <p className="mt-1 text-xs text-[var(--signal-ink)]">{err("bill_to.name")}</p>}
          </label>

          <div className="mt-3 grid gap-3 sm:grid-cols-[1fr_11rem]">
            <label className="block">
              <FieldLabel>Address (optional)</FieldLabel>
              <input
                className="admin-input mt-1 min-h-11"
                maxLength={500}
                value={address}
                onChange={(e) => setAddress(e.target.value)}
              />
            </label>
            <label className="block">
              <FieldLabel>ICE (optional)</FieldLabel>
              <input
                inputMode="numeric"
                className="admin-input mt-1 min-h-11 tabular-nums"
                maxLength={40}
                value={ice}
                onChange={(e) => setIce(e.target.value)}
              />
            </label>
          </div>

          <div className="mt-4">
            <FieldLabel>Lines</FieldLabel>
            <ul className="mt-1.5 space-y-2.5">
              {lines.map((l, i) => (
                <li key={i} className="rounded-[6px] border border-[var(--hairline)] p-2.5">
                  <input
                    aria-label={`Line ${i + 1} description`}
                    className="admin-input min-h-11"
                    maxLength={500}
                    placeholder="What it is for"
                    value={l.description}
                    onChange={(e) => setLine(i, { description: e.target.value })}
                  />
                  <div className="mt-2 flex items-center gap-2">
                    <input
                      aria-label={`Line ${i + 1} quantity`}
                      inputMode="decimal"
                      className="admin-input min-h-11 w-16 text-center tabular-nums"
                      value={l.quantity}
                      onChange={(e) => setLine(i, { quantity: e.target.value })}
                    />
                    <span className="text-[var(--fg-faint)]">×</span>
                    <div className="flex min-h-11 min-w-0 flex-1 items-center rounded-[6px] border border-[var(--hairline)] bg-[var(--ground)] px-3">
                      <input
                        aria-label={`Line ${i + 1} price`}
                        inputMode="decimal"
                        placeholder="0"
                        className="min-w-0 flex-1 bg-transparent font-display text-lg font-bold tabular-nums outline-none"
                        value={l.price}
                        onChange={(e) => setLine(i, { price: e.target.value })}
                      />
                      <span className="font-mono text-xs text-[var(--fg-faint)]">MAD</span>
                    </div>
                    {lines.length > 1 && (
                      <button
                        type="button"
                        aria-label={`Remove line ${i + 1}`}
                        onClick={() => setLines((all) => all.filter((_, j) => j !== i))}
                        className="flex size-11 shrink-0 items-center justify-center text-[var(--fg-faint)] hover:text-[var(--fg)]"
                      >
                        ×
                      </button>
                    )}
                  </div>
                  {(err(`items.${i}.description`) || err(`items.${i}.unit_price`)) && (
                    <p className="mt-1 text-xs text-[var(--signal-ink)]">
                      {err(`items.${i}.description`) ?? err(`items.${i}.unit_price`)}
                    </p>
                  )}
                </li>
              ))}
            </ul>
            {err("items") && <p className="mt-1 text-xs text-[var(--signal-ink)]">{err("items")}</p>}
            <button
              type="button"
              onClick={() => setLines((all) => [...all, blank()])}
              className="mt-2 min-h-11 text-sm text-[var(--link)] hover:underline"
            >
              + Add a line
            </button>
          </div>

          <label className="mt-2 block">
            <FieldLabel>Title on the invoice (optional)</FieldLabel>
            <input
              className="admin-input mt-1 min-h-11"
              maxLength={190}
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
            />
          </label>

          <p className="mt-4 flex items-baseline justify-between text-sm">
            <span className="text-[var(--fg-dim)]">Total before VAT</span>
            <span className="font-display text-xl font-bold tabular-nums">{mad(total)}</span>
          </p>
          <p className="mt-1 text-xs text-[var(--fg-faint)]">
            Takes the next invoice number. VAT is added if a rate is set in Settings &gt; Invoicing.
            It cannot be edited after, only cancelled.
          </p>
        </div>

        <div className="flex items-center justify-end gap-3 border-t border-[var(--hairline)] px-5 py-4 sm:px-6">
          <button
            type="button"
            onClick={onClose}
            className="min-h-11 rounded-[6px] border border-[var(--hairline)] px-4 text-sm"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={busy}
            className="btn-primary"
          >
            {busy ? "…" : "Create invoice"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
