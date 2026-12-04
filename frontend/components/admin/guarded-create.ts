import type { Ask } from "@/components/admin/confirm";
import { admin, ApiError } from "@/lib/admin/client";

type Body = Parameters<typeof admin.createDocument>[1];

/**
 * Starts a document, but when an invoice for the same dates already exists
 * it says so and asks before making a second one. Returns null when the
 * person chose not to.
 */
export async function createDocumentGuarded(ask: Ask, clientId: number, body: Body) {
  try {
    return await admin.createDocument(clientId, body);
  } catch (e) {
    const info = e instanceof ApiError ? (e.body as { code?: string; existing?: { number?: string | null; status?: string } } | null) : null;
    if (info?.code !== "duplicate_cycle") throw e;

    const number = info.existing?.number;
    const yes = await ask({
      title: "This period already has an invoice",
      body: [
        number
          ? `${number} already covers these dates.`
          : "A draft invoice already covers these dates.",
        "Make another one only if you really mean to bill the same period twice.",
      ],
      confirmLabel: "Make another",
      cancelLabel: "Keep one",
      tone: "danger",
    });
    if (!yes) return null;
    return admin.createDocument(clientId, { ...body, confirm_duplicate: true });
  }
}
