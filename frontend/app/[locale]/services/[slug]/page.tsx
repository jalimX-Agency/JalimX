import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";

import { ClosingBlock } from "@/components/site/footer";
import { Header } from "@/components/site/header";
import { JsonLd } from "@/components/site/json-ld";
import { ServiceBrandKit } from "@/components/site/service-brand-kit";
import { ServiceContentMonth } from "@/components/site/service-content-month";
import { ServiceSearchPlaces } from "@/components/site/service-search-places";
import { ServiceFigure } from "@/components/site/service-figure";
import { ServiceLedger, type LedgerPart } from "@/components/site/service-ledger";
import { WorkSection } from "@/components/site/work-section";
import { Link } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";
import type { Locale, Project, Service } from "@/lib/api/client";
import { api, t as pickLocale } from "@/lib/api/client";
import { degrade } from "@/lib/api/degrade";
import { absoluteUrl, pageAlternates, pageOpenGraph, SITE_NAME, SITE_URL } from "@/lib/seo";
import { isServiceSlug, SERVICE_SLUGS, SERVICE_TAG, servicePath } from "@/lib/services";
import { numbers, text } from "@/lib/settings";
import { getWorkShots } from "@/lib/work-shots";

/**
 * One service, one page, one search a buyer makes.
 *
 * The heading, tagline and short description come from the dashboard; the
 * depth around them (what is included, who it is for, the questions) is in
 * messages. The proof is the case studies tagged with this service, so a page
 * only claims what a published project shows.
 */

type Item = { term: string; note: string };
type Faq = { q: string; a: string };
type Params = { params: Promise<{ locale: string; slug: string }> };

export const dynamicParams = false;

export function generateStaticParams() {
  return routing.locales.flatMap((locale) =>
    SERVICE_SLUGS.map((slug) => ({ locale, slug }))
  );
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { locale, slug } = await params;
  if (!isServiceSlug(slug)) return {};
  const t = await getTranslations({ locale, namespace: "seo" });
  const path = servicePath(slug);

  return {
    title: t(`service.${slug}.title`),
    description: t(`service.${slug}.description`),
    alternates: pageAlternates(locale, path),
    openGraph: pageOpenGraph(
      locale,
      path,
      `${t(`service.${slug}.title`)} · JalimX`,
      t(`service.${slug}.description`)
    ),
  };
}

async function getService(slug: string): Promise<Service | null> {
  try {
    const all = await api.services.list();
    return all.find((s) => s.slug === slug) ?? null;
  } catch (error) {
    return degrade(error, null);
  }
}

async function getProjects(): Promise<Project[]> {
  try {
    return await api.projects.list();
  } catch (error) {
    return degrade(error, []);
  }
}

export default async function ServicePage({ params }: Params) {
  const { locale, slug } = await params;
  if (!isServiceSlug(slug)) notFound();
  setRequestLocale(locale);

  const t = await getTranslations("servicePages");
  const seo = await getTranslations("seo");
  const active = locale as Locale;

  const [service, projects, settings, shots] = await Promise.all([
    getService(slug),
    getProjects(),
    api.settings.all().catch((error) => degrade(error, {} as Record<string, unknown>)),
    getWorkShots(),
  ]);

  const includes = t.raw(`pages.${slug}.includes`) as Item[];
  const faq = t.raw(`pages.${slug}.faq`) as Faq[];
  const proof = projects.filter((p) => (p.tags ?? []).includes(SERVICE_TAG[slug]));

  // The dashboard's wording when it is there; the page's own title when the
  // API did not answer at build time.
  const title = service ? pickLocale(service.title, active) : seo(`service.${slug}.title`);
  // The dashboard names the service ("Web Development"); the page's heading is
  // the phrase a buyer types, when messages carry one. The dashboard's name
  // stays on the page as the line above it.
  const h1 = seo.has(`service.${slug}.h1`) ? seo(`service.${slug}.h1`) : title;
  const tagline = service ? pickLocale(service.tagline, active) : "";
  // The dashboard writes a service's short body, and that is where it should be
  // edited. This override exists for the one thing a dashboard edit cannot do
  // quickly: taking a tool name out of public copy, site-wide and in one place.
  // Drop the key and the paragraph goes back to the dashboard's wording.
  const body = seo.has(`service.${slug}.body`)
    ? seo(`service.${slug}.body`)
    : service
      ? pickLocale(service.body, active)
      : seo(`service.${slug}.description`);

  const path = servicePath(slug);
  const pageUrl = absoluteUrl(active, path);

  return (
    <>
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@graph": [
            {
              "@type": "BreadcrumbList",
              itemListElement: [
                { "@type": "ListItem", position: 1, name: SITE_NAME, item: absoluteUrl(active, "/") },
                { "@type": "ListItem", position: 2, name: t("eyebrow"), item: absoluteUrl(active, "/services") },
                { "@type": "ListItem", position: 3, name: title, item: pageUrl },
              ],
            },
            {
              "@type": "Service",
              "@id": `${pageUrl}#service`,
              name: title,
              description: body,
              areaServed: { "@type": "Country", name: "Morocco" },
              provider: { "@id": `${SITE_URL}/#organization` },
              url: pageUrl,
            },
            {
              "@type": "FAQPage",
              "@id": `${pageUrl}#faq`,
              inLanguage: active,
              mainEntity: faq.map((item) => ({
                "@type": "Question",
                name: item.q,
                acceptedAnswer: { "@type": "Answer", text: item.a },
              })),
            },
          ],
        }}
      />

      <div className="surface-light">
        <Header />

        {slug === "seo-growth" ? (
          <ServiceSearchPlaces
            label={t("label")}
            h1={h1}
            tagline={tagline}
            body={body}
            items={includes}
            places={t.raw(`pages.${slug}.places`) as { name: string; note: string }[]}
            itemPlaces={t.raw(`pages.${slug}.itemPlaces`) as number[][]}
            setHeading={t(`pages.${slug}.includesHeading`)}
            setNote={t(`pages.${slug}.setCount`, { count: includes.length })}
            measuredHeading={t(`pages.${slug}.measuredHeading`)}
            measured={t.raw(`pages.${slug}.measured`) as string[]}
            forHeading={t(`pages.${slug}.forHeading`)}
            forText={t(`pages.${slug}.for`)}
            cta={t("cta")}
            nextHeading={t(`pages.${slug}.nextHeading`)}
            nextSteps={t.raw(`pages.${slug}.nextSteps`) as string[]}
            allServices={t("allServices")}
          />
        ) : slug === "content-social" ? (
          <ServiceContentMonth
            label={t("label")}
            h1={h1}
            tagline={tagline}
            body={body}
            items={includes}
            forHeading={t(`pages.${slug}.forHeading`)}
            forText={t(`pages.${slug}.for`)}
            cta={t("cta")}
            setHeading={t(`pages.${slug}.includesHeading`)}
            setNote={t(`pages.${slug}.setCount`)}
            nextHeading={t(`pages.${slug}.nextHeading`)}
            nextSteps={t.raw(`pages.${slug}.nextSteps`) as string[]}
            allServices={t("allServices")}
            monthHeading={t(`pages.${slug}.monthHeading`)}
            monthNote={t(`pages.${slug}.monthNote`)}
            monthDays={t.raw(`pages.${slug}.monthDays`) as string[]}
            monthCells={t.raw(`pages.${slug}.monthCells`) as { day: number; part: number; label: string; format: string }[]}
          />
        ) : slug === "brand-identity" ? (
          <ServiceBrandKit
            title={title}
            label={t("label")}
            h1={h1}
            tagline={tagline}
            body={body}
            items={includes}
            forHeading={t(`pages.${slug}.forHeading`)}
            forText={t(`pages.${slug}.for`)}
            cta={t("cta")}
            setHeading={t(`pages.${slug}.includesHeading`)}
            setNote={t(`pages.${slug}.setCount`)}
            nextHeading={t(`pages.${slug}.nextHeading`)}
            nextSteps={t.raw(`pages.${slug}.nextSteps`) as string[]}
            allServices={t("allServices")}
          />
        ) : (
        <main className="mx-auto max-w-6xl px-6 py-16 sm:px-10 md:py-24">
          <header>
            <Link
              href="/services"
              className="font-mono text-[0.72rem] uppercase tracking-[0.18em] text-[var(--fg-faint)] hover:text-[var(--fg)]"
            >
              ← {t("allServices")}
            </Link>
            <p className="mt-6 font-mono text-[0.72rem] uppercase tracking-[0.18em] text-[var(--fg-faint)]">
              {t("label")}
            </p>
            {h1 !== title && (
              <p className="mt-6 font-mono text-[0.72rem] uppercase tracking-[0.18em] text-[var(--fg-faint)]">
                {title}
              </p>
            )}
            <h1 className={`${h1 !== title ? "mt-3" : "mt-6"} max-w-[22ch] font-display text-[clamp(2.2rem,5vw,3.6rem)] font-semibold leading-[1.04] tracking-[-0.02em] text-balance`}>
              {h1}
            </h1>
            {tagline && (
              <p className="mt-4 max-w-[40ch] font-display text-xl text-[var(--link)]">
                {tagline}
              </p>
            )}
          </header>

          <p className="mt-8 max-w-[58ch] text-lg leading-relaxed text-[var(--fg-dim)]">
            {body}
          </p>

          <div className="mt-10">
            <Link href="/contact" className="cta">
              {t("cta")}
            </Link>
          </div>

          <section className="mt-16">
            {slug === "web-development" ? (
              <ServiceLedger
                heading={t("ledgerHeading")}
                countLabel={t("ledgerCount", { count: includes.length })}
                claimLabel={t("ledgerClaim")}
                specimenLabel={t("ledgerSpecimen")}
                parts={includes.map((item, i) => ({
                  ...item,
                  specimen: (t.raw(`pages.${slug}.specimens`) as LedgerPart["specimen"][])[i],
                }))}
                foot={t("figure.foot")}
              />
            ) : (
              <ServiceFigure
                items={includes}
                labels={{
                  title: t("figure.title"),
                  parts: t("figure.parts"),
                  foot: t("figure.foot"),
                  sheet: t("figure.sheet"),
                }}
              />
            )}
          </section>

          <section className="mt-20">
            <h2 className="border-t border-[var(--hairline)] pt-8 font-mono text-[0.72rem] uppercase tracking-[0.18em] text-[var(--fg-faint)]">
              {t(`pages.${slug}.forHeading`)}
            </h2>
            <p className="mt-6 max-w-[62ch] text-lg leading-relaxed text-[var(--fg-dim)]">
              {t(`pages.${slug}.for`)}
            </p>
            {slug === "web-development" && (
              <div className="mt-6 flex flex-col gap-3">
                <Link
                  href="/tourism-websites"
                  className="inline-flex items-center gap-2 text-sm text-[var(--link)] underline-offset-4 hover:underline"
                >
                  {t("tourismLink")}
                  <span aria-hidden="true">→</span>
                </Link>
                <Link
                  href="/approach"
                  className="inline-flex items-center gap-2 text-sm text-[var(--link)] underline-offset-4 hover:underline"
                >
                  {t("approachLink")}
                  <span aria-hidden="true">→</span>
                </Link>
              </div>
            )}
          </section>
        </main>
        )}

        {proof.length > 0 && (
          <>
            <div className="mx-auto max-w-6xl px-6 sm:px-10">
              <h2 className="border-t border-[var(--hairline)] pt-8 font-mono text-[0.72rem] uppercase tracking-[0.18em] text-[var(--fg-faint)]">
                {t("proofHeading")}
              </h2>
            </div>
            <WorkSection projects={proof} shots={shots} locale={active} variant="compact" />
          </>
        )}

        <div className="mx-auto max-w-6xl px-6 pb-24 sm:px-10">
          <section>
            <h2 className="border-t border-[var(--hairline)] pt-8 font-mono text-[0.72rem] uppercase tracking-[0.18em] text-[var(--fg-faint)]">
              {t("faqHeading")}
            </h2>
            <div className="mt-6 grid gap-x-16 md:grid-cols-2">
              {faq.map((item) => (
                <details key={item.q} className="group border-b border-[var(--hairline)] py-5">
                  <summary className="flex cursor-pointer list-none items-baseline justify-between gap-6 font-medium">
                    {item.q}
                    <span
                      aria-hidden="true"
                      className="font-mono text-[var(--fg-faint)] transition-transform group-open:rotate-45"
                    >
                      +
                    </span>
                  </summary>
                  <p className="mt-3 leading-relaxed text-[var(--fg-dim)]">{item.a}</p>
                </details>
              ))}
            </div>
          </section>
        </div>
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
