"use client";

import { useState } from "react";

import { FieldLabel, Modal } from "@/components/admin/modal";
import { useToast } from "@/components/admin/toast";
import { admin, ApiError, type Client, type ClientInput } from "@/lib/admin/client";

/**
 * Adding a client from the list, without leaving it: who they are first,
 * the invoice details folded away until there is money involved. Saves
 * through the same payload as the full form on /admin/clients/new, then
 * confirms in a toast and the list picks the new row up.
 */
export function NewClientModal({
  open,
  onClose,
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  onCreated: (client: Client) => void;
}) {
  const toast = useToast();
  const [input, setInput] = useState<ClientInput>(empty());
  const [invoiceOpen, setInvoiceOpen] = useState(false);
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [busy, setBusy] = useState(false);

  function empty(): ClientInput {
    return {
      name: "",
      legal_name: null,
      ice: null,
      contact_name: null,
      email: null,
      phone: null,
      website: null,
      address: null,
      city: null,
      country: "Morocco",
      currency: "MAD",
      notes: null,
    };
  }

  // Empty is absent, not "": a blank optional field is null, not a real value.
  const set = (key: keyof ClientInput, value: string) =>
    setInput((i) => ({ ...i, [key]: value === "" ? null : value }));

  async function submit() {
    if (busy) return;
    setBusy(true);
    setErrors({});
    try {
      const next = await admin.createClient(input);
      toast.success(`Added - ${next.name}`);
      onCreated(next);
      setInput(empty());
      setInvoiceOpen(false);
      onClose();
    } catch (e) {
      if (e instanceof ApiError && e.status === 422) {
        setErrors(e.errors);
      } else {
        toast.error(e, "Could not add the client.");
      }
    } finally {
      setBusy(false);
    }
  }

  const err = (key: string) => errors[key]?.[0];

  return (
    <Modal open={open} onClose={onClose} label="New client" wide>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <div className="max-h-[calc(100dvh-12rem)] overflow-y-auto px-6 pt-6 pb-5">
          <p className="font-mono text-[0.6875rem] uppercase tracking-[0.16em] text-[var(--fg-faint)]">
            New client
          </p>

          <input
            autoFocus
            className="admin-input mt-3 font-display text-lg"
            maxLength={190}
            placeholder="Business name"
            aria-label="Business name"
            value={input.name}
            onChange={(e) => set("name", e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                e.preventDefault();
                submit();
              }
            }}
          />
          {err("name") && <p className="mt-1 text-xs text-[var(--signal-ink)]">{err("name")}</p>}

          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <label className="block">
              <FieldLabel>Contact person</FieldLabel>
              <input
                className="admin-input mt-1"
                placeholder="Who you talk to"
                value={input.contact_name ?? ""}
                onChange={(e) => set("contact_name", e.target.value)}
              />
            </label>
            <label className="block">
              <FieldLabel>City</FieldLabel>
              <input
                className="admin-input mt-1"
                placeholder="Marrakech"
                value={input.city ?? ""}
                onChange={(e) => set("city", e.target.value)}
              />
            </label>
            <label className="block">
              <FieldLabel>Email</FieldLabel>
              <input
                className="admin-input mt-1"
                type="email"
                placeholder="hello@business.ma"
                value={input.email ?? ""}
                onChange={(e) => set("email", e.target.value)}
              />
              {err("email") && (
                <p className="mt-1 text-xs text-[var(--signal-ink)]">{err("email")}</p>
              )}
            </label>
            <label className="block">
              <FieldLabel>Phone</FieldLabel>
              <input
                className="admin-input mt-1"
                placeholder="+212 6 ..."
                value={input.phone ?? ""}
                onChange={(e) => set("phone", e.target.value)}
              />
            </label>
          </div>

          {invoiceOpen ? (
            <div className="mt-4 grid gap-3 border-t border-[var(--hairline)] pt-4 sm:grid-cols-2">
              <label className="block">
                <FieldLabel>Legal name</FieldLabel>
                <input
                  className="admin-input mt-1"
                  placeholder="As on their registry"
                  value={input.legal_name ?? ""}
                  onChange={(e) => set("legal_name", e.target.value)}
                />
              </label>
              <label className="block">
                <FieldLabel>ICE</FieldLabel>
                <input
                  className="admin-input mt-1"
                  placeholder="15 digits, on every invoice"
                  value={input.ice ?? ""}
                  onChange={(e) => set("ice", e.target.value)}
                />
                {err("ice") && (
                  <p className="mt-1 text-xs text-[var(--signal-ink)]">{err("ice")}</p>
                )}
              </label>
              <label className="block sm:col-span-2">
                <FieldLabel>Address</FieldLabel>
                <input
                  className="admin-input mt-1"
                  placeholder="Street and number"
                  value={input.address ?? ""}
                  onChange={(e) => set("address", e.target.value)}
                />
              </label>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setInvoiceOpen(true)}
              className="mt-4 text-xs text-[var(--link)] hover:underline"
            >
              + Invoice details - legal name, ICE, address (only needed to invoice)
            </button>
          )}
        </div>

        <div className="flex items-center gap-3 border-t border-[var(--hairline)] px-6 py-4">
          <button
            type="submit"
            disabled={busy}
            className="rounded-[3px] bg-[var(--fg)] px-3 py-2 font-mono text-[0.6875rem] uppercase tracking-[0.1em] text-[var(--ground)] disabled:opacity-60"
          >
            {busy ? "…" : "Add client"}
          </button>
          <span className="ml-auto font-mono text-[0.6875rem] text-[var(--fg-faint)]">
            Enter adds · Esc closes
          </span>
        </div>
      </form>
    </Modal>
  );
}
