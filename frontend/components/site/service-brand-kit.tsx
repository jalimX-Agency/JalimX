import { Link } from "@/i18n/navigation";

/**
 * The brand identity page, laid out as the thing it sells: a set of parts.
 *
 * The other service pages open on a heading, a paragraph and a button, and
 * then draw an exploded figure of what is included. This one shows the parts
 * first, at the size they are actually received — a mark in three sizes, the
 * palette and the type, the guide, the files, the applied versions — and puts
 * the sentence and the way in beside them. A buyer deciding on an identity
 * wants to see what lands on their desk before they read anything.
 *
 * The specimens are drawn in the site's own paper, not photographs of work we
 * do not have: no client's logo appears here, and nothing pretends to be a
 * delivered identity. What each tile says it is, it is: a mark scaled three
 * ways, five colours, a type sample, a list of files, a profile frame.
 */

type Item = { term: string; note: string };

type Props = {
  title: string;
  label: string;
  h1: string;
  tagline: string;
  body: string;
  items: Item[];
  forHeading: string;
  forText: string;
  cta: string;
  setHeading: string;
  setNote: string;
  nextHeading: string;
  nextSteps: string[];
  allServices: string;
};

function Mark({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={className}>
      <rect width="24" height="24" rx="1.5" fill="currentColor" />
      <path d="M4 19.5 L19.5 4" stroke="white" strokeWidth="3.4" />
    </svg>
  );
}

/**
 * One specimen per tile, each with a single element a person can make out at
 * 1x: the mark big enough to recognise inside the three shapes it has to
 * survive, real colour swatches beside a type sample, a page of rules, the
 * file formats, and the mark applied to a profile and a listing.
 */
function Specimen({ index }: { index: number }) {
  if (index === 0) {
    return (
      <span className="flex h-full w-full items-center justify-center gap-2 text-[var(--fg)]">
        <span className="flex h-[3.25rem] w-[3.25rem] items-center justify-center border border-[var(--fg-faint)] bg-white">
          <Mark className="h-8 w-8" />
        </span>
        <span className="flex h-[2.4rem] w-[4.6rem] items-center gap-1.5 border border-[var(--fg-faint)] bg-white px-1.5">
          <Mark className="h-5 w-5 shrink-0" />
          <span className="flex flex-col gap-1">
            <span className="h-px w-8 bg-[var(--fg-faint)]" />
            <span className="h-px w-5 bg-[var(--fg-faint)] opacity-70" />
          </span>
        </span>
        <span className="flex h-[4.4rem] w-[2.5rem] flex-col items-center gap-1.5 border border-[var(--fg-faint)] bg-white py-2">
          <Mark className="h-4 w-4" />
          <span className="h-px w-4 bg-[var(--fg-faint)]" />
          <span className="h-px w-3 bg-[var(--fg-faint)] opacity-70" />
        </span>
      </span>
    );
  }
  if (index === 1) {
    return (
      <span className="flex h-full w-full flex-col justify-center gap-3">
        <span className="flex h-14 w-full">
          {["#111111", "#2F4BD8", "#C9563B", "#E7E1D6", "#F7F4EE"].map((c) => (
            <span key={c} className="flex-1 border border-[var(--hairline)]" style={{ background: c }} />
          ))}
        </span>
        <span className="flex items-end justify-between">
          <span className="font-display text-[2rem] font-semibold leading-none">Aa</span>
          <span className="font-mono text-[0.5rem] uppercase leading-tight tracking-[0.1em] text-[var(--fg-faint)]">
            Display
            <br />
            &amp; text
          </span>
        </span>
      </span>
    );
  }
  if (index === 2) {
    return (
      <span className="flex h-full w-full items-center justify-center gap-3">
        <span className="flex h-[5.2rem] w-[3.8rem] flex-col gap-1.5 border border-[var(--fg-faint)] bg-white p-2">
          <span className="h-1 w-8 bg-[var(--fg)] opacity-80" />
          <span className="mt-1 h-px w-full bg-[var(--fg-faint)]" />
          <span className="h-px w-full bg-[var(--fg-faint)]" />
          <span className="h-px w-3/4 bg-[var(--fg-faint)]" />
          <span className="mt-1 h-px w-full bg-[var(--fg-faint)]" />
          <span className="h-px w-2/3 bg-[var(--fg-faint)]" />
        </span>
        <span className="font-mono text-[0.52rem] uppercase leading-relaxed tracking-[0.12em] text-[var(--fg-faint)]">
          Guide
          <br />
          &amp; rules
        </span>
      </span>
    );
  }
  if (index === 3) {
    return (
      <span className="flex h-full w-full flex-col justify-center gap-1.5">
        {["SVG", "PDF", "PNG", "EPS"].map((f) => (
          <span key={f} className="flex items-center gap-2">
            <span className="flex h-4 w-3 items-start justify-center border border-[var(--fg-faint)] bg-white">
              <span className="mt-0.5 h-px w-1.5 bg-[var(--fg-faint)]" />
            </span>
            <span className="font-mono text-[0.66rem] uppercase tracking-[0.12em] text-[var(--fg-dim)]">
              {f}
            </span>
          </span>
        ))}
      </span>
    );
  }
  return (
    <span className="flex h-full w-full items-center justify-center gap-2">
      <span className="flex h-[3.4rem] w-[3.4rem] items-center justify-center rounded-full border border-[var(--fg-faint)] bg-white">
        <Mark className="h-6 w-6" />
      </span>
      <span className="flex h-[3.8rem] w-[5.6rem] flex-col gap-1 border border-[var(--fg-faint)] bg-white p-1.5">
        <span className="flex items-center gap-1">
          <Mark className="h-3 w-3" />
          <span className="h-px w-6 bg-[var(--fg-faint)]" />
        </span>
        <span className="mt-1 h-px w-full bg-[var(--fg-faint)]" />
        <span className="h-px w-3/4 bg-[var(--fg-faint)]" />
        <span className="h-px w-1/2 bg-[var(--fg-faint)]" />
      </span>
    </span>
  );
}

export function ServiceBrandKit({
  title,
  label,
  h1,
  tagline,
  body,
  items,
  forHeading,
  forText,
  cta,
  setHeading,
  setNote,
  nextHeading,
  nextSteps,
  allServices,
}: Props) {
  return (
    <main className="mx-auto max-w-6xl px-6 py-14 sm:px-10 md:py-20">
      <Link
        href="/services"
        className="font-mono text-[0.72rem] uppercase tracking-[0.18em] text-[var(--fg-faint)] hover:text-[var(--fg)]"
      >
        ← {allServices}
      </Link>

      <div className="mt-8 grid gap-10 md:grid-cols-12">
        <div className="md:col-span-7">
          <p className="font-mono text-[0.68rem] uppercase tracking-[0.18em] text-[var(--fg-faint)]">
            {label}
          </p>
          <h1 className="mt-3 max-w-[20ch] font-display text-[clamp(2.1rem,4.4vw,3.2rem)] font-semibold leading-[1.05] tracking-[-0.02em] text-balance">
            {h1}
          </h1>
          {tagline && (
            <p className="mt-4 max-w-[34ch] font-display text-lg text-[var(--link)]">{tagline}</p>
          )}
        </div>

        <div className="md:col-span-5 md:pt-1">
          <p className="max-w-[46ch] leading-relaxed text-[var(--fg-dim)]">{body}</p>
          <div className="mt-6 flex flex-wrap items-center gap-4">
            <Link href="/contact" className="cta">
              {cta}
            </Link>
            <span className="font-mono text-[0.62rem] uppercase tracking-[0.14em] text-[var(--fg-faint)]">
              {nextHeading}
            </span>
          </div>
          <ul className="mt-5 border-t border-[var(--hairline)]">
            {nextSteps.map((step, i) => (
              <li key={step} className="flex gap-3 border-b border-[var(--hairline)] py-2">
                <span className="font-mono text-[0.6rem] tabular-nums text-[var(--fg-faint)]">
                  {String(i + 1).padStart(2, "0")}
                </span>
                <span className="text-sm text-[var(--fg-dim)]">{step}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <section className="mt-16">
        <div className="flex flex-wrap items-baseline justify-between gap-3 border-b border-[var(--hairline)] pb-3">
          <h2 className="font-display text-2xl font-semibold tracking-tight">{setHeading}</h2>
          <p className="font-mono text-[0.66rem] uppercase tracking-[0.16em] text-[var(--fg-faint)]">
            {setNote}
          </p>
        </div>

        <ol className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {items.map((item, i) => (
            <li
              key={item.term}
              className="flex flex-col border border-[var(--hairline)] bg-white"
            >
              <div className="flex h-40 items-center justify-center border-b border-[var(--hairline)] px-3">
                <Specimen index={i} />
              </div>
              <div className="flex flex-1 flex-col p-4">
                <p className="font-mono text-[0.58rem] tabular-nums text-[var(--fg-faint)]">
                  {String(i + 1).padStart(2, "0")}
                </p>
                <p className="mt-1 font-display text-base font-semibold leading-snug tracking-tight">
                  {item.term}
                </p>
                <p className="mt-2 text-[0.85rem] leading-relaxed text-[var(--fg-dim)]">{item.note}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section className="mt-14 grid gap-6 border-t border-[var(--hairline)] pt-6 md:grid-cols-12">
        <h2 className="font-mono text-[0.7rem] uppercase tracking-[0.18em] text-[var(--fg-faint)] md:col-span-3">
          {forHeading}
        </h2>
        <p className="max-w-[64ch] text-lg leading-relaxed text-[var(--fg-dim)] md:col-span-9">
          {forText}
        </p>
      </section>
    </main>
  );
}
