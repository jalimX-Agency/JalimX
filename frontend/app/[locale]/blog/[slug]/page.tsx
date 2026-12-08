import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";

import { ClosingBlock } from "@/components/site/footer";
import { Header } from "@/components/site/header";
import { JsonLd } from "@/components/site/json-ld";
import { ScoreChart } from "@/components/site/score-chart";
import { Link } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";
import { api } from "@/lib/api/client";
import { degrade } from "@/lib/api/degrade";
import { getPost, POSTS } from "@/lib/blog";
import { absoluteUrl, ogImage, pageAlternates, SITE_NAME, SITE_URL } from "@/lib/seo";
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

  return {
    title: v.title,
    description: v.description,
    alternates: pageAlternates(locale, path),
    openGraph: {
      type: "article",
      title: `${v.title} · ${SITE_NAME}`,
      description: v.description,
      url: absoluteUrl(locale, path),
      publishedTime: post.published,
      images: [ogImage(locale)],
    },
  };
}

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
        image: ogImage(locale).url,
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
        <main className="mx-auto max-w-6xl px-6 py-16 sm:px-10 md:py-24">
          <Link
            href="/blog"
            className="font-mono text-[0.72rem] uppercase tracking-[0.18em] text-[var(--fg-faint)] hover:text-[var(--fg-dim)]"
          >
            ← {t("title")}
          </Link>
          <article className="mt-8">
            <header>
              <h1 className="max-w-[24ch] font-display text-[clamp(2rem,4.6vw,3.2rem)] font-semibold leading-[1.06] tracking-[-0.02em]">
                {v.title}
              </h1>
              <p className="mt-6 font-mono text-[0.7rem] uppercase tracking-[0.14em] text-[var(--fg-faint)]">
                <time dateTime={post.published}>{date}</time> · {t("minutes", { count: post.minutes })}
              </p>
            </header>

            <div className="mt-12 max-w-[64ch]">
              {v.blocks.map((b, i) => {
                switch (b.type) {
                  case "chart":
                    return <ScoreChart key={i} {...v.chart} />;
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
                      <h2 key={i} className="mt-14 border-t border-[var(--hairline)] pt-8 font-display text-xl font-semibold tracking-tight">
                        {b.text}
                      </h2>
                    );
                  case "ul":
                    return (
                      <ul key={i} className="mt-5 list-disc space-y-2 pl-5 leading-relaxed text-[var(--fg-dim)] marker:text-[var(--fg-faint)]">
                        {b.items.map((item) => (
                          <li key={item} className="break-words">{item}</li>
                        ))}
                      </ul>
                    );
                  case "scores":
                    return (
                      <section key={i} className="mt-8" aria-label={b.caption}>
                        <h3 className="font-mono text-[0.7rem] uppercase tracking-[0.14em] text-[var(--fg-faint)]">
                          {b.caption}
                        </h3>
                        <ul className="mt-3 rounded-[6px] border border-[var(--hairline)] bg-[var(--panel)]">
                          {b.rows.map((r) => (
                            <li key={r.name} className="flex items-start gap-4 border-t border-[var(--hairline)] px-4 py-4 first:border-t-0">
                              <div className="min-w-0 flex-1">
                                <b className="block font-medium">{r.name}</b>
                                <span className="mt-1 block text-sm leading-relaxed text-[var(--fg-dim)]">{r.detail}</span>
                              </div>
                              <span className="font-display text-2xl font-semibold tabular-nums">{r.score}</span>
                            </li>
                          ))}
                        </ul>
                      </section>
                    );
                }
              })}
            </div>
          </article>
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
