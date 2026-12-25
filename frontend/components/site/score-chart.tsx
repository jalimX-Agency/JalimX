import type { Bar } from "@/lib/blog";

/**
 * The test scores as horizontal bars. Drawn in HTML and the site's own
 * colours, so it scales with the text, follows the language, and needs no
 * image file. The whole figure is one labelled image for a screen reader;
 * the bars themselves are hidden from it.
 */
export function ScoreChart({
  title,
  alt,
  caption,
  legendOurs,
  legendTheirs,
  bars,
  max = 100,
  unit,
  locale,
  flush,
}: {
  title: string;
  alt: string;
  caption?: string;
  legendOurs: string;
  legendTheirs: string;
  bars: Bar[];
  /** What a full-width bar stands for. */
  max?: number;
  /** Printed after each value, for a chart measured in seconds. */
  unit?: string;
  /** The reader's language, for a decimal comma where it belongs. */
  locale?: string;
  /** No top margin, for a card that supplies its own spacing. */
  flush?: boolean;
}) {
  return (
    <figure className={`${flush ? "" : "mt-8 "}rounded-[6px] border border-[var(--hairline)] bg-[var(--panel)] p-5 sm:p-6`}>
      <div role="img" aria-label={alt}>
        <p className="font-mono text-[0.7rem] uppercase tracking-[0.14em] text-[var(--fg-faint)]">{title}</p>
        <ul aria-hidden="true" className="mt-5 space-y-3">
          {bars.map((b) => (
            <li key={b.label} className="grid grid-cols-[6.5rem_1fr_3.5rem] items-center gap-3 text-sm sm:grid-cols-[8rem_1fr_4rem]">
              <span className="truncate text-[var(--fg-dim)]">{b.label}</span>
              <span className="relative h-3 bg-[color-mix(in_oklab,var(--fg)_6%,transparent)]">
                <span
                  className="absolute inset-y-0 left-0"
                  style={{ width: `${Math.min(100, (b.score / max) * 100)}%`, background: b.ours ? "var(--link)" : "var(--fg-faint)" }}
                />
              </span>
              <span className="text-right font-mono tabular-nums">
                {new Intl.NumberFormat(locale ?? "en-GB", {
                  maximumFractionDigits: 1,
                }).format(b.score)}
                {unit ? ` ${unit}` : ""}
              </span>
            </li>
          ))}
        </ul>
        <p aria-hidden="true" className="mt-5 flex flex-wrap gap-x-5 gap-y-1 font-mono text-[0.68rem] text-[var(--fg-faint)]">
          <span className="flex items-center gap-2"><i className="inline-block h-2.5 w-2.5" style={{ background: "var(--link)" }} />{legendOurs}</span>
          <span className="flex items-center gap-2"><i className="inline-block h-2.5 w-2.5" style={{ background: "var(--fg-faint)" }} />{legendTheirs}</span>
        </p>
      </div>
      {caption ? <figcaption className="mt-3 text-xs text-[var(--fg-faint)]">{caption}</figcaption> : null}
    </figure>
  );
}
