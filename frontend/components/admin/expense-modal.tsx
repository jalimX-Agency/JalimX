"use client";

import { useEffect, useRef, useState } from "react";

import { useConfirm } from "@/components/admin/confirm";
import { FieldLabel, Modal } from "@/components/admin/modal";
import { useToast } from "@/components/admin/toast";
import {
  admin,
  ApiError,
  EXPENSE_CATEGORIES,
  TVA_RATES,
  type Expense,
} from "@/lib/admin/client";

/**
 * Add or change one expense, without leaving Reports. The amount comes
 * first and is the one thing that must be typed: today is the date and the
 * category is a tap. The amount is what was paid, VAT included, as on the
 * receipt; the VAT inside it is worked out from the rate and shown.
 */

const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

const mad = (n: number) =>
  `${n.toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} MAD`;

export function ExpenseModal({
  open,
  expense,
  onClose,
  onSaved,
  works,
  defaultWork,
}: {
  /** The works of one client, when the expense may belong to one. */
  works?: { id: number; title: string }[];
  defaultWork?: number | null;
  open: boolean;
  /** Null adds a new one. */
  expense: Expense | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const toast = useToast();
  const confirm = useConfirm();
  const [title, setTitle] = useState("");
  const [amount, setAmount] = useState("");
  const [category, setCategory] = useState("");
  const [spentOn, setSpentOn] = useState(today());
  const [rate, setRate] = useState(0);
  const [note, setNote] = useState("");
  const [repeats, setRepeats] = useState(false);
  const [deductible, setDeductible] = useState(true);
  const [work, setWork] = useState<number | null>(null);
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [busy, setBusy] = useState(false);
  const wasOpen = useRef(false);

  // Start fresh each time it opens, from the expense being changed if any.
  useEffect(() => {
    if (open && !wasOpen.current) {
      setTitle(expense?.title ?? "");
      setAmount(expense ? String(Number(expense.amount)) : "");
      setCategory(expense?.category ?? "");
      setSpentOn(expense?.spent_on ?? today());
      setRate(expense ? Number(expense.tva_rate) : 0);
      setNote(expense?.note ?? "");
      setRepeats(expense?.repeats ?? false);
      setDeductible(expense?.tva_deductible ?? true);
      setWork(expense?.engagement_id ?? defaultWork ?? null);
      setErrors({});
      setBusy(false);
    }
    wasOpen.current = open;
  }, [open, expense]);

  const err = (key: string) => errors[key]?.[0];
  const paid = Number(amount.replace(",", "."));
  const vat = rate > 0 && paid > 0 ? (paid * rate) / (100 + rate) : 0;

  async function submit() {
    setBusy(true);
    setErrors({});
    try {
      await admin.saveExpense(expense?.id ?? null, {
        title: title.trim() || EXPENSE_CATEGORIES.find(([k]) => k === category)?.[1] || "",
        spent_on: spentOn,
        amount: amount.replace(",", "."),
        tva_rate: rate,
        tva_deductible: deductible,
        category,
        note: note.trim() || null,
        repeats,
        ...(works ? { engagement_id: work } : {}),
      });
      toast.success(expense ? "Expense saved." : "Expense added.");
      onSaved();
      onClose();
    } catch (e) {
      if (e instanceof ApiError && e.status === 422) setErrors(e.errors);
      else toast.error(e, "The expense was not saved.");
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!expense) return;
    const yes = await confirm({
      title: "Delete this expense?",
      body: expense.repeats
        ? "It also stops repeating every month."
        : "It leaves the totals right away.",
      confirmLabel: "Delete",
      tone: "danger",
    });
    if (!yes) return;
    try {
      await admin.deleteExpense(expense.id);
      toast.success("Expense deleted.");
      onSaved();
      onClose();
    } catch (e) {
      toast.error(e, "The expense was not deleted.");
    }
  }

  return (
    <Modal open={open} onClose={onClose} label={expense ? "Change expense" : "New expense"}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <div className="max-h-[calc(100dvh-9rem)] overflow-y-auto px-5 pt-5 pb-4 sm:px-6">
          <h2 className="font-display text-xl font-bold tracking-tight">
            {expense ? "Change expense" : "New expense"}
          </h2>

          <label className="mt-4 block">
            <FieldLabel>Amount paid</FieldLabel>
            <div
              className={`mt-1 flex min-h-14 items-center rounded-[6px] border bg-[var(--ground)] px-3 ${
                err("amount") ? "border-[var(--color-signal)]" : "border-[var(--link)]"
              }`}
            >
              <input
                autoFocus
                inputMode="decimal"
                placeholder="0"
                aria-label="Amount paid in MAD"
                className="min-w-0 flex-1 bg-transparent font-display text-2xl font-bold tabular-nums outline-none"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
              />
              <span className="font-mono text-sm text-[var(--fg-faint)]">MAD</span>
            </div>
            {err("amount") && <p className="mt-1 text-xs text-[var(--signal-ink)]">{err("amount")}</p>}
          </label>

          {works && (
            <label className="mt-4 block">
              <FieldLabel>For which work</FieldLabel>
              <select
                aria-label="For which work"
                className="mt-1 min-h-11 w-full rounded-[6px] border border-[var(--hairline)] bg-[var(--ground)] px-3 text-sm"
                value={work ?? ""}
                onChange={(e) => setWork(e.target.value ? Number(e.target.value) : null)}
              >
                <option value="">None, a general cost</option>
                {works.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.title}
                  </option>
                ))}
              </select>
            </label>
          )}

          <div className="mt-4">
            <FieldLabel>Category</FieldLabel>
            <div className="mt-1.5 flex flex-wrap gap-1.5" role="radiogroup" aria-label="Category">
              {EXPENSE_CATEGORIES.map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  role="radio"
                  aria-checked={category === key}
                  onClick={() => setCategory(key)}
                  className={`min-h-9 rounded-[6px] border px-2.5 text-[0.8125rem] ${
                    category === key
                      ? "border-[var(--link)] bg-[var(--color-jx-wash)] text-[var(--link)]"
                      : "border-[var(--hairline)] text-[var(--fg-dim)] hover:text-[var(--fg)]"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            {err("category") && <p className="mt-1 text-xs text-[var(--signal-ink)]">Pick a category.</p>}
          </div>

          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <label className="block">
              <FieldLabel>Date</FieldLabel>
              <input
                type="date"
                className="admin-input mt-1 min-h-11 tabular-nums"
                value={spentOn}
                onChange={(e) => setSpentOn(e.target.value)}
              />
              {err("spent_on") && <p className="mt-1 text-xs text-[var(--signal-ink)]">{err("spent_on")}</p>}
            </label>
            <label className="block">
              <FieldLabel>VAT on the receipt</FieldLabel>
              <select
                className="admin-input mt-1 min-h-11"
                value={rate}
                onChange={(e) => setRate(Number(e.target.value))}
              >
                {TVA_RATES.map((r) => (
                  <option key={r} value={r}>
                    {r === 0 ? "None" : `${r}%`}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {vat > 0 && (
            <div className="mt-2 text-xs text-[var(--fg-dim)]">
              <p className="tabular-nums">
                Includes {mad(vat)} VAT. Cost without VAT: {mad(paid - vat)}.
              </p>
              <label className="mt-1 flex min-h-11 cursor-pointer items-center gap-3 text-sm text-[var(--fg)]">
                <input
                  type="checkbox"
                  className="size-5 accent-[var(--link)]"
                  checked={deductible}
                  onChange={(e) => setDeductible(e.target.checked)}
                />
                <span>VAT can be deducted</span>
              </label>
              <p>
                Only with an invoice in your business name showing the supplier&apos;s tax IDs. Not for
                cars, gifts or entertainment. Over 5,000 MAD a day to one supplier, pay by transfer,
                cheque or card. Counts once your VAT rate is set in Settings &gt; Invoicing.
              </p>
            </div>
          )}

          <label className="mt-4 block">
            <FieldLabel>What it was for (optional)</FieldLabel>
            <input
              className="admin-input mt-1 min-h-11"
              maxLength={120}
              placeholder="Vendor or what it was for"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
            {err("title") && <p className="mt-1 text-xs text-[var(--signal-ink)]">{err("title")}</p>}
          </label>

          <label className="mt-3 block">
            <FieldLabel>Note (optional)</FieldLabel>
            <input
              className="admin-input mt-1 min-h-11"
              maxLength={500}
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </label>

          <label className="mt-3 flex min-h-11 cursor-pointer items-center gap-3">
            <input
              type="checkbox"
              className="size-5 accent-[var(--link)]"
              checked={repeats}
              onChange={(e) => setRepeats(e.target.checked)}
            />
            <span className="text-sm">Repeats every month</span>
          </label>
        </div>

        <div className="flex items-center gap-3 border-t border-[var(--hairline)] px-5 py-4 sm:px-6">
          {expense && (
            <button
              type="button"
              onClick={remove}
              className="min-h-11 text-sm text-[var(--signal-ink)] hover:underline"
            >
              Delete
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="ml-auto min-h-11 rounded-[6px] border border-[var(--hairline)] px-4 text-sm"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={busy}
            className="min-h-11 rounded-[6px] bg-[var(--link)] px-4 text-sm font-medium text-white disabled:opacity-60"
          >
            {busy ? "…" : "Save expense"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
