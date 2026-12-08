import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";

import { ClosingBlock } from "@/components/site/footer";
import { Header } from "@/components/site/header";
import { JsonLd } from "@/components/site/json-ld";
import { ScoreChart } from "@/components/site/score-chart";
import { Link } from "@/i18n/navigation";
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

  return (
    <>
      <div className="surface-light">
        <Header />
        <JsonLd data={crumbs} />
        <main className="mx-auto max-w-6xl px-6 py-16 sm:px-10 md:py-24">
          <p className="font-mono text-[0.72rem] uppercase tracking-[0.18em] text-[var(--fg-faint)]">
            {t("title")}
          </p>
          <h1 className="mt-6 max-w-[22ch] font-display text-[clamp(2.2rem,5vw,3.4rem)] font-semibold leading-[1.04] tracking-[-0.02em]">
            {t("heading")}
          </h1>
          <p className="mt-6 max-w-[60ch] text-lg leading-relaxed text-[var(--fg-dim)]">{t("intro")}</p>

          <ul className="mt-14 border-t border-[var(--hairline)]">
            {POSTS.map((p) => (
              <li key={p.slug} className="border-b border-[var(--hairline)]">
                <Link
                  href={`/blog/${p.slug}`}
                  className="group block py-8 md:grid md:grid-cols-[12rem_1fr_20rem] md:gap-10"
                >
                  <span className="font-mono text-[0.7rem] uppercase tracking-[0.14em] text-[var(--fg-faint)]">
                    {fmt.format(new Date(p.published))} · {t("minutes", { count: p.minutes })}
                  </span>
                  <span className="mt-3 block md:mt-0">
                    <span className="block max-w-[32ch] font-display text-2xl font-semibold leading-tight tracking-tight group-hover:text-[var(--link)]">
                      {p[lang].title}
                    </span>
                    <span className="mt-3 block max-w-[60ch] leading-relaxed text-[var(--fg-dim)]">
                      {p[lang].description}
                    </span>
                  </span>
                  <span className="mt-6 block md:mt-0">
                    <ScoreChart {...p[lang].chart} caption={undefined} flush />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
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
