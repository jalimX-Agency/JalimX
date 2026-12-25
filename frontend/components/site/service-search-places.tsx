import { Link } from "@/i18n/navigation";

/**
 * The SEO page, built as the four places an answer comes from.
 *
 * Search engine optimisation sold as a list of techniques is a page nobody
 * can check. What a business can check is where a guest's question gets
 * answered today: the search results, the map, the page written in their own
 * language, and now the assistant that answers in a sentence. The page opens
 * on those four places, and every piece of work underneath is tagged with the
 * places it serves — so the reader can see that nothing is being sold that
 * does not land anywhere, and nothing is claimed for a place we do not work
 * on.
 *
 * The tags are asserted at build time: a tag that names a place that does not
 * exist, or a place that no work serves, fails the build rather than shipping
 * a map with a hole in it. Same guard as the content page's part numbers.
 */

type Item = { term: string; note: string };
type Place = { name: string; note: string };

type Props = {
  label: string;
  h1: string;
  tagline: string;
  body: string;
  items: Item[];
  places: Place[];
  /** For each item, the places it serves, 1-based. */
  itemPlaces: number[][];
  setHeading: string;
  setNote: string;
  measuredHeading: string;
  measured: string[];
  forHeading: string;
  forText: string;
  cta: string;
  nextHeading: string;
  nextSteps: string[];
  allServices: string;
};

/**
 * Every tag names a real place, every place is served by something, and every
 * piece of work lands somewhere. Throws at build time.
 */
function assertPlaces(items: Item[], itemPlaces: number[][], placeCount: number): void {
  if (itemPlaces.length !== items.length) {
    throw new Error(`${items.length} pieces of work but ${itemPlaces.length} tag lists.`);
  }

  const used = new Set<number>();

  items.forEach((item, i) => {
    const tags = itemPlaces[i] ?? [];

    if (tags.length === 0) {
      throw new Error(`"${item.term}" serves no place; every piece of work has to land somewhere.`);
    }

    for (const tag of tags) {
      if (!Number.isInteger(tag) || tag < 1 || tag > placeCount) {
        throw new Error(`"${item.term}" is tagged ${tag}, but there are ${placeCount} places.`);
      }
      used.add(tag);
    }
  });

  for (let place = 1; place <= placeCount; place++) {
    if (!used.has(place)) {
      throw new Error(`Place ${place} is never served by any of the work.`);
    }
  }
}

function PlaceGlyph({ index }: { index: number }) {
  if (index === 0) {
    return (
      <svg viewBox="0 0 40 24" aria-hidden="true" className="h-6 w-10 text-[var(--fg)]">
        <rect x="0.5" y="0.5" width="39" height="23" rx="2" fill="none" stroke="currentColor" strokeWidth="1" />
        <circle cx="7" cy="12" r="3" fill="none" stroke="currentColor" strokeWidth="1.2" />
        <path d="M11.5 13.5 L15 17" stroke="currentColor" strokeWidth="1.2" />
        <path d="M19 9 H34 M19 13 H31 M19 17 H26" stroke="currentColor" strokeWidth="1" opacity="0.55" />
      </svg>
    );
  }
  if (index === 1) {
    return (
      <svg viewBox="0 0 40 24" aria-hidden="true" className="h-6 w-10 text-[var(--fg)]">
        <path d="M0 18 H40" stroke="currentColor" strokeWidth="1" opacity="0.45" />
        <path d="M0 9 H14 M26 9 H40" stroke="currentColor" strokeWidth="1" opacity="0.25" />
        <path d="M20 3 c4 0 7 3 7 7 c0 5 -7 11 -7 11 c0 0 -7 -6 -7 -11 c0 -4 3 -7 7 -7 z" fill="none" stroke="currentColor" strokeWidth="1.2" />
        <circle cx="20" cy="10" r="2" fill="currentColor" />
      </svg>
    );
  }
  if (index === 2) {
    return (
      <svg viewBox="0 0 40 24" aria-hidden="true" className="h-6 w-10 text-[var(--fg)]">
        <rect x="0.5" y="3.5" width="22" height="13" rx="1.5" fill="none" stroke="currentColor" strokeWidth="1" />
        <path d="M0.5 6.5 H22.5" stroke="currentColor" strokeWidth="1" opacity="0.5" />
        <rect x="17" y="8" width="22" height="13" rx="1.5" fill="white" stroke="currentColor" strokeWidth="1" />
        <text x="21" y="17" fontSize="7" fill="currentColor" fontFamily="monospace">FR</text>
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 40 24" aria-hidden="true" className="h-6 w-10 text-[var(--fg)]">
      <path d="M2 2 H34 a2 2 0 0 1 2 2 V15 a2 2 0 0 1 -2 2 H12 l-6 5 v-5 H2 a2 2 0 0 1 -2 -2 V4 a2 2 0 0 1 2 -2 z" fill="none" stroke="currentColor" strokeWidth="1.2" />
      <path d="M8 8 H28 M8 12 H20" stroke="currentColor" strokeWidth="1" opacity="0.55" />
    </svg>
  );
}

export function ServiceSearchPlaces({
  label,
  h1,
  tagline,
  body,
  items,
  places,
  itemPlaces,
  setHeading,
  setNote,
  measuredHeading,
  measured,
  forHeading,
  forText,
  cta,
  nextHeading,
  nextSteps,
  allServices,
}: Props) {
  assertPlaces(items, itemPlaces, places.length);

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

      <div className="mt-8 grid gap-8 md:grid-cols-12">
        <div className="md:col-span-7">
          <h1 className="max-w-[24ch] font-display text-[clamp(1.9rem,3.6vw,2.9rem)] font-semibold leading-[1.06] tracking-[-0.02em] text-balance">
            {h1}
          </h1>
          {tagline && (
            <p className="mt-4 max-w-[34ch] font-display text-lg text-[var(--link)]">{tagline}</p>
          )}
        </div>
        <div className="md:col-span-5">
          <p className="max-w-[46ch] text-[0.95rem] leading-relaxed text-[var(--fg-dim)]">{body}</p>
          <div className="mt-5 flex flex-wrap items-center gap-4">
            <Link href="/contact" className="cta">
              {cta}
            </Link>
            <span className="font-mono text-[0.6rem] uppercase tracking-[0.14em] text-[var(--fg-faint)]">
              {nextHeading}
            </span>
          </div>
        </div>
      </div>

      {/* The four places, as a band across the page. */}
      <section className="mt-12 border-y border-[var(--hairline)]">
        <div className="grid divide-y divide-[var(--hairline)] sm:grid-cols-2 sm:divide-x lg:grid-cols-4">
          {places.map((place, i) => (
            <div key={place.name} className="flex flex-col gap-3 p-5">
              <div className="flex items-start justify-between">
                <PlaceGlyph index={i} />
                <span className="font-mono text-[0.58rem] tabular-nums text-[var(--fg-faint)]">
                  {String(i + 1).padStart(2, "0")}
                </span>
              </div>
              <p className="font-display text-[1.05rem] font-semibold leading-snug tracking-tight">
                {place.name}
              </p>
              <p className="text-[0.85rem] leading-relaxed text-[var(--fg-dim)]">{place.note}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mt-14">
        <div className="flex flex-wrap items-baseline justify-between gap-3 border-b border-[var(--hairline)] pb-3">
          <h2 className="font-display text-2xl font-semibold tracking-tight">{setHeading}</h2>
          <p className="font-mono text-[0.66rem] uppercase tracking-[0.16em] text-[var(--fg-faint)]">
            {setNote}
          </p>
        </div>

        <ul className="grid gap-x-12 sm:grid-cols-2">
          {items.map((item, i) => (
            <li key={item.term} className="border-b border-[var(--hairline)] py-5">
              <div className="flex items-baseline gap-3">
                <span className="font-mono text-[0.6rem] tabular-nums text-[var(--fg-faint)]">
                  {String(i + 1).padStart(2, "0")}
                </span>
                <p className="flex-1 font-display text-base font-semibold leading-snug tracking-tight">
                  {item.term}
                </p>
                <span className="flex shrink-0 gap-1">
                  {(itemPlaces[i] ?? []).length === places.length ? (
                    <span
                      title={places.map((place) => place.name).join(" · ")}
                      className="border border-[var(--hairline)] px-1 font-mono text-[0.55rem] tabular-nums leading-4 text-[var(--fg-faint)]"
                    >
                      01–{String(places.length).padStart(2, "0")}
                    </span>
                  ) : (
                    (itemPlaces[i] ?? []).map((place) => (
                      <span
                        key={place}
                        title={places[place - 1]?.name}
                        className="border border-[var(--hairline)] px-1 font-mono text-[0.55rem] tabular-nums leading-4 text-[var(--fg-faint)]"
                      >
                        {String(place).padStart(2, "0")}
                      </span>
                    ))
                  )}
                </span>
              </div>
              <p className="mt-2 pl-6 text-[0.9rem] leading-relaxed text-[var(--fg-dim)]">{item.note}</p>
            </li>
          ))}
        </ul>
      </section>

      <section className="mt-14 grid gap-6 border-t border-[var(--hairline)] pt-6 md:grid-cols-12">
        <h2 className="font-mono text-[0.7rem] uppercase tracking-[0.18em] text-[var(--fg-faint)] md:col-span-3">
          {measuredHeading}
        </h2>
        <div className="md:col-span-9">
          <ol className="grid gap-2 sm:grid-cols-3">
            {measured.map((line, i) => (
              <li key={line} className="border-t border-[var(--hairline)] pt-3">
                <span className="font-mono text-[0.6rem] tabular-nums text-[var(--fg-faint)]">
                  {String(i + 1).padStart(2, "0")}
                </span>
                <p className="mt-1 text-sm leading-relaxed text-[var(--fg-dim)]">{line}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* The steps get their own label and their own mark. Numbering them
          again inside the block above put two 01s under one heading. */}
      <section className="mt-12 grid gap-6 border-t border-[var(--hairline)] pt-6 md:grid-cols-12">
        <h2 className="font-mono text-[0.7rem] uppercase tracking-[0.18em] text-[var(--fg-faint)] md:col-span-3">
          {nextHeading}
        </h2>
        <ol className="md:col-span-9">
          {nextSteps.map((step) => (
            <li key={step} className="flex items-baseline gap-4 border-b border-[var(--hairline)] py-3 first:border-t first:border-[var(--hairline)]">
              <span aria-hidden="true" className="font-mono text-[0.6rem] text-[var(--fg-faint)]">—</span>
              <p className="flex-1 text-sm leading-relaxed text-[var(--fg-dim)]">{step}</p>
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
    </main>
  );
}
