import { Link } from "@/i18n/navigation";

/**
 * The content and social page, laid out as a month.
 *
 * The question this service has to answer before anyone pays for it is "what
 * do I actually get", and the honest answer is a calendar, not a list of
 * adjectives. So the page opens on a month: twenty-one cells, the title set in
 * the first one, and the work that month actually produces sitting in the days
 * it lands on — a shoot day, a reel, a carousel, the captions in two
 * languages, the report at the end. The number in each cell is the part of the
 * scope it comes from, listed underneath, so the grid and the scope are the
 * same document read two ways.
 *
 * The days are illustrative and say so: no client's calendar is shown, and no
 * figure on this page is a promise about results.
 */

type Item = { term: string; note: string };

type Props = {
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
  monthHeading: string;
  monthNote: string;
  monthDays: string[];
  monthCells: { day: number; part: number; label: string; format: string }[];
};

const WEEK = 7;

/**
 * The number in a day cell is a part number, not a running count: the whole
 * promise of this page is that the calendar and the scope are one document
 * read two ways. That only holds if every number in a cell exists as a part
 * and every part appears at least once, so this fails the build instead of
 * shipping a number a reader can follow to nowhere — the "six parts" over five
 * tiles mistake in a different costume.
 */
function assertParts(cells: { part: number; label: string }[], partCount: number): void {
  for (const cell of cells) {
    if (!Number.isInteger(cell.part) || cell.part < 1 || cell.part > partCount) {
      throw new Error(
        `Month cell "${cell.label}" points at part ${cell.part}, but there are ${partCount} parts.`
      );
    }
  }

  const used = new Set(cells.map((cell) => cell.part));

  for (let part = 1; part <= partCount; part++) {
    if (!used.has(part)) {
      throw new Error(`Part ${part} is never used in the month calendar.`);
    }
  }
}

export function ServiceContentMonth({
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
  monthHeading,
  monthNote,
  monthDays,
  monthCells,
}: Props) {
  assertParts(monthCells, items.length);

  const cells = new Map(monthCells.map((c) => [c.day, c]));

  return (
    <main className="mx-auto max-w-6xl px-6 py-14 sm:px-10 md:py-20">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <Link
          href="/services"
          className="font-mono text-[0.72rem] uppercase tracking-[0.18em] text-[var(--fg-faint)] hover:text-[var(--fg)]"
        >
          ← {allServices}
        </Link>
        <p className="font-mono text-[0.68rem] uppercase tracking-[0.18em] text-[var(--fg-faint)]">
          {label}
        </p>
      </div>

      <div className="mt-6 border border-[var(--hairline)] bg-white p-5">
        <div>
          <div className="grid gap-6 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <h1 className="font-display text-[clamp(1.7rem,2.8vw,2.3rem)] font-semibold leading-[1.1] tracking-[-0.02em] text-balance">
                {h1}
              </h1>
              {tagline && (
                <p className="mt-3 max-w-[34ch] font-display text-base text-[var(--link)]">{tagline}</p>
              )}
            </div>
            <div className="lg:col-span-5">
              <p className="max-w-[48ch] text-[0.92rem] leading-relaxed text-[var(--fg-dim)]">
                {body}
              </p>
              <div className="mt-4 flex flex-wrap items-center gap-4">
                <Link href="/contact" className="cta">
                  {cta}
                </Link>
                <span className="font-mono text-[0.6rem] uppercase tracking-[0.14em] text-[var(--fg-faint)]">
                  {nextHeading}
                </span>
              </div>
            </div>
          </div>
        </div>

      </div>

      <div className="hidden gap-px border border-t-0 border-[var(--hairline)] bg-[var(--hairline)] sm:grid sm:grid-cols-4 lg:grid-cols-7">
        {Array.from({ length: WEEK * 3 }).map((_, i) => {
          const cell = cells.get(i);
          if (cell) {
            return (
              <div key={i} className="flex min-h-[6.25rem] flex-col justify-between bg-white p-3">
                <span className="flex items-baseline justify-between gap-2">
                  <span className="font-mono text-[0.55rem] uppercase tracking-[0.12em] text-[var(--fg-faint)]">
                    {monthDays[i % WEEK]}
                  </span>
                  <span className="font-mono text-[0.55rem] tabular-nums text-[var(--link)]">
                    {String(cell.part).padStart(2, "0")}
                  </span>
                </span>
                <span>
                  <span className="block font-display text-[0.95rem] font-semibold leading-snug tracking-tight">
                    {cell.label}
                  </span>
                  <span className="mt-1 block font-mono text-[0.55rem] uppercase leading-tight tracking-[0.1em] text-[var(--fg-faint)]">
                    {cell.format}
                  </span>
                </span>
              </div>
            );
          }
          return (
            <div key={i} className="flex min-h-[6.25rem] items-start bg-white p-3">
              <span className="font-mono text-[0.55rem] uppercase tracking-[0.12em] text-[var(--fg-faint)] opacity-45">
                {monthDays[i % WEEK]}
              </span>
            </div>
          );
        })}
      </div>

      {/* Under 640px the calendar stops being a calendar, so it becomes an
          agenda: one row per day that carries something, weekday and day
          number on the left, what lands and how it is delivered on the same
          line, and the scope number still on the right. */}
      <ol className="mt-6 border-t border-[var(--hairline)] sm:hidden">
        {monthCells.map((cell) => (
          <li
            key={`${cell.day}-${cell.label}`}
            className="flex items-baseline gap-3 border-b border-[var(--hairline)] py-2.5"
          >
            <span className="w-14 shrink-0 font-mono text-[0.58rem] uppercase tracking-[0.1em] text-[var(--fg-faint)]">
              {monthDays[cell.day % WEEK]}
            </span>
            <span className="flex-1">
              <span className="font-display text-[0.95rem] font-semibold leading-snug tracking-tight">
                {cell.label}
              </span>
              <span className="ml-2 font-mono text-[0.55rem] uppercase tracking-[0.1em] text-[var(--fg-faint)]">
                {cell.format}
              </span>
            </span>
            <span className="shrink-0 font-mono text-[0.58rem] tabular-nums text-[var(--link)]">
              {String(cell.part).padStart(2, "0")}
            </span>
          </li>
        ))}
      </ol>

      <div className="mt-3 flex flex-wrap items-baseline justify-between gap-2">
        <p className="font-mono text-[0.62rem] uppercase tracking-[0.14em] text-[var(--fg-faint)]">
          {monthHeading}
        </p>
        <p className="max-w-[46ch] text-[0.8rem] leading-relaxed text-[var(--fg-faint)]">{monthNote}</p>
      </div>

      <section className="mt-14">
        <div className="flex flex-wrap items-baseline justify-between gap-3 border-b border-[var(--hairline)] pb-3">
          <h2 className="font-display text-2xl font-semibold tracking-tight">{setHeading}</h2>
          <p className="font-mono text-[0.66rem] uppercase tracking-[0.16em] text-[var(--fg-faint)]">
            {setNote}
          </p>
        </div>
        <ol className="mt-2">
          {items.map((item, i) => (
            <li
              key={item.term}
              className="grid gap-2 border-b border-[var(--hairline)] py-4 sm:grid-cols-12 sm:gap-6"
            >
              <span className="font-mono text-[0.6rem] tabular-nums text-[var(--fg-faint)] sm:col-span-1">
                {String(i + 1).padStart(2, "0")}
              </span>
              <p className="font-display text-base font-semibold leading-snug tracking-tight sm:col-span-4">
                {item.term}
              </p>
              <p className="text-[0.9rem] leading-relaxed text-[var(--fg-dim)] sm:col-span-7">
                {item.note}
              </p>
            </li>
          ))}
        </ol>
      </section>

      <section className="mt-12 grid gap-6 md:grid-cols-12">
        <h2 className="font-mono text-[0.7rem] uppercase tracking-[0.18em] text-[var(--fg-faint)] md:col-span-3">
          {forHeading}
        </h2>
        <p className="max-w-[64ch] text-lg leading-relaxed text-[var(--fg-dim)] md:col-span-9">
          {forText}
        </p>
      </section>

      {/* The steps carry their own label and their own mark. Left inside the
          block above they read as part of that paragraph. */}
      <section className="mt-12 grid gap-6 border-t border-[var(--hairline)] pt-6 md:grid-cols-12">
        <h2 className="font-mono text-[0.7rem] uppercase tracking-[0.18em] text-[var(--fg-faint)] md:col-span-3">
          {nextHeading}
        </h2>
        <ol className="md:col-span-9">
          {nextSteps.map((step) => (
            <li
              key={step}
              className="flex items-baseline gap-4 border-b border-[var(--hairline)] py-3 first:border-t first:border-[var(--hairline)]"
            >
              <span aria-hidden="true" className="font-mono text-[0.6rem] text-[var(--fg-faint)]">
                —
              </span>
              <p className="flex-1 text-sm leading-relaxed text-[var(--fg-dim)]">{step}</p>
            </li>
          ))}
        </ol>
      </section>
    </main>
  );
}
