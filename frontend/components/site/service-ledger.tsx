import { Link } from "@/i18n/navigation";

/**
 * A service as a ledger.
 *
 * The page used to put the six parts inside one bordered figure, numbered like
 * an assembly drawing, each part a paragraph in a box. It read as a
 * specification, which was the idea, but a specification of nothing: every
 * claim sat in the same box with nothing beside it to check.
 *
 * A ledger puts the claim and the thing itself on the same line. On the left
 * the part and what it promises; on the right a specimen of the actual article:
 * the measured number, the deposit line, the language list, the handover. The
 * reader can look at the evidence without leaving the row, and follow a link
 * where there is a page behind it.
 *
 * Nothing is claimed here that the site does not already publish elsewhere, and
 * a row without a specimen simply carries none rather than inventing one.
 */

export type LedgerPart = {
  term: string;
  note: string;
  /** The specimen: a real figure, line or list from something we published. */
  specimen?: {
    value: string;
    caption: string;
    href?: string;
    linkLabel?: string;
  };
};

type Props = {
  heading: string;
  /** "Six parts", counted from the list rather than typed. */
  countLabel: string;
  claimLabel: string;
  specimenLabel: string;
  parts: readonly LedgerPart[];
  /** The terms line the figure used to print: one scope, one price. */
  foot: string;
};

export function ServiceLedger({
  heading,
  countLabel,
  claimLabel,
  specimenLabel,
  parts,
  foot,
}: Props) {
  return (
    <section className="mt-16">
      <div className="flex flex-wrap items-baseline justify-between gap-4 border-t border-[var(--fg-faint)] pt-4">
        <h2 className="font-mono text-[0.72rem] uppercase tracking-[0.18em] text-[var(--fg)]">
          {heading}
        </h2>
        <span className="font-mono text-[0.68rem] uppercase tracking-[0.14em] text-[var(--fg-faint)]">
          {countLabel}
        </span>
      </div>

      {/* The ledger's own head, on a wide screen only: on a phone each row
          carries its own labels and a header row would only eat the fold. */}
      <div className="mt-6 hidden grid-cols-[2.5rem_minmax(0,1fr)_minmax(0,19rem)] gap-8 border-b border-[var(--hairline)] pb-2 font-mono text-[0.6rem] uppercase tracking-[0.14em] text-[var(--fg-faint)] lg:grid">
        <span>—</span>
        <span>{claimLabel}</span>
        <span>{specimenLabel}</span>
      </div>

      <ol>
        {parts.map((part, index) => (
          <li
            key={part.term}
            className="grid gap-x-8 gap-y-4 border-b border-[var(--hairline)] py-7 lg:grid-cols-[2.5rem_minmax(0,1fr)_minmax(0,19rem)] lg:items-start"
          >
            <span className="font-mono text-[0.72rem] tracking-[0.16em] text-signal">
              {String(index + 1).padStart(2, "0")}
            </span>

            <div>
              <h3 className="max-w-[34ch] font-display text-xl font-semibold leading-tight tracking-tight">
                {part.term}
              </h3>
              <p className="mt-2 max-w-[56ch] leading-relaxed text-[var(--fg-dim)]">
                {part.note}
              </p>
            </div>

            {part.specimen ? (
              <div className="rounded-[3px] border border-[var(--hairline)] bg-[var(--panel)] px-4 py-3">
                <p className="font-display text-lg font-semibold tracking-tight tabular-nums text-[var(--fg)]">
                  {part.specimen.value}
                </p>
                <p className="mt-1 text-xs leading-relaxed text-[var(--fg-dim)]">
                  {part.specimen.caption}
                </p>
                {part.specimen.href && part.specimen.linkLabel && (
                  <Link
                    href={part.specimen.href}
                    className="mt-2 inline-flex items-center gap-1.5 font-mono text-[0.62rem] uppercase tracking-[0.12em] text-[var(--link)] underline-offset-4 hover:underline"
                  >
                    {part.specimen.linkLabel}
                    <span aria-hidden="true">→</span>
                  </Link>
                )}
              </div>
            ) : (
              <span aria-hidden="true" />
            )}
          </li>
        ))}
      </ol>

      {/* The terms line the figure printed along its bottom edge: kept, because
          it is the one line that says what the six parts cost in shape. */}
      <p className="pt-5 font-mono text-[0.72rem] uppercase tracking-[0.18em] text-[var(--fg-faint)]">
        {foot}
      </p>
    </section>
  );
}
