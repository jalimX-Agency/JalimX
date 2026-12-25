import { BlogPlate } from "@/components/site/blog-plate";
import { ScoreChart } from "@/components/site/score-chart";
import { Link } from "@/i18n/navigation";
import type { Post } from "@/lib/blog";

/**
 * The journal, as a log.
 *
 * The index used to be a hero, one featured card and a sentence where an
 * archive should be: "one note so far". That reads as a placeholder, and it
 * does not survive a second note — there was no list to grow into.
 *
 * A log does. Every note is a row with the same fields a note actually has: the
 * sheet it is, the day it was measured, what was measured, and what came out.
 * The newest row is open, with its plate and its chart, because the newest
 * result is the reason to come; the rest are closed rows that scan in one line
 * each. One note or twenty, the page reads the same way.
 *
 * The numbers beside a row are derived from that note's own chart, never typed.
 */

type Labels = {
  sheet: string;
  date: string;
  note: string;
  result: string;
  read: string;
  readShort: string;
  minutes: string;
  method: string;
  avgOurs: string;
  avgTheirs: string;
  plate: (n: string) => string;
  sheets: (n: string, total: string) => string;
};

type Props = {
  posts: readonly Post[];
  lang: "en" | "fr";
  locale: string;
  labels: Labels;
};

/**
 * The two numbers a note offers the index: its own figures when it states them,
 * otherwise the averages of its chart. A note measured in seconds cannot be
 * averaged into a result, so it states its own pair.
 */
function resultOf(post: Post, lang: "en" | "fr") {
  const stated = post[lang].figures;
  if (stated && stated.length > 0) {
    return { stated };
  }
  const bars = post[lang].chart?.bars ?? [];
  const average = (ours: boolean) => {
    const group = bars.filter((b) => b.ours === ours);
    if (group.length === 0) return null;
    return Math.round(group.reduce((sum, b) => sum + b.score, 0) / group.length);
  };
  return { stated: null, ours: average(true), theirs: average(false) };
}

export function BlogLog({ posts, lang, labels }: Props) {
  const ordered = [...posts].sort((a, b) => b.published.localeCompare(a.published));
  const total = String(ordered.length).padStart(2, "0");
  const fmt = new Intl.DateTimeFormat(lang === "fr" ? "fr-FR" : "en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });

  if (ordered.length === 0) return null;

  return (
    <section className="mt-14">
      {/* The ledger's own head. Hidden on a phone, where the rows carry their
          labels inline and a header row would only take up the fold. */}
      <div className="hidden border-b border-[var(--fg-faint)] pb-2 font-mono text-[0.62rem] uppercase tracking-[0.14em] text-[var(--fg-faint)] sm:grid sm:grid-cols-[5rem_8rem_1fr_10rem_4rem] sm:gap-6">
        <span>{labels.sheet}</span>
        <span>{labels.date}</span>
        <span>{labels.note}</span>
        <span>{labels.result}</span>
        <span className="text-right">{labels.readShort}</span>
      </div>

      <ol>
        {ordered.map((post, index) => {
          const v = post[lang];
          const sheet = String(index + 1).padStart(2, "0");
          const isLatest = index === 0;
          const result = resultOf(post, lang);
          const date = fmt.format(new Date(post.published));

          if (isLatest) {
            return (
              <li key={post.slug} className="border-b border-[var(--hairline)] py-10">
                <Link href={`/blog/${post.slug}`} className="group block">
                  <div className="flex flex-wrap items-baseline gap-x-6 gap-y-1 font-mono text-[0.62rem] uppercase tracking-[0.14em] text-[var(--fg-faint)]">
                    <span className="text-signal">
                      {labels.sheets(sheet, total)}
                    </span>
                    <span>{date}</span>
                    <span className="ml-auto normal-case tracking-[0.04em]">
                      {labels.minutes}
                    </span>
                  </div>

                  <div className="mt-6 grid gap-8 md:grid-cols-[1fr_minmax(0,20rem)] md:items-start md:gap-12">
                    <div>
                      <h2 className="max-w-[26ch] font-display text-[clamp(1.7rem,2.8vw,2.3rem)] font-semibold leading-[1.08] tracking-[-0.01em] group-hover:text-[var(--link)]">
                        {v.title}
                      </h2>
                      <p className="mt-4 max-w-[56ch] leading-relaxed text-[var(--fg-dim)]">
                        {v.description}
                      </p>

                      <span className="mt-6 inline-flex items-center gap-2.5 border-b border-[var(--signal)] pb-1.5 font-mono text-[0.72rem] uppercase tracking-[0.14em] text-[var(--signal-ink)]">
                        {labels.read} <span aria-hidden="true">→</span>
                      </span>
                    </div>

                    {/* The plate: what the note opens on, at the size of a
                        thumbnail rather than a poster. */}
                    {/* No plate number on the index: the sheets are this
                        page's one numbered series, and the plate belongs to
                        the note it opens. */}
                    <BlogPlate
                      plate={v.feature ?? v.cover}
                      sizes="(min-width: 768px) 320px, 100vw"
                    />
                  </div>
                </Link>

                {/* The measurement itself, drawn, at the width of the row it
                    belongs to. It is the note's evidence and the reason the
                    row is open. */}
                <div className="mt-8 grid gap-6 md:grid-cols-[1fr_minmax(0,20rem)] md:gap-12">
                  <ScoreChart {...v.chart} locale={lang} flush />
                  <dl className="self-start rounded-[3px] border border-[var(--hairline)] bg-[var(--panel)]">
                    {result.stated?.map((figure) => (
                      <div
                        key={figure.label}
                        className="flex items-baseline justify-between gap-4 border-t border-[var(--hairline)] px-4 py-3 first:border-t-0"
                      >
                        <dt className="font-mono text-[0.62rem] uppercase tracking-[0.14em] text-[var(--fg-faint)]">
                          {figure.label}
                        </dt>
                        <dd className="font-display text-xl font-semibold tabular-nums">
                          {figure.value}
                        </dd>
                      </div>
                    ))}
                    {!result.stated && result.ours !== null && (
                      <div className="flex items-baseline justify-between gap-4 px-4 py-3">
                        <dt className="font-mono text-[0.62rem] uppercase tracking-[0.14em] text-[var(--fg-faint)]">
                          {labels.avgOurs}
                        </dt>
                        <dd className="font-display text-xl font-semibold tabular-nums">
                          {result.ours}
                        </dd>
                      </div>
                    )}
                    {!result.stated && result.theirs !== null && (
                      <div className="flex items-baseline justify-between gap-4 border-t border-[var(--hairline)] px-4 py-3">
                        <dt className="font-mono text-[0.62rem] uppercase tracking-[0.14em] text-[var(--fg-faint)]">
                          {labels.avgTheirs}
                        </dt>
                        <dd className="font-display text-xl font-semibold tabular-nums">
                          {result.theirs}
                        </dd>
                      </div>
                    )}
                    <div className="flex items-baseline justify-between gap-4 border-t border-[var(--hairline)] px-4 py-3">
                      <dt className="font-mono text-[0.62rem] uppercase tracking-[0.14em] text-[var(--fg-faint)]">
                        {labels.method}
                      </dt>
                      <dd className="max-w-[22ch] text-right text-xs leading-snug text-[var(--fg-dim)]">
                        {v.method}
                      </dd>
                    </div>
                  </dl>
                </div>
              </li>
            );
          }

          return (
            <li key={post.slug} className="border-b border-[var(--hairline)]">
              <Link
                href={`/blog/${post.slug}`}
                className="group grid gap-x-6 gap-y-2 py-5 sm:grid-cols-[5rem_8rem_1fr_10rem_4rem] sm:items-baseline"
              >
                <span className="font-mono text-[0.66rem] tracking-[0.12em] text-signal">
                  {sheet} / {total}
                </span>
                <span className="font-mono text-[0.66rem] uppercase tracking-[0.12em] text-[var(--fg-faint)]">
                  {date}
                </span>
                <span className="min-w-0">
                  <span className="block font-display text-lg font-semibold tracking-tight group-hover:text-[var(--link)]">
                    {v.title}
                  </span>
                  <span className="mt-1 block text-sm leading-relaxed text-[var(--fg-dim)]">
                    {v.description}
                  </span>
                </span>
                <span className="font-mono text-[0.66rem] tabular-nums text-[var(--fg-dim)]">
                  {result.stated
                    ? result.stated.map((figure) => figure.value).join(" · ")
                    : result.ours !== null && result.theirs !== null
                      ? `${result.ours} · ${result.theirs}`
                      : "—"}
                </span>
                <span className="font-mono text-[0.66rem] uppercase tracking-[0.12em] text-[var(--fg-faint)] sm:text-right">
                  {labels.read} →
                </span>
              </Link>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
