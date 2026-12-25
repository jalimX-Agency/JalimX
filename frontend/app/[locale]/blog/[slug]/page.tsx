import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";

import { BlogPlate } from "@/components/site/blog-plate";
import { ClosingBlock } from "@/components/site/footer";
import { Header } from "@/components/site/header";
import { JsonLd } from "@/components/site/json-ld";
import { ScoreChart } from "@/components/site/score-chart";
import { Link } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";
import { api } from "@/lib/api/client";
import { degrade } from "@/lib/api/degrade";
import { getPost, POSTS } from "@/lib/blog";
import { absoluteUrl, fitDescription, fitTitle, ogImage, pageAlternates, SITE_NAME, SITE_URL } from "@/lib/seo";
import { numbers, text } from "@/lib/settings";

type Params = { params: Promise<{ locale: string; slug: string }> };

export function generateStaticParams() {
  return routing.locales.flatMap((locale) => POSTS.map((p) => ({ locale, slug: p.slug })));
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { locale, slug } = await params;
  const post = getPost(slug);
  if (!post) return {};
  const v = post[locale === "fr" ? "fr" : "en"];
  const path = `/blog/${slug}`;

  const title = fitTitle(v.title);
  const description = fitDescription(v.description);

  return {
    title,
    description,
    alternates: pageAlternates(locale, path),
    openGraph: {
      type: "article",
      title: `${title} · ${SITE_NAME}`,
      description,
      url: absoluteUrl(locale, path),
      publishedTime: post.published,
      images: [ogImage(locale)],
    },
  };
}

const CAP = "font-mono text-[0.66rem] uppercase tracking-[0.14em] text-[var(--fg-faint)]";

export default async function PostPage({ params }: Params) {
  const { locale, slug } = await params;
  setRequestLocale(locale);

  const post = getPost(slug);
  if (!post) notFound();

  const lang = locale === "fr" ? "fr" : "en";
  const v = post[lang];
  const t = await getTranslations("blog");
  const settings = await api.settings
    .all()
    .catch((error) => degrade(error, {} as Record<string, unknown>));
  const date = new Intl.DateTimeFormat(locale === "fr" ? "fr-FR" : "en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(post.published));

  /*
   * The note is split in two: the argument, and the apparatus that lets a
   * reader check it.
   *
   * The apparatus - how it was tested, where it could be wrong, where the
   * figures come from - used to run down the same column as the prose, with the
   * limits arriving at the bottom, after the persuasion. Here it is lifted into
   * a rail beside the reading column, so the caveat is on screen at the moment
   * the claim is, and the sources are a glance away rather than a scroll away.
   * The content is the note's own; only the place it is read from changes.
   */
  const apparatus: Record<string, { heading: string; items: string[] }> = {};
  const flow: typeof v.blocks = [];
  v.blocks.forEach((block, i) => {
    if (block.type === "h2" && block.role) {
      const next = v.blocks[i + 1];
      apparatus[block.role] = {
        heading: block.text,
        // A list where the note lists its method, a paragraph where it tells it.
        items:
          next && next.type === "ul"
            ? next.items
            : next && (next.type === "p" || next.type === "lead")
              ? [next.text]
              : [],
      };
      return;
    }
    // The list under an apparatus heading has already been taken with it.
    const prev = v.blocks[i - 1];
    if (prev && prev.type === "h2" && prev.role) return;
    flow.push(block);
  });

  // The rail is the note's own remaining headings: the sheet is read by
  // section, the way a drawing is read by detail number.
  const sections = flow
    .map((b, i) => (b.type === "h2" ? { id: `section-${i}`, text: b.text } : null))
    .filter((s): s is { id: string; text: string } => Boolean(s));

  const sheet = `${String(POSTS.findIndex((p) => p.slug === slug) + 1).padStart(2, "0")} / ${String(
    POSTS.length
  ).padStart(2, "0")}`;

  const article = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "BlogPosting",
        "@id": `${absoluteUrl(locale, `/blog/${slug}`)}#article`,
        headline: v.title,
        description: v.description,
        inLanguage: lang,
        datePublished: post.published,
        dateModified: post.published,
        mainEntityOfPage: absoluteUrl(locale, `/blog/${slug}`),
        image: `${SITE_URL}${v.cover.src}`,
        author: { "@type": "Organization", "@id": `${SITE_URL}/#organization`, name: SITE_NAME },
        publisher: { "@id": `${SITE_URL}/#organization` },
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: SITE_NAME, item: absoluteUrl(locale, "/") },
          { "@type": "ListItem", position: 2, name: t("title"), item: absoluteUrl(locale, "/blog") },
          { "@type": "ListItem", position: 3, name: v.title, item: absoluteUrl(locale, `/blog/${slug}`) },
        ],
      },
    ],
  };

  return (
    <>
      <div className="surface-light">
        <Header />
        <JsonLd data={article} />
        <main className="mx-auto max-w-6xl px-6 pb-16 pt-6 sm:px-10 md:pb-24">
          <div className="flex flex-col gap-1 border-b border-[var(--hairline)] py-4 sm:flex-row sm:items-center sm:justify-between">
            <Link href="/blog" className={`${CAP} hover:text-[var(--fg-dim)]`}>
              ← {t("back")}
            </Link>
            <span className={CAP}>
              {t("sheet", { n: sheet.split(" / ")[0], total: sheet.split(" / ")[1] })} · {date} ·{" "}
              {t("minutes", { count: post.minutes })}
            </span>
          </div>

          <div className="mt-6">
            <BlogPlate
              plate={v.cover}
              number={t("plate", { n: "01" })}
              priority
              imageClassName="aspect-[16/10] md:aspect-[21/9]"
            />
          </div>

          <div className="grid gap-6 border-b border-[var(--hairline)] py-8 md:grid-cols-[1fr_280px] md:items-end md:gap-12">
            <h1 className="max-w-[22ch] font-display text-[clamp(2rem,3.9vw,3.1rem)] font-semibold leading-[1.04] tracking-[-0.02em]">
              {v.title}
            </h1>
            <dl className="grid gap-2.5">
              {[
                { k: t("published"), val: date },
                { k: t("reading"), val: t("minutes", { count: post.minutes }) },
                { k: t("method"), val: v.method },
              ].map((row) => (
                <div key={row.k} className="flex items-baseline justify-between gap-4 border-t border-[var(--hairline)] pt-2">
                  <dt className={CAP}>{row.k}</dt>
                  <dd className="text-sm text-[var(--fg)]">{row.val}</dd>
                </div>
              ))}
            </dl>
          </div>

          <div className="grid gap-10 pt-8 md:grid-cols-[104px_minmax(0,68ch)] md:gap-10">
            <nav aria-label={t("sections")} className="hidden md:block">
              <ul className="sticky top-6 grid gap-3">
                {sections.map((s, i) => (
                  <li key={s.id}>
                    <a
                      href={`#${s.id}`}
                      className="block border-l border-[var(--hairline)] pl-2.5 font-mono text-[0.64rem] uppercase leading-tight tracking-[0.1em] text-[var(--fg-faint)] hover:border-[var(--signal)] hover:text-[var(--signal-ink)]"
                    >
                      {/* No numbers: the sheet is this page's one numbered
                          series, and a second 01 beside it reads as a mistake. */}
                      {s.text}
                    </a>
                  </li>
                ))}
              </ul>
            </nav>

            <article className="min-w-0">
              {flow.map((b, i) => {
                switch (b.type) {
                  case "chart":
                    /*
                     * The evidence band. The figure and the two things that
                     * let a reader check it - how it was measured, and where it
                     * could be wrong - arrive together, in the middle of the
                     * note where the numbers do. On a phone they stack in that
                     * order, so the caveat still comes before the analysis.
                     */
                    return (
                      <div
                        key={i}
                        className="mt-9 grid gap-6 border-y border-[var(--hairline)] py-6 lg:grid-cols-[minmax(0,1fr)_19rem] lg:gap-10"
                      >
                        <ScoreChart {...v.chart} locale={locale} flush />
                        <div className="flex flex-col gap-6">
                          {(["method", "limits"] as const).map((role) => {
                            const part = apparatus[role];
                            if (!part) return null;
                            return (
                              <section key={role}>
                                <h3 className={CAP}>{part.heading}</h3>
                                <ul className="mt-3 flex flex-col gap-2.5">
                                  {part.items.map((item) => (
                                    <li
                                      key={item}
                                      className={`text-[0.82rem] leading-relaxed ${
                                        role === "limits"
                                          ? "text-[var(--fg)]"
                                          : "text-[var(--fg-dim)]"
                                      }`}
                                    >
                                      {item}
                                    </li>
                                  ))}
                                </ul>
                              </section>
                            );
                          })}
                        </div>
                      </div>
                    );
                  case "plate":
                    return v.inline ? (
                      <div key={i} className="mt-9">
                        <BlogPlate
                          plate={v.inline}
                          number={t("plate", { n: "02" })}
                          imageClassName="aspect-[3/2]"
                          sizes="(min-width: 1024px) 720px, 100vw"
                        />
                      </div>
                    ) : null;
                  case "lead":
                    return (
                      <p key={i} className="mt-5 text-lg leading-relaxed text-[var(--fg)]">
                        {b.text}
                      </p>
                    );
                  case "p":
                    return (
                      <p key={i} className="mt-5 leading-relaxed text-[var(--fg-dim)]">
                        {b.text}
                      </p>
                    );
                  case "h2":
                    return (
                      <h2
                        key={i}
                        id={`section-${i}`}
                        className="mt-12 scroll-mt-6 border-t border-[var(--hairline)] pt-5 font-display text-xl font-semibold tracking-tight"
                      >
                        {b.text}
                      </h2>
                    );
                  case "ul":
                    return (
                      <ul key={i} className="mt-5 list-disc space-y-2 pl-5 leading-relaxed text-[var(--fg-dim)] marker:text-[var(--fg-faint)]">
                        {b.items.map((item) => (
                          <li key={item} className="break-words">
                            {item}
                          </li>
                        ))}
                      </ul>
                    );
                  case "scores":
                    return (
                      <section key={i} className="mt-8" aria-label={b.caption}>
                        <h3 className={CAP}>{b.caption}</h3>
                        <div className="mt-2.5 overflow-x-auto">
                        <table className="w-full border-collapse">
                          <tbody>
                            {b.rows.map((r) => (
                              <tr key={r.name} className="border-t border-[var(--hairline)] align-top">
                                <td className="py-3 pr-4">
                                  <b className="block font-medium text-[var(--fg)]">{r.name}</b>
                                  <span className="mt-1 block text-sm leading-relaxed text-[var(--fg-dim)]">
                                    {r.detail}
                                  </span>
                                </td>
                                <td className="py-3 text-right font-display text-xl font-semibold tabular-nums">
                                  {r.score}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                        </div>
                      </section>
                    );
                }
              })}

              {apparatus.sources && (
                <section className="mt-10 border-t border-[var(--hairline)] pt-4">
                  <h3 className={CAP}>{apparatus.sources.heading}</h3>
                  <ul className="mt-2 flex flex-col gap-1.5">
                    {apparatus.sources.items.map((item) => (
                      <li key={item} className="text-xs leading-relaxed text-[var(--fg-faint)]">
                        {item}
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              {/* ---- the end ----
                  A note about a test ends on the instrument, not on a pitch.
                  The reader is handed the settings to repeat it, and the way
                  back is to the log the note belongs to, because the next thing
                  to read is the next test. */}
              <section className="mt-14 border-t border-[var(--fg-faint)] pt-8">
                <h2 className="font-display text-2xl font-semibold tracking-tight">
                  {t("repeatHeading")}
                </h2>
                <p className="mt-3 max-w-[58ch] leading-relaxed text-[var(--fg-dim)]">
                  {t("repeatBody")}
                </p>
                <div className="mt-6 flex flex-wrap items-center gap-x-8 gap-y-3">
                  <Link
                    href="/blog"
                    className="group inline-flex items-center gap-2 border-b border-[var(--signal)] pb-1 font-mono text-[0.72rem] uppercase tracking-[0.14em] text-[var(--signal-ink)]"
                  >
                    {t("back")}
                    <span aria-hidden="true">→</span>
                  </Link>
                  <span className="font-mono text-[0.66rem] uppercase tracking-[0.14em] text-[var(--fg-faint)]">
                    {t("sheet", { n: sheet.split(" / ")[0], total: sheet.split(" / ")[1] })}
                  </span>
                </div>
              </section>
            </article>

          </div>
        </main>
      </div>
      <ClosingBlock
        email={text(settings, "contact_email")}
        phone={text(settings, "contact_phone")}
        whatsapp={numbers(settings, "contact_whatsapp")}
        location={text(settings, "contact_location")}
      />
    </>
  );
}
