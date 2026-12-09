import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";

import type { ReactNode } from "react";

import { ServiceVisual } from "@/components/site/service-visuals";
import { ServicesIndex, type IndexRow } from "@/components/site/services-index";
import { ClosingBlock } from "@/components/site/footer";
import { Header } from "@/components/site/header";
import { JsonLd } from "@/components/site/json-ld";
import { routing } from "@/i18n/routing";
import type { Locale } from "@/lib/api/client";
import { api } from "@/lib/api/client";
import { degrade } from "@/lib/api/degrade";
import { absoluteUrl, pageAlternates, pageOpenGraph, SITE_NAME } from "@/lib/seo";
import { SERVICE_SLUGS, servicePath } from "@/lib/services";

const SHOW_PLACEHOLDERS = process.env.VERCEL_ENV !== "production";
import { numbers, text } from "@/lib/settings";

/**
 * The services index as an index wall: four large names, one open at a time,
 * then how the four compound.
 *
 * The depth stays on the service pages; each panel links to its own.
 * Its structure differs from the home page on purpose (each page has its own
 * layout), while the type, palette and corner radius are the site's.
 */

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
    title: t("servicesTitle"),
    description: t("servicesDescription"),
    alternates: pageAlternates(locale, "/services"),
    openGraph: pageOpenGraph(
      locale,
      "/services",
      `${t("servicesTitle")} · JalimX`,
      t("servicesDescription")
    ),
  };
}

export default async function ServicesPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);

  const t = await getTranslations("svc");
  const sp = await getTranslations("servicePages");
  const active = locale as Locale;

  const settings = await api.settings
    .all()
    .catch((error) => degrade(error, {} as Record<string, unknown>));
  const pageUrl = absoluteUrl(active, "/services");
  const chain = ["web", "brand", "content", "search"] as const;
  const faq = t.raw("faq.items") as { q: string; a: string }[];
  const strip = t.raw("idx.strip") as [string, string][];
  const rows: IndexRow[] = SERVICE_SLUGS.map((slug, i) => {
    const meta = (t.raw(`idx.meta.${slug}`) as [string, string][]).map(([k, v]) => ({ k, v: v as ReactNode }));
    if (slug === "web-development" && SHOW_PLACEHOLDERS) {
      meta.push({
        k: t("draft"),
        v: (
          <>
            {t("nine")}{" "}
            <span className="inline-block rounded-[3px] border border-dashed border-[var(--signal-ink)] px-1.5 py-0.5 align-middle font-mono text-[0.58rem] uppercase tracking-[0.14em] text-[var(--signal-ink)]">
              {t("example")}
            </span>
          </>
        ),
      });
    }
    return {
      slug,
      href: servicePath(slug),
      code: t(`codes.${slug}`),
      no: String(i + 1).padStart(2, "0"),
      name: t(`names.${slug}`),
      line: t(`idx.lines.${slug}`),
      items: t.raw(`idx.items.${slug}`) as string[],
      meta,
      request: t("request"),
      see: t("idx.seeService", { name: t(`names.${slug}`) }),
      visual: <ServiceVisual slug={slug} t={t} />,
    };
  });

  return (
    <>
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "BreadcrumbList",
          itemListElement: [
            { "@type": "ListItem", position: 1, name: SITE_NAME, item: absoluteUrl(active, "/") },
            { "@type": "ListItem", position: 2, name: sp("eyebrow"), item: pageUrl },
          ],
        }}
      />

      <div className="surface-light">
        <Header />

        <main>
          <div className="mx-auto max-w-6xl px-6 pb-4 pt-16 sm:px-10 md:pt-24">
            <p className="font-mono text-[0.72rem] uppercase tracking-[0.18em] text-[var(--signal-ink)]">
              {t("eyebrow")}
            </p>
            <h1 className="mt-4 max-w-[20ch] font-display text-[clamp(2.4rem,6vw,4rem)] font-semibold leading-none tracking-[-0.03em]">
              {t("idx.heading")}
            </h1>
            <p className="mt-5 max-w-[50ch] text-lg text-[var(--fg-dim)]">{t("idx.intro")}</p>
          </div>

          <div className="mx-auto max-w-6xl px-6 sm:px-10">
            <div className="mt-10 md:mt-12">
              <ServicesIndex rows={rows} />
            </div>

            <dl className="mt-14 grid overflow-hidden rounded-[6px] border border-[var(--fg)] bg-white md:grid-cols-3">
              {strip.map(([k, v]) => (
                <div key={k} className="border-b border-[var(--fg)] px-6 py-5 last:border-b-0 md:border-b-0 md:border-r md:last:border-r-0">
                  <dt className="font-mono text-[0.72rem] uppercase tracking-[0.12em]">{k}</dt>
                  <dd className="mt-1 font-display text-2xl font-semibold">{v}</dd>
                </div>
              ))}
            </dl>
          </div>

          <section className="border-y border-[var(--hairline)] py-20">
            <div className="mx-auto max-w-6xl px-6 sm:px-10">
              <p className="font-mono text-[0.7rem] uppercase tracking-[0.16em] text-[var(--signal-ink)]">
                {t("chain.eyebrow")}
              </p>
              <h2 className="mt-3 max-w-[20ch] font-display text-[clamp(1.9rem,4vw,2.75rem)] font-semibold leading-[1.05] tracking-[-0.02em] text-balance">
                {t("idx.chainHeading")}
              </h2>
              <ol className="relative mt-12 grid gap-10 sm:grid-cols-2 lg:grid-cols-4 lg:gap-0">
                <span
                  aria-hidden="true"
                  className="absolute left-[12%] right-[12%] top-[27px] hidden border-t-2 border-dashed border-[var(--color-signal)] lg:block"
                />
                {chain.map((key, i) => (
                  <li key={key} className="relative flex flex-col items-center gap-3 px-3 text-center">
                    <span
                      className={`grid h-[54px] w-[54px] place-items-center rounded-full border-2 font-mono text-sm font-semibold ${"border-[var(--fg)] bg-white"}`}
                    >
                      {t(`names.${SERVICE_SLUGS[i]}`).charAt(0)}
                    </span>
                    <span className="font-display text-lg font-semibold">{t(`names.${SERVICE_SLUGS[i]}`)}</span>
                    <p className="max-w-[22ch] text-sm text-[var(--fg-dim)]">{t(`chain.${key}`)}</p>
                  </li>
                ))}
              </ol>
            </div>
          </section>

          <section className="mx-auto grid max-w-6xl gap-10 px-6 py-20 sm:px-10 lg:grid-cols-[13rem_1fr] lg:gap-16">
            <h2 className="font-mono text-[0.7rem] uppercase tracking-[0.16em] text-[var(--fg-dim)]">
              {t("faq.heading")}
            </h2>
            <div>
              {faq.map((item, i) => (
                <details
                  key={item.q}
                  open={i === 0}
                  className="group border-t border-[var(--fg)] py-5 last:border-b"
                >
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-display text-xl font-semibold">
                    {item.q}
                    <span aria-hidden="true" className="text-[var(--signal-ink)] group-open:hidden">+</span>
                    <span aria-hidden="true" className="hidden text-[var(--signal-ink)] group-open:inline">−</span>
                  </summary>
                  <p className="mt-3 max-w-[60ch] text-[var(--fg-dim)]">{item.a}</p>
                </details>
              ))}
            </div>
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
