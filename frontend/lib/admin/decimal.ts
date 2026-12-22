/**
 * An amount the way people type it, turned into the way the API reads it.
 *
 * "1 500,50", "1.500,50", "1,500.50" and "1500.5" are all the same money.
 * When both marks are there, the last one is the decimal mark. A lone comma
 * followed by exactly three digits groups thousands ("1,500"), because no
 * price has a thousandth of a dirham; "0,125" stays a fraction.
 */
export function decimal(raw: string | number | null | undefined): string {
  const s = String(raw ?? "").replace(/[\s'’]/g, "");
  const marks = s.match(/[.,]/g) ?? [];
  if (marks.length === 0) return s;

  const at = Math.max(s.lastIndexOf(","), s.lastIndexOf("."));
  const whole = s.slice(0, at);
  const cents = s.slice(at + 1);
  const mixed = s.includes(",") && s.includes(".");
  const grouped =
    !mixed && cents.length === 3 && (marks.length > 1 || (s[at] === "," && !/^-?0*$/.test(whole)));
  if (grouped) return s.replace(/[.,]/g, "");

  const digits = whole.replace(/[.,]/g, "") || "0";
  return cents ? `${digits}.${cents}` : digits;
}

/** True for something that is an amount: not empty, not a word. */
export const isAmount = (raw: string | number | null | undefined) => /^-?\d+(\.\d+)?$/.test(decimal(raw));

/** The amount as a number, 0 while it is not one yet, so a total never says NaN. */
export const amountOf = (raw: string | number | null | undefined) => (isAmount(raw) ? Number(decimal(raw)) : 0);
