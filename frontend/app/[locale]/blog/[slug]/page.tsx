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

  // The rail is the note's own headings: the sheet is read by section, the way
  // a drawing is read by detail number.
  const sections = v.blocks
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

          <div className="grid gap-10 pt-8 md:grid-cols-[104px_minmax(0,68ch)] md:gap-10 lg:grid-cols-[104px_minmax(0,68ch)_1fr]">
            <nav aria-label={t("sections")} className="hidden md:block">
              <ul className="sticky top-6 grid gap-3">
                {sections.map((s, i) => (
                  <li key={s.id}>
                    <a
                      href={`#${s.id}`}
                      className="block border-l border-[var(--hairline)] pl-2.5 font-mono text-[0.64rem] uppercase leading-tight tracking-[0.1em] text-[var(--fg-faint)] hover:border-[var(--signal)] hover:text-[var(--signal-ink)]"
                    >
                      {String(i + 1).padStart(2, "0")} {s.text}
                    </a>
                  </li>
                ))}
              </ul>
            </nav>

            <article className="min-w-0">
              {v.blocks.map((b, i) => {
                switch (b.type) {
                  case "chart":
                    return <ScoreChart key={i} {...v.chart} />;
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

              <div className="mt-10 grid gap-2.5 rounded-[3px] border border-[var(--hairline)] bg-[var(--panel)] px-4 py-4 sm:grid-cols-[120px_1fr] sm:gap-5">
                <span className={CAP}>{t("method")}</span>
                <p className="m-0 text-sm leading-relaxed text-[var(--fg-dim)]">{v.method}</p>
              </div>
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
