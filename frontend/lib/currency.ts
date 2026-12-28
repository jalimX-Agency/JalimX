/**
 * The currency the budget field is written in.
 *
 * The form asks what a project is worth without asking where the visitor is:
 * the browser's timezone answers the second question for free, and the field's
 * label carries a three-mark switch for anyone whose answer would be wrong.
 * The brackets are the same question in each currency's own scale, not the
 * same numbers relabelled.
 */

export type Currency = "EUR" | "USD" | "MAD";

/** In the order the switch shows them. */
export const CURRENCIES: readonly Currency[] = ["EUR", "USD", "MAD"] as const;

/** What the switch prints, and what a dirham amount is written with. */
export const CURRENCY_MARK: Record<Currency, string> = {
  EUR: "€",
  USD: "$",
  MAD: "DH",
};

/**
 * The three bracket edges, in each currency's own scale: below the first, up
 * to the second, up to the third, over the third.
 *
 * Euro is the studio's own bracket, unchanged. Dirham is the same question in
 * the money a Moroccan visitor thinks in, at the round numbers that market
 * uses. Dollar mirrors the euro: it is the same bracket read in a currency of
 * the same order of magnitude, and inventing a different shape for it would
 * say something about the work that nobody decided.
 */
const EDGES: Record<Currency, readonly [number, number, number]> = {
  EUR: [1000, 3000, 8000],
  USD: [1000, 3000, 8000],
  MAD: [10000, 30000, 80000],
};

/** A bracket edge as the reader writes it: €1,000 in English, 1 000 € in French, 10 000 DH either way. */
function amount(locale: string, currency: Currency, value: number): string {
  if (currency === "MAD") {
    const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 0 }).format(value);
    return `${number} ${CURRENCY_MARK.MAD}`;
  }
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency,
    currencyDisplay: "narrowSymbol",
    maximumFractionDigits: 0,
  }).format(value);
}

type Translate = (key: string, values?: Record<string, string>) => string;

/**
 * The five options, in the visitor's language and the chosen currency. The
 * messages carry the shape ("Under {a}", "{a} – {b}"), the amounts are built
 * here, so a new currency needs no new copy.
 */
export function budgetLabels(locale: string, currency: Currency, t: Translate): string[] {
  const [a, b, c] = EDGES[currency].map((value) => amount(locale, currency, value));
  return [
    t("budgets.b1", { a }),
    t("budgets.b2", { a, b }),
    t("budgets.b3", { b, c }),
    t("budgets.b4", { c }),
    t("budgets.b5"),
  ];
}

/**
 * The currency to open on, from the timezone the browser reports. Morocco
 * reads dirhams; Europe reads euro; the Americas read dollars; everyone else
 * gets the studio's own bracket.
 */
export function currencyForTimeZone(timeZone?: string): Currency {
  if (!timeZone) return "EUR";
  if (timeZone === "Africa/Casablanca" || timeZone === "Africa/El_Aaiun") return "MAD";
  if (timeZone.startsWith("Europe/")) return "EUR";
  if (timeZone.startsWith("America/")) return "USD";
  return "EUR";
}

const STORAGE_KEY = "jalimx.budget-currency";

/** The currency this browser chose last time, if it chose one. */
export function readStoredCurrency(): Currency | null {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    return stored && (CURRENCIES as readonly string[]).includes(stored)
      ? (stored as Currency)
      : null;
  } catch {
    // A browser with storage turned off simply starts from the timezone.
    return null;
  }
}

/** Remember the choice for the next visit. */
export function rememberCurrency(currency: Currency): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, currency);
  } catch {
    // Nothing to do: the field still works for this visit.
  }
}
