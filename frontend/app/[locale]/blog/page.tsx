import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";

import { BlogLog } from "@/components/site/blog-log";
import { ClosingBlock } from "@/components/site/footer";
import { Header } from "@/components/site/header";
import { JsonLd } from "@/components/site/json-ld";
import { routing } from "@/i18n/routing";
import { api } from "@/lib/api/client";
import { degrade } from "@/lib/api/degrade";
import { POSTS } from "@/lib/blog";
import { absoluteUrl, pageAlternates, pageOpenGraph, SITE_NAME } from "@/lib/seo";
import { numbers, text } from "@/lib/settings";

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "seo" });

  return {
    title: t("blogTitle"),
    description: t("blogDescription"),
    alternates: pageAlternates(locale, "/blog"),
    openGraph: pageOpenGraph(locale, "/blog", `${t("blogTitle")} · JalimX`, t("blogDescription")),
  };
}

const CAP = "font-mono text-[0.68rem] uppercase tracking-[0.14em] text-[var(--fg-faint)]";

export default async function BlogIndex({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);

  const t = await getTranslations("blog");
  const settings = await api.settings
    .all()
    .catch((error) => degrade(error, {} as Record<string, unknown>));
  const lang = locale === "fr" ? "fr" : "en";
  const fmt = new Intl.DateTimeFormat(locale === "fr" ? "fr-FR" : "en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });

  const crumbs = {
    "@context": "https://schema.org",
    "@type": "Blog",
    name: `${SITE_NAME} ${t("title")}`,
    url: absoluteUrl(locale, "/blog"),
    inLanguage: lang,
    blogPost: POSTS.map((p) => ({
      "@type": "BlogPosting",
      headline: p[lang].title,
      url: absoluteUrl(locale, `/blog/${p.slug}`),
      datePublished: p.published,
    })),
  };

  // Newest note opens the page; the rest follow as rows. With one note there
  // is nothing to list, and the page says so rather than repeating itself.
  const ordered = [...POSTS].sort((a, b) => b.published.localeCompare(a.published));
  const latest = ordered[0];
  const rest = ordered.slice(1);
  const v = latest?.[lang];

  return (
    <>
      <div className="surface-light">
        <Header />
        <JsonLd data={crumbs} />
        <main className="mx-auto max-w-6xl px-6 py-16 sm:px-10 md:py-24">
          <div className="grid gap-10 md:grid-cols-[1fr_260px] md:items-end">
            <div>
              <p className={CAP}>{t("label")}</p>
              <h1 className="mt-5 max-w-[19ch] font-display text-[clamp(2.4rem,4.6vw,3.6rem)] font-semibold leading-[1.03] tracking-[-0.02em]">
                {t("heading")}
              </h1>
              <p className="mt-5 max-w-[56ch] text-lg leading-relaxed text-[var(--fg-dim)]">{t("intro")}</p>
            </div>
            <dl className="grid gap-4 border-t border-[var(--hairline)] pt-5 md:border-l md:border-t-0 md:pl-6 md:pt-0">
              <div>
                <dt className={CAP}>{t("notes")}</dt>
                <dd className="mt-1 font-display text-2xl font-semibold tabular-nums">
                  {String(POSTS.length)}
                </dd>
              </div>
              {latest && (
                <div>
                  <dt className={CAP}>{t("lastNote")}</dt>
                  <dd className="mt-1 font-display text-2xl font-semibold tabular-nums">
                    {fmt.format(new Date(latest.published))}
                  </dd>
                </div>
              )}
            </dl>
          </div>

          <BlogLog
            posts={POSTS}
            lang={lang}
            locale={locale}
            labels={{
              sheet: t("colSheet"),
              date: t("colDate"),
              note: t("colNote"),
              result: t("colResult"),
              read: t("read"),
              readShort: t("readShort"),
              minutes: latest ? t("minutes", { count: latest.minutes }) : "",
              method: t("method"),
              avgOurs: t("avgOurs"),
              avgTheirs: t("avgTheirs"),
              plate: (n: string) => t("plate", { n }),
              sheets: (n: string, total: string) => t("sheet", { n, total }),
            }}
          />

          <section className="mt-12 grid border-t border-[var(--hairline)] md:grid-cols-3">
            {[
              // No numbers here: the sheets above are the page's one numbered
              // series, and a second 01 beside it would read as a mistake.
              { n: "", l: t("p1n"), t: t("p1t"), d: t("p1d") },
              { n: "", l: t("p2n"), t: t("p2t"), d: t("p2d") },
              { n: "", l: t("p3n"), t: t("p3t"), d: t("p3d") },
            ].map((col) => (
              <div
                key={col.n}
                className="border-b border-[var(--hairline)] py-6 md:border-b-0 md:border-r md:pr-8 md:last:border-r-0"
              >
                <p className={CAP}>{col.l}</p>
                <h3 className="mt-2.5 font-display text-base font-semibold tracking-tight">{col.t}</h3>
                <p className="mt-2 text-sm leading-relaxed text-[var(--fg-dim)]">{col.d}</p>
              </div>
            ))}
          </section>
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
