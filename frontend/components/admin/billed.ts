import type { BillingDocument, Engagement } from "@/lib/admin/client";

const centimes = (v: string) => Math.round(Number(v) * 100);

/**
 * How much of a one-off piece of work has been invoiced already.
 *
 * The same sum the server does for "balance": every invoice that is not
 * cancelled counts, drafts included, before discount and VAT, less the
 * issued credit notes written against them.
 */
export function billedOn(work: Engagement | null, documents: BillingDocument[]) {
  const invoices = work
    ? documents.filter((d) => d.type === "invoice" && d.engagement_id === work.id && d.status !== "cancelled")
    : [];
  const ids = new Set(invoices.map((d) => d.id));
  const credited = documents
    .filter((d) => d.type === "credit_note" && d.status === "sent" && d.credit_for_id != null && ids.has(d.credit_for_id))
    .reduce((n, d) => n + centimes(d.totals.gross), 0);
  const billed = invoices.reduce((n, d) => n + centimes(d.totals.gross), 0) - credited;
  const budget = work?.budget ? centimes(work.budget) : 0;
  return {
    invoices,
    billed: billed / 100,
    left: Math.max(0, budget - billed) / 100,
    /** Something was billed, and it reaches the price agreed. */
    full: budget > 0 && billed >= budget,
  };
}
