"use client";

import { useEffect, useState } from "react";

import { Field, Heading, SaveBar, Toggle, useUnsavedWarning } from "@/components/admin/fields";
import { PageSkeleton, PanelsSkeleton } from "@/components/admin/skeleton";
import {
  admin,
  ApiError,
  isSignedOut,
  type BillingProfile,
  type InvoicingSettings,
  type SchedulerStatus,
} from "@/lib/admin/client";
import { decimal } from "@/lib/admin/decimal";

/**
 * What appears at the top of every invoice.
 *
 * Only the trading name is required. JalimX is a freelancer today — no
 * company number, no VAT registration — and an invoice that cannot be
 * written until an ICE exists would be an invoice that cannot be written.
 * Empty fields are simply left off the page.
 */
export default function BillingSettingsPage() {
  const [profile, setProfile] = useState<BillingProfile | null>(null);
  const [input, setInput] = useState<BillingProfile | null>(null);
  const [automation, setAutomation] = useState<InvoicingSettings | null>(null);
  const [automationInput, setAutomationInput] = useState<InvoicingSettings | null>(null);
  const [scheduler, setScheduler] = useState<SchedulerStatus | null>(null);
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [message, setMessage] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    let live = true;
    admin.billingProfile().then(
      (p) => {
        if (!live) return;
        setProfile(p);
        setInput(p);
      },
      (e) => live && !isSignedOut(e) && setMessage(e.message),
    );
    admin.invoicingSettings().then(
      (s) => {
        if (!live) return;
        setAutomation(s);
        setAutomationInput(s);
      },
      () => {}, // Read needs only money.view; silence is fine where it is refused.
    );
    admin.schedulerStatus().then(
      (s) => live && setScheduler(s),
      () => {},
    );
    return () => {
      live = false;
    };
  }, []);

  const profileDirty = !!input && !!profile && JSON.stringify(input) !== JSON.stringify(profile);
  const automationDirty =
    !!automationInput && !!automation && JSON.stringify(automationInput) !== JSON.stringify(automation);
  const dirty = profileDirty || automationDirty;
  useUnsavedWarning(dirty);

  if (!input || !profile) {
    return (
      <PageSkeleton>
        <PanelsSkeleton panels={2} />
      </PageSkeleton>
    );
  }

  const err = (key: string) => errors[key]?.[0];
  const set = (key: keyof BillingProfile, value: string) =>
    setInput((i) => (i ? { ...i, [key]: value } : i));
  const text = (key: keyof BillingProfile) => input[key] ?? "";
  const setAuto = <K extends keyof InvoicingSettings>(key: K, value: InvoicingSettings[K]) =>
    setAutomationInput((s) => (s ? { ...s, [key]: value } : s));
  const autoNum = (key: keyof InvoicingSettings) =>
    automationInput ? String(automationInput[key]) : "";
  const num = (raw: string, fallback: number) => {
    const n = parseInt(raw, 10);
    return Number.isFinite(n) && n >= 0 ? n : fallback;
  };

  async function save() {
    if (!input) return;
    setSaving(true);
    setMessage(null);
    try {
      if (profileDirty) {
        const next = await admin.updateBillingProfile({ ...input, tva_rate: decimal(input.tva_rate) });
        setProfile(next);
        setInput(next);
      }
      if (automationDirty && automationInput) {
        const next = await admin.updateInvoicingSettings(automationInput);
        setAutomation(next);
        setAutomationInput(next);
      }
      setErrors({});
      setSaved(true);
      setTimeout(() => setSaved(false), 2500);
    } catch (e) {
      if (e instanceof ApiError && e.status === 422) {
        setErrors(e.errors);
        const n = Object.keys(e.errors).length;
        setMessage(n === 1 ? Object.values(e.errors)[0][0] : `${n} fields need attention.`);
      } else {
        setMessage(e instanceof Error ? e.message : "Saving failed.");
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <div>
      <h1 className="page-title">Invoicing</h1>
      <p className="mt-2 max-w-[60ch] text-sm text-[var(--fg-dim)]">
        The details printed at the top of every quote and invoice. Only the
        name is required — leave the rest empty until there is something to
        put in it, and it simply will not be printed.
      </p>

      <div className="mt-8 flex flex-col gap-8 pb-28">
        <section className="border border-[var(--hairline)] bg-[var(--panel)]">
          <Heading title="Who is billing" hint="Name and how to reach you" />
          <div className="grid gap-5 p-5 sm:grid-cols-2">
            <Field label="Name" hint="As the client knows you" error={err("name")}>
              <input
                className="admin-input"
                maxLength={120}
                value={text("name")}
                aria-invalid={!!err("name")}
                onChange={(e) => set("name", e.target.value)}
              />
            </Field>
            <Field
              label="Legal name"
              hint="The registered entity, once there is one"
              error={err("legal_name")}
            >
              <input
                className="admin-input"
                maxLength={160}
                value={text("legal_name")}
                onChange={(e) => set("legal_name", e.target.value)}
              />
            </Field>
            <Field label="Email" error={err("email")}>
              <input
                type="email"
                className="admin-input"
                value={text("email")}
                aria-invalid={!!err("email")}
                onChange={(e) => set("email", e.target.value.trim())}
              />
            </Field>
            <Field label="Phone" error={err("phone")}>
              <input
                type="tel"
                className="admin-input tabular-nums"
                value={text("phone")}
                aria-invalid={!!err("phone")}
                onChange={(e) => set("phone", e.target.value)}
              />
            </Field>
            <Field label="Address" error={err("address")}>
              <input
                className="admin-input"
                maxLength={190}
                value={text("address")}
                onChange={(e) => set("address", e.target.value)}
              />
            </Field>
            <div className="grid grid-cols-2 gap-5">
              <Field label="City" error={err("city")}>
                <input
                  className="admin-input"
                  maxLength={80}
                  value={text("city")}
                  onChange={(e) => set("city", e.target.value)}
                />
              </Field>
              <Field label="Country" error={err("country")}>
                <input
                  className="admin-input"
                  maxLength={80}
                  value={text("country")}
                  onChange={(e) => set("country", e.target.value)}
                />
              </Field>
            </div>
          </div>
        </section>

        <section className="border border-[var(--hairline)] bg-[var(--panel)]">
          <Heading
            title="Company numbers"
            hint="Leave empty until they exist — nothing is printed for a blank one"
          />
          <div className="grid gap-5 p-5 sm:grid-cols-4">
            <Field label="ICE" error={err("ice")}>
              <input
                className="admin-input font-mono text-sm tabular-nums"
                maxLength={20}
                value={text("ice")}
                onChange={(e) => set("ice", e.target.value)}
              />
            </Field>
            <Field label="IF" error={err("if")}>
              <input
                className="admin-input font-mono text-sm tabular-nums"
                maxLength={20}
                value={text("if")}
                onChange={(e) => set("if", e.target.value)}
              />
            </Field>
            <Field label="RC" error={err("rc")}>
              <input
                className="admin-input font-mono text-sm"
                maxLength={30}
                value={text("rc")}
                onChange={(e) => set("rc", e.target.value)}
              />
            </Field>
            <Field label="Patente" error={err("patente")}>
              <input
                className="admin-input font-mono text-sm"
                maxLength={30}
                value={text("patente")}
                onChange={(e) => set("patente", e.target.value)}
              />
            </Field>
          </div>
        </section>

        <section className="border border-[var(--hairline)] bg-[var(--panel)]">
          <Heading title="How they pay" hint="Bank details, VAT and the standard terms" />
          <div className="grid gap-5 p-5 sm:grid-cols-2">
            <Field label="Bank" error={err("bank_name")}>
              <input
                className="admin-input"
                maxLength={80}
                value={text("bank_name")}
                onChange={(e) => set("bank_name", e.target.value)}
              />
            </Field>
            <Field label="RIB" hint="Printed on the invoice, so they can transfer" error={err("rib")}>
              <input
                className="admin-input font-mono text-sm tabular-nums"
                maxLength={34}
                value={text("rib")}
                onChange={(e) => set("rib", e.target.value)}
              />
            </Field>
            <Field
              label="VAT %"
              hint="Zero while you are not registered. Every new document starts from this."
              error={err("tva_rate")}
            >
              <input
                inputMode="decimal"
                className="admin-input tabular-nums"
                value={text("tva_rate")}
                aria-invalid={!!err("tva_rate")}
                onChange={(e) => set("tva_rate", e.target.value)}
              />
            </Field>
            <div className="sm:col-span-2">
              <Field
                label="Payment terms"
                hint="Copied onto every new document — 50% to start, 50% on delivery, and the like"
                error={err("payment_terms")}
              >
                <textarea
                  rows={3}
                  maxLength={2000}
                  className="admin-input resize-y leading-relaxed"
                  value={text("payment_terms")}
                  onChange={(e) => set("payment_terms", e.target.value)}
                />
              </Field>
            </div>
            <div className="sm:col-span-2">
              <Field
                label="Footer line"
                hint="One quiet line at the very bottom of the page"
                error={err("footer_note")}
              >
                <input
                  className="admin-input"
                  maxLength={500}
                  value={text("footer_note")}
                  onChange={(e) => set("footer_note", e.target.value)}
                />
              </Field>
            </div>
          </div>
        </section>

        {automationInput && (
          <section className="border border-[var(--hairline)] bg-[var(--panel)]">
            <Heading
              title="Automation"
              hint="The monthly run writes drafts only — nothing is ever sent on its own"
            />
            <div className="divide-y divide-[var(--hairline)]">
              <Toggle
                label="Monthly invoice drafts"
                hint="On the first of the month, a draft invoice is written for every engagement that runs on. You read and send each one yourself."
                checked={automationInput.auto_drafts}
                onChange={(v) => setAuto("auto_drafts", v)}
              />
              <Toggle
                label="Overdue reminders"
                hint="A WhatsApp nudge goes to the client when an issued invoice stays unpaid. Nothing is sent while this is off."
                checked={automationInput.reminders_enabled}
                onChange={(v) => setAuto("reminders_enabled", v)}
              />
            </div>
            <div className="grid gap-5 border-t border-[var(--hairline)] p-5 sm:grid-cols-3">
              <Field
                label="Catch up, months"
                hint="How far back the monthly run looks for months nobody billed"
                error={err("draft_lookback_months")}
              >
                <input
                  inputMode="numeric"
                  className="admin-input tabular-nums"
                  value={autoNum("draft_lookback_months")}
                  aria-invalid={!!err("draft_lookback_months")}
                  onChange={(e) =>
                    setAuto("draft_lookback_months", num(e.target.value, automationInput.draft_lookback_months))
                  }
                />
              </Field>
              <Field
                label="Unbilled list, months"
                hint="How far back the Today page lists months not billed"
                error={err("unbilled_lookback_months")}
              >
                <input
                  inputMode="numeric"
                  className="admin-input tabular-nums"
                  value={autoNum("unbilled_lookback_months")}
                  aria-invalid={!!err("unbilled_lookback_months")}
                  onChange={(e) =>
                    setAuto("unbilled_lookback_months", num(e.target.value, automationInput.unbilled_lookback_months))
                  }
                />
              </Field>
              <Field
                label="First reminder, days late"
                hint="How many days past the due date before the first nudge"
                error={err("reminder_first_after_days")}
              >
                <input
                  inputMode="numeric"
                  className="admin-input tabular-nums"
                  value={autoNum("reminder_first_after_days")}
                  aria-invalid={!!err("reminder_first_after_days")}
                  onChange={(e) =>
                    setAuto("reminder_first_after_days", num(e.target.value, automationInput.reminder_first_after_days))
                  }
                />
              </Field>
              <Field
                label="Then every, days"
                hint="The gap between one reminder and the next"
                error={err("reminder_every_days")}
              >
                <input
                  inputMode="numeric"
                  className="admin-input tabular-nums"
                  value={autoNum("reminder_every_days")}
                  aria-invalid={!!err("reminder_every_days")}
                  onChange={(e) =>
                    setAuto("reminder_every_days", num(e.target.value, automationInput.reminder_every_days))
                  }
                />
              </Field>
              <Field
                label="Reminders, at most"
                hint="After this many, the invoice is left to you"
                error={err("reminder_max")}
              >
                <input
                  inputMode="numeric"
                  className="admin-input tabular-nums"
                  value={autoNum("reminder_max")}
                  aria-invalid={!!err("reminder_max")}
                  onChange={(e) =>
                    setAuto("reminder_max", num(e.target.value, automationInput.reminder_max))
                  }
                />
              </Field>
            </div>
            {scheduler && (
              <p
                className={`border-t border-[var(--hairline)] px-5 py-3.5 text-xs ${
                  scheduler.running ? "text-[var(--fg-faint)]" : "text-[var(--signal-ink)]"
                }`}
              >
                {scheduler.running
                  ? `The scheduler is running — it last checked in ${scheduler.last_heartbeat ?? "recently"}.`
                  : "The scheduler is not running on the server, so drafts and reminders will not fire until it is."}
              </p>
            )}
          </section>
        )}
      </div>

      <SaveBar
        dirty={dirty}
        saving={saving}
        saved={saved}
        message={message}
        savedMessage="Saved. New documents will use these details."
        onSave={save}
        onDiscard={() => {
          setInput(profile);
          setAutomationInput(automation);
          setErrors({});
          setMessage(null);
        }}
      />
    </div>
  );
}
