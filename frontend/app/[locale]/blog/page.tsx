import type { Metadata } from "next";
import Image from "next/image";
import { getTranslations, setRequestLocale } from "next-intl/server";

import { BlogPlate } from "@/components/site/blog-plate";
import { ClosingBlock } from "@/components/site/footer";
import { Header } from "@/components/site/header";
import { JsonLd } from "@/components/site/json-ld";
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
  const average = (ours: boolean) => {
    const bars = v?.chart.bars.filter((b) => b.ours === ours) ?? [];
    if (bars.length === 0) return null;
    return Math.round(bars.reduce((sum, b) => sum + b.score, 0) / bars.length);
  };
  const oursAvg = average(true);
  const theirsAvg = average(false);
  const figures =
    v?.figures ??
    [
      ...(oursAvg !== null ? [{ label: t("avgOurs"), value: String(oursAvg) }] : []),
      ...(theirsAvg !== null ? [{ label: t("avgTheirs"), value: String(theirsAvg) }] : []),
    ];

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
                  {String(POSTS.length).padStart(2, "0")}
                </dd>
              </div>
              {latest && (
                <div>
                  <dt className={CAP}>{t("lastNote")}</dt>
                  <dd className="mt-1 font-display text-2xl font-semibold tabular-nums">
                    {new Intl.DateTimeFormat(locale === "fr" ? "fr-FR" : "en-GB", {
                      day: "2-digit",
                      month: "2-digit",
                      year: "2-digit",
                      timeZone: "UTC",
                    }).format(new Date(latest.published))}
                  </dd>
                </div>
              )}
            </dl>
          </div>

          {latest && v && (
            <section className="mt-12">
              <Link href={`/blog/${latest.slug}`} className="group block">
                <BlogPlate
                  plate={v.feature ?? v.cover}
                  number={t("plate", { n: "01" })}
                  priority
                  sizes="(min-width: 1024px) 1120px, 100vw"
                />
                <div className="mt-7 grid gap-8 md:grid-cols-[1fr_300px] md:items-start">
                  <div>
                    <h2 className="max-w-[24ch] font-display text-[clamp(1.6rem,2.6vw,2.15rem)] font-semibold leading-[1.1] tracking-[-0.01em] group-hover:text-[var(--link)]">
                      {v.title}
                    </h2>
                    <p className="mt-3 max-w-[52ch] leading-relaxed text-[var(--fg-dim)]">{v.description}</p>
                    <span className="mt-5 inline-flex items-center gap-2.5 border-b border-[var(--signal)] pb-1.5 font-mono text-[0.72rem] uppercase tracking-[0.14em] text-[var(--signal-ink)]">
                      {t("read")} <span aria-hidden="true">→</span>
                    </span>
                  </div>
                  <dl className="rounded-[3px] border border-[var(--hairline)] bg-[var(--panel)]">
                    {figures.map((f) => (
                      <div
                        key={f.label}
                        className="flex items-baseline justify-between gap-4 border-t border-[var(--hairline)] px-4 py-3 first:border-t-0"
                      >
                        <dt className={CAP}>{f.label}</dt>
                        <dd className="font-display text-xl font-semibold tabular-nums">{f.value}</dd>
                      </div>
                    ))}
                    <div className="flex items-baseline justify-between gap-4 border-t border-[var(--hairline)] px-4 py-3">
                      <dt className={CAP}>{t("reading")}</dt>
                      <dd className="font-display text-xl font-semibold tabular-nums">
                        {t("minutes", { count: latest.minutes })}
                      </dd>
                    </div>
                  </dl>
                </div>
              </Link>
            </section>
          )}

          <section className="mt-12">
            <h2 className={CAP}>{t("archive")}</h2>
            {rest.length > 0 ? (
              <ul className="mt-4 border-t border-[var(--hairline)]">
                {rest.map((p) => {
                  const rv = p[lang];
                  return (
                    <li key={p.slug} className="border-b border-[var(--hairline)]">
                      <Link
                        href={`/blog/${p.slug}`}
                        className="group grid gap-5 py-5 sm:grid-cols-[180px_1fr] sm:items-center sm:gap-8"
                      >
                        <span className="block overflow-hidden rounded-[3px] border border-[var(--hairline)] bg-white">
                          <Image
                            src={rv.cover.src}
                            alt={rv.cover.alt}
                            width={rv.cover.width}
                            height={rv.cover.height}
                            sizes="180px"
                            className="aspect-[16/10] w-full object-cover"
                          />
                        </span>
                        <span className="block">
                          <span className={`block ${CAP}`}>
                            {fmt.format(new Date(p.published))} · {t("minutes", { count: p.minutes })}
                          </span>
                          <span className="mt-2 block max-w-[34ch] font-display text-lg font-semibold leading-tight tracking-tight group-hover:text-[var(--link)]">
                            {rv.title}
                          </span>
                          <span className="mt-2 block max-w-[62ch] text-sm leading-relaxed text-[var(--fg-dim)]">
                            {rv.description}
                          </span>
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="mt-4 border-t border-[var(--hairline)] pt-5 max-w-[60ch] leading-relaxed text-[var(--fg-dim)]">
                {t("oneNote")}
              </p>
            )}
          </section>

          <section className="mt-12 grid border-t border-[var(--hairline)] md:grid-cols-3">
            {[
              { n: "01", l: t("p1n"), t: t("p1t"), d: t("p1d") },
              { n: "02", l: t("p2n"), t: t("p2t"), d: t("p2d") },
              { n: "03", l: t("p3n"), t: t("p3t"), d: t("p3d") },
            ].map((col) => (
              <div
                key={col.n}
                className="border-b border-[var(--hairline)] py-6 md:border-b-0 md:border-r md:pr-8 md:last:border-r-0"
              >
                <p className={CAP}>
                  {col.n} · {col.l}
                </p>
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
