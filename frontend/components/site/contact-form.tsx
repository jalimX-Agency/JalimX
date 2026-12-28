"use client";

import { useTranslations } from "next-intl";
import { useEffect, useMemo, useRef, useState } from "react";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

import {
  Turnstile,
  TURNSTILE_SITE_KEY,
  type TurnstileHandle,
} from "@/components/site/turnstile";
import { ApiError, api, t as pickLocale, type Locale, type Service } from "@/lib/api/client";
import {
  CURRENCIES,
  CURRENCY_MARK,
  budgetLabels,
  currencyForTimeZone,
  readStoredCurrency,
  rememberCurrency,
  type Currency,
} from "@/lib/currency";

/**
 * The contact form.
 *
 * Validation lives in Laravel — this renders whatever the 422 comes back with
 * rather than duplicating the rules here. Two copies of the same rules drift,
 * and the copy that matters is the one the server enforces.
 *
 * Server messages arrive in English regardless of locale; translating them
 * would mean maintaining a message map that silently rots every time a rule
 * changes. Laravel's own translation files are the right place for that, and
 * they can be added without touching this component.
 */

type Props = {
  services: Service[];
  locale: Locale;
  /** Where the no-check fallback sends the enquiry. */
  email?: string;
};

type Status = "idle" | "sending" | "sent";

/** An international number: optional +, then 7 to 15 digits with common separators. */
function validPhone(value: string): boolean {
  // Arabic-Indic and Persian digits count as digits; the API normalises them.
  const latin = value.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660)).replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0));
  if (!/^\+?[\d\s().\-]+$/.test(latin)) return false;
  const digits = latin.replace(/\D/g, "").length;
  return digits >= 7 && digits <= 15;
}

export function ContactForm({ services, locale, email }: Props) {
  const t = useTranslations("contact.form");

  const [status, setStatus] = useState<Status>("idle");
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [failure, setFailure] = useState<string | null>(null);

  // The spam check. Without a site key the form has none, and the API (which
  // only asks for it when it has its own secret) takes the form as before.
  const guarded = TURNSTILE_SITE_KEY !== "";
  const [token, setToken] = useState<string | null>(null);
  const [checkUnavailable, setCheckUnavailable] = useState(false);
  /*
   * The check has eight seconds to produce a token. A blocked script reports
   * itself and lands here immediately; a slow one gets time to arrive on a bad
   * connection. After that the form stops offering a button it cannot enable
   * and hands the visitor a way to send the enquiry that needs no check.
   */
  const [checkStalled, setCheckStalled] = useState(false);
  const [values, setValues] = useState<Record<string, string>>({});

  /*
   * The currency the budget brackets are written in. Nobody is asked where
   * they are: the browser's own timezone already answers it, which costs no
   * request, no permission and no cookie. A visitor who would rather read the
   * brackets in another currency says so on the field's label, and the choice
   * is remembered for the next visit.
   */
  const [currency, setCurrency] = useState<Currency>("EUR");

  useEffect(() => {
    const stored = readStoredCurrency();
    setCurrency(stored ?? currencyForTimeZone(Intl.DateTimeFormat().resolvedOptions().timeZone));
  }, []);

  const budgets = useMemo(() => budgetLabels(locale, currency, t), [locale, currency, t]);

  const chooseCurrency = (next: Currency) => {
    setCurrency(next);
    rememberCurrency(next);
  };

  useEffect(() => {
    if (!guarded || token || checkUnavailable) return;
    const id = setTimeout(() => setCheckStalled(true), 8000);
    return () => clearTimeout(id);
  }, [guarded, token, checkUnavailable]);
  const widget = useRef<TurnstileHandle | null>(null);
  const formEl = useRef<HTMLFormElement | null>(null);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    // Checked here too, before the spam token is spent on a number that the
    // server would bounce. Same rule as the API: 7 to 15 digits, written
    // with a "+", spaces, dots, dashes or brackets.
    const typed = String(new FormData(event.currentTarget).get("phone") ?? "").trim();
    if (!validPhone(typed)) {
      setErrors({ phone: [t("phoneInvalid")] });
      document.getElementById("phone")?.focus();
      return;
    }

    if (guarded && !token) {
      setFailure(t("checkPending"));
      return;
    }

    setStatus("sending");
    setErrors({});
    setFailure(null);

    const form = new FormData(event.currentTarget);

    try {
      await api.leads.create({
        name: String(form.get("name") ?? ""),
        email: String(form.get("email") ?? ""),
        // Required now, so an empty field is sent as empty and the server's
        // "phone is required" message comes back against the right field.
        phone: String(form.get("phone") ?? ""),
        company: String(form.get("company") ?? "") || null,
        budget_range: String(form.get("budget_range") ?? "") || null,
        service_interest: String(form.get("service_interest") ?? "") || null,
        message: String(form.get("message") ?? ""),
        locale,
        source: "contact-page",
        turnstile_token: token,
      });

      setStatus("sent");
    } catch (error) {
      setStatus("idle");

      // A token is good for one try, whatever the outcome: ask for a new one.
      widget.current?.reset();
      setToken(null);

      if (error instanceof ApiError) {
        if (error.errors?.turnstile) {
          setFailure(t("verifyFailed"));
          return;
        }
        if (error.errors) setErrors(error.errors);
        else if (error.status === 429) setFailure(t("throttled"));
        else setFailure(error.message);
        return;
      }

      setFailure(t("networkError"));
    }
  }

  if (status === "sent") {
    return (
      <div
        role="status"
        className="rounded-xl border border-[var(--hairline)] bg-[var(--panel)] p-8"
      >
        <h2 className="font-display text-2xl font-semibold tracking-tight">
          {t("successTitle")}
        </h2>
        <p className="mt-3 max-w-[46ch] text-[var(--fg-dim)]">
          {t("successBody")}
        </p>
      </div>
    );
  }

  const busy = status === "sending";
  const optional = t("optional");

  // No token and no prospect of one: a script that failed, or one that has had
  // its eight seconds. A token arriving later clears this by itself.
  const checkBlocked = guarded && !token && (checkUnavailable || checkStalled);

  /*
   * What the fallback sends. Built from the form's own fields at the moment
   * the link is used, not from state: the two selects are Radix controls that
   * write to a hidden native select, and a programmatic change there fires no
   * input event, so state can lag behind what the visitor picked. The payload
   * is untouched and still carries the values.
   */
  const chosenService = (slug?: string) => {
    if (!slug) return "";
    const match = services.find((service) => service.slug === slug);
    return match ? pickLocale(match.title, locale) : slug;
  };

  // The budget options carry their own label as the value, currency included,
  // so what the visitor read is what reaches the studio.
  const chosenBudget = (value?: string) => value ?? "";

  const mailtoFor = (fields: Record<string, string>) => {
    const body = [
      `${t("name")}: ${fields.name ?? ""}`,
      `${t("email")}: ${fields.email ?? ""}`,
      `${t("phone")}: ${fields.phone ?? ""}`,
      `${t("company")}: ${fields.company ?? ""}`,
      `${t("service")}: ${chosenService(fields.service_interest)}`,
      `${t("budget")}: ${chosenBudget(fields.budget_range)}`,
      "",
      `${t("message")}:`,
      fields.message ?? "",
    ].join("\n");

    return `mailto:${email ?? ""}?subject=${encodeURIComponent(
      t("fallbackSubject")
    )}&body=${encodeURIComponent(body)}`;
  };

  const readFields = (): Record<string, string> =>
    formEl.current
      ? (Object.fromEntries(new FormData(formEl.current).entries()) as Record<string, string>)
      : values;

  // Rebuilt from the live form at the moment the link is used, so the two
  // Radix selects cannot leave the mail behind: they write to a hidden
  // native select, which fires change rather than input.
  const mailto = mailtoFor(values);

  return (
    <form
      ref={formEl}
      onSubmit={onSubmit}
      onInput={(event) => {
        const data = new FormData(event.currentTarget);
        setValues(Object.fromEntries(data.entries()) as Record<string, string>);
      }}
      onChange={(event) => {
        const data = new FormData(event.currentTarget);
        setValues(Object.fromEntries(data.entries()) as Record<string, string>);
      }}
      noValidate
      className="flex flex-col gap-9"
    >
      <div className="grid gap-px border border-[var(--hairline)] bg-[var(--hairline)] sm:grid-cols-2">
        <Field label={t("name")} name="name" errors={errors.name} required>
          <input id="name" name="name" autoComplete="name" className="field" disabled={busy} />
        </Field>

        <Field label={t("email")} name="email" errors={errors.email} required>
          <input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            className="field"
            disabled={busy}
          />
        </Field>

        <Field label={t("phone")} name="phone" errors={errors.phone} required>
          <input
            id="phone"
            name="phone"
            type="tel"
            autoComplete="tel"
            inputMode="tel"
            aria-describedby="phone-hint"
            className="field"
            disabled={busy}
          />
          <p id="phone-hint" className="text-xs leading-snug text-[var(--fg-faint)]">
            {t("phoneHint")}
          </p>
        </Field>

        <Field label={t("company")} name="company" errors={errors.company} optional={optional}>
          <input
            id="company"
            name="company"
            autoComplete="organization"
            className="field"
            disabled={busy}
          />
        </Field>

        <Field
          label={t("service")}
          name="service_interest"
          errors={errors.service_interest}
          optional={optional}
        >
          {/* Radix renders a hidden native select for `name`, so this still
              submits with the rest of the FormData and needs no state here. */}
          <Select name="service_interest" disabled={busy}>
            <SelectTrigger id="service_interest" aria-label={t("service")}>
              <SelectValue placeholder={t("choose")} />
            </SelectTrigger>
            <SelectContent>
              {services.map((service) => (
                <SelectItem key={service.slug} value={service.slug}>
                  {pickLocale(service.title, locale)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>

        <Field
          label={t("budget")}
          name="budget_range"
          errors={errors.budget_range}
          optional={optional}
          aside={
            <span className="flex items-baseline gap-2" role="group" aria-label={t("currency")}>
              {CURRENCIES.map((code) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => chooseCurrency(code)}
                  aria-pressed={code === currency}
                  aria-label={code}
                  disabled={busy}
                  className={`font-mono text-[0.62rem] uppercase tracking-[0.14em] transition-colors ${
                    code === currency
                      ? "text-[var(--link)]"
                      : "text-[var(--fg-faint)] hover:text-[var(--fg-dim)]"
                  }`}
                >
                  {CURRENCY_MARK[code]}
                </button>
              ))}
            </span>
          }
        >
          {/* Keyed on the currency: switching it asks for the bracket again
              rather than leaving a euro answer sitting in a dollar field. */}
          <Select key={currency} name="budget_range" disabled={busy}>
            <SelectTrigger id="budget_range" aria-label={t("budget")}>
              <SelectValue placeholder={t("choose")} />
            </SelectTrigger>
            <SelectContent>
              {budgets.map((label) => (
                <SelectItem key={label} value={label}>
                  {label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>

        <Field
          label={t("message")}
          name="message"
          errors={errors.message}
          required
          span
        >
          <textarea
            id="message"
            name="message"
            rows={6}
            className="field resize-y"
            placeholder={t("messagePlaceholder")}
            disabled={busy}
          />
        </Field>
      </div>

      {failure && (
        <p role="alert" className="text-sm text-[var(--color-signal)]">
          {failure}
        </p>
      )}

      {guarded && (
        <Turnstile
          locale={locale}
          handle={widget}
          onToken={(value) => {
            setToken(value);
            if (value) setCheckUnavailable(false);
          }}
          onUnavailable={() => setCheckUnavailable(true)}
        />
      )}

      {checkBlocked && (
        <p role="status" className="text-sm text-[var(--fg-dim)]">
          {t("fallbackWhy")}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-5">
        {checkBlocked ? (
          <a
            href={mailto}
            onClick={(event) => {
              event.currentTarget.setAttribute("href", mailtoFor(readFields()));
            }}
            className="cta"
          >
            {t("fallbackAction")}
          </a>
        ) : (
          <button type="submit" className="cta" disabled={busy || (guarded && !token)}>
            {busy ? t("sending") : guarded && !token ? t("verifying") : t("submit")}
          </button>
        )}
        <p className="text-xs text-[var(--fg-faint)]">{t("note")}</p>
      </div>
    </form>
  );
}

function Field({
  label,
  name,
  errors,
  required,
  optional,
  aside,
  span,
  children,
}: {
  label: string;
  name: string;
  errors?: string[];
  required?: boolean;
  optional?: string;
  /** A control that belongs to the label, not the field: the budget currency. */
  aside?: React.ReactNode;
  /** Full width across the sheet, for the one field that needs the room. */
  span?: boolean;
  children: React.ReactNode;
}) {
  const error = errors?.[0];

  return (
    /*
     * A cell, not a box. Its edges are the grid's background showing through a
     * 1px gap, so neighbouring fields share a rule instead of each drawing its
     * own and doubling it — the same construction as the title block on
     * /approach, which is where this form's language comes from.
     *
     * `focus-within` rather than `peer`: the thing being styled is the cell
     * around the control, not a sibling of it.
     */
    <div
      className={`group flex flex-col gap-2 bg-[var(--panel)] px-4 py-3.5 transition-colors duration-200 focus-within:bg-[color-mix(in_oklab,var(--link)_5%,var(--panel))] ${
        span ? "sm:col-span-2" : ""
      }`}
    >
      <div className="flex items-baseline justify-between gap-3">
        <label
          htmlFor={name}
          className="font-mono text-[0.62rem] uppercase tracking-[0.14em] text-[var(--fg-faint)] transition-colors group-focus-within:text-[var(--link)]"
        >
          {label}
          {required && <span aria-hidden="true"> *</span>}
          {optional && (
            <span className="normal-case tracking-normal"> — {optional}</span>
          )}
        </label>
        {aside}
      </div>

      {children}

      {error && (
        <p className="text-xs text-[var(--color-signal)]" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
