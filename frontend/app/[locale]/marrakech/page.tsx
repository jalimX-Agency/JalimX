import type { Metadata } from "next";
import Image from "next/image";
import type { ReactNode } from "react";
import { getTranslations, setRequestLocale } from "next-intl/server";

import { ClosingBlock } from "@/components/site/footer";
import { Header } from "@/components/site/header";
import { JsonLd } from "@/components/site/json-ld";
import { Link } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";
import type { Locale, Project } from "@/lib/api/client";
import { api, t as pickLocale } from "@/lib/api/client";
import { degrade } from "@/lib/api/degrade";
import { absoluteUrl, pageAlternates, pageOpenGraph, SITE_NAME, SITE_URL } from "@/lib/seo";
import { SERVICE_SLUGS, servicePath } from "@/lib/services";
import { numbers, text } from "@/lib/settings";

/**
 * The page for one city: Marrakech.
 *
 * The rest of the site is the studio — what it makes, how it runs, who it has
 * made it for. This page answers a different search, "agence web marrakech",
 * "création site web marrakech", and has to do it without repeating the home:
 * so it is drawn as a survey sheet of one city rather than as a second
 * homepage. The plan of the medina is the page's one bold move; everything
 * around it is the same paper, hairlines and type as the rest of the site.
 *
 * No prices, no durations, and no tool names: the answer to both is the same
 * one the studio gives on a call.
 */

type Part = { title: string; body: string };
type Faq = { q: string; a: string };

const PLATE = { src: "/plates/marrakech-medina.webp", width: 1672, height: 941 };
const COORDS = "31.6295 N · 7.9811 W";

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
    title: t("marrakechTitle"),
    description: t("marrakechDescription"),
    alternates: pageAlternates(locale, "/marrakech"),
    openGraph: pageOpenGraph(
      locale,
      "/marrakech",
      `${t("marrakechTitle")} · JalimX`,
      t("marrakechDescription")
    ),
  };
}

async function getProjects(): Promise<Project[]> {
  try {
    return await api.projects.list();
  } catch (error) {
    return degrade(error, []);
  }
}

/**
 * What counts as built here.
 *
 * The dashboard has no city field on a case study, so this reads the project's
 * own copy: a project belongs to Marrakech when its words name the city or one
 * of the valleys around it. The durable fix is a city field on the case-study
 * form; until it exists this is the honest version of the same question, and a
 * project that names none of these places stays off the page rather than being
 * claimed for a city it is not in.
 */
const HERE = [
  "marrakech",
  "medina",
  "guéliz",
  "gueliz",
  "hivernage",
  "semlalia",
  "kasbah",
  "imlil",
  "toubkal",
  "ourika",
  "agafay",
  "amizmiz",
  "asni",
  "tahannaout",
  "tameslouht",
  "lalla takerkoust",
];

function isHere(project: Project): boolean {
  const copy = [
    project.title.en,
    project.title.fr,
    project.summary.en,
    project.summary.fr,
    project.challenge.en,
    project.solution.en,
    project.outcome.en,
  ]
    .join(" ")
    .toLowerCase();

  return HERE.some((place) => copy.includes(place));
}

/**
 * The row: published case studies from this city, featured first.
 *
 * Deliberately not a hand-kept list — a project published from the dashboard
 * appears without anyone remembering to add it, and no client's name lives in
 * this file. Two figures a card, so the columns line up; a project with one
 * figure or none waits until the dashboard has more, because a card with an
 * empty bottom row next to full ones reads as an unfinished grid. The cap
 * keeps the row to one line of four on a wide screen.
 */
function cityWork(projects: Project[], limit = 4): Project[] {
  const here = projects.filter(isHere);
  const ordered = [
    ...here.filter((project) => project.is_featured),
    ...here.filter((project) => !project.is_featured),
  ];
  const twoFigures = ordered.filter((project) => project.metrics.length >= 2);
  const oneFigure = ordered.filter((project) => project.metrics.length >= 1);

  const pool =
    twoFigures.length >= 2 ? twoFigures : oneFigure.length >= 2 ? oneFigure : ordered;

  return pool.slice(0, limit);
}

function Band({
  eyebrow,
  heading,
  note,
  children,
}: {
  eyebrow: string;
  heading: string;
  note?: string;
  children: ReactNode;
}) {
  return (
    <section className="mt-20">
      <div className="flex flex-wrap items-baseline justify-between gap-x-5 gap-y-2 border-t border-[var(--hairline)] pt-4">
        <div>
          <p className="font-mono text-[0.7rem] uppercase tracking-[0.18em] text-[var(--fg-faint)]">
            {eyebrow}
          </p>
          <h2 className="mt-2.5 font-display text-[clamp(1.5rem,2.6vw,2rem)] font-semibold tracking-[-0.01em]">
            {heading}
          </h2>
        </div>
        {note && (
          <span className="font-mono text-[0.68rem] uppercase tracking-[0.14em] text-[var(--fg-faint)]">
            {note}
          </span>
        )}
      </div>
      {children}
    </section>
  );
}

export default async function MarrakechPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);

  const t = await getTranslations("marrakech");
  const active = locale as Locale;

  const [projects, settings] = await Promise.all([
    getProjects(),
    api.settings.all().catch((error) => degrade(error, {} as Record<string, unknown>)),
  ]);

  const parts = t.raw("parts") as Part[];
  const steps = t.raw("steps") as string[];
  const faq = t.raw("faq") as Faq[];

  const work = cityWork(projects);
  const pageUrl = absoluteUrl(active, "/marrakech");

  const facts = [
    { label: t("factsCity"), value: t("factsCityValue") },
    { label: t("factsStudio"), value: t("factsStudioValue") },
    { label: t("factsLanguages"), value: t("factsLanguagesValue") },
    { label: t("factsBuilt"), value: t("factsBuiltValue", { count: work.length }) },
  ];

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
                { "@type": "ListItem", position: 2, name: t("heading"), item: pageUrl },
              ],
            },
            {
              "@type": "Service",
              "@id": `${pageUrl}#service`,
              name: t("heading"),
              serviceType: t("eyebrow"),
              areaServed: { "@type": "City", name: "Marrakech" },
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

        <main className="mx-auto max-w-6xl px-6 pt-14 sm:px-10 md:pt-20">
          <header className="grid gap-8 md:grid-cols-[1fr_320px] md:items-end">
            <div>
              <p className="font-mono text-[0.7rem] uppercase tracking-[0.18em] text-[var(--fg-faint)]">
                {t("eyebrow")}
              </p>
              <h1 className="mt-5 max-w-[20ch] font-display text-[clamp(2rem,5.4vw,3.6rem)] font-semibold leading-[1.02] tracking-[-0.02em] text-balance">
                {t("heading")}
              </h1>
              <p className="mt-6 max-w-[56ch] text-[1.06rem] leading-relaxed text-[var(--fg-dim)]">
                {t("intro")}
              </p>
            </div>

            <dl className="grid gap-3.5 border-t border-[var(--hairline)] pt-4">
              {facts.map((fact) => (
                <div key={fact.label} className="flex flex-wrap items-baseline justify-between gap-3">
                  <dt className="font-mono text-[0.66rem] uppercase tracking-[0.14em] text-[var(--fg-faint)]">
                    {fact.label}
                  </dt>
                  <dd className="font-mono text-[0.8rem]">{fact.value}</dd>
                </div>
              ))}
            </dl>
          </header>

          <figure className="mt-14 overflow-hidden rounded-[3px] border border-[var(--hairline)] bg-white">
            <Image
              src={PLATE.src}
              width={PLATE.width}
              height={PLATE.height}
              alt={t("plateAlt")}
              sizes="(min-width: 1120px) 1080px, 100vw"
              priority
              className="block h-auto w-full"
            />
            <figcaption className="flex flex-wrap justify-between gap-5 border-t border-[var(--hairline)] bg-white px-3.5 py-2.5 font-mono text-[0.68rem] uppercase tracking-[0.14em] text-[var(--fg-faint)]">
              <span>{t("plateCaption")}</span>
              <span>{COORDS}</span>
            </figcaption>
          </figure>

          <Band eyebrow={t("partsEyebrow")} heading={t("partsHeading")} note={t("partsNote")}>
            <div className="mt-6 grid border-t border-[var(--hairline)] md:grid-cols-2 md:gap-x-12">
              {parts.map((part, i) => (
                <article
                  key={part.title}
                  className="grid grid-cols-[44px_1fr] gap-x-3.5 gap-y-1.5 border-b border-[var(--hairline)] py-5"
                >
                  <span className="pt-1 font-mono text-[0.72rem] tracking-[0.1em] text-signal">
                    {`M-0${i + 1}`}
                  </span>
                  <h3 className="font-display text-[1.06rem] font-semibold">{part.title}</h3>
                  <p className="col-start-2 mt-1.5 max-w-[44ch] text-[0.95rem] leading-relaxed text-[var(--fg-dim)]">
                    {part.body}
                  </p>
                  <Link
                    href={servicePath(SERVICE_SLUGS[i])}
                    className="col-start-2 mt-2.5 justify-self-start border-b border-[var(--link)] pb-0.5 font-mono text-[0.66rem] uppercase tracking-[0.12em] text-[var(--link)]"
                  >
                    {t("partLink")} →
                  </Link>
                </article>
              ))}
            </div>
          </Band>

          {work.length > 0 && (
            <Band eyebrow={t("workEyebrow")} heading={t("workHeading")} note={t("workNote", { count: work.length })}>
              <div
                className={`mt-6 grid gap-4 sm:grid-cols-2 ${
                  work.length >= 4
                    ? "lg:grid-cols-4"
                    : work.length === 3
                      ? "lg:grid-cols-3"
                      : "lg:grid-cols-2"
                }`}
              >
                {work.map((project) => (
                  <article
                    key={project.slug}
                    className="flex flex-col gap-2.5 rounded-[3px] border border-[var(--hairline)] bg-white p-5"
                  >
                    <span className="font-mono text-[0.64rem] uppercase tracking-[0.14em] text-[var(--fg-faint)]">
                      {project.client_name}
                      {project.year ? ` · ${project.year}` : ""}
                    </span>
                    <h3 className="font-display text-[1.05rem] font-semibold leading-snug">
                      <Link href={`/work/${project.slug}`} className="hover:text-[var(--link)]">
                        {pickLocale(project.title, active)}
                      </Link>
                    </h3>
                    <p className="flex-1 text-[0.92rem] leading-relaxed text-[var(--fg-dim)]">
                      {pickLocale(project.summary, active)}
                    </p>
                    {project.metrics.length > 0 && (
                      <div className="flex gap-[18px] border-t border-[var(--hairline)] pt-3">
                        {project.metrics.slice(0, 2).map((metric) => (
                          <span key={metric.label.en} className="flex-1">
                            <b className="block font-display text-[1.15rem] font-semibold leading-none text-[var(--fg)]">
                              {metric.value}
                            </b>
                            <span className="mt-1.5 line-clamp-2 font-mono text-[0.6rem] uppercase leading-tight tracking-[0.1em] text-[var(--fg-faint)]">
                              {pickLocale(metric.label, active)}
                            </span>
                          </span>
                        ))}
                      </div>
                    )}
                  </article>
                ))}
              </div>
              <Link
                href="/work"
                className="mt-6 inline-flex items-center gap-2 text-sm text-[var(--link)] underline-offset-4 hover:underline"
              >
                {t("workAll")}
                <span aria-hidden="true">→</span>
              </Link>
            </Band>
          )}

          <Band eyebrow={t("methodEyebrow")} heading={t("methodHeading")} note={t("methodNote")}>
            <ol className="mt-6 grid border-t border-[var(--hairline)] md:grid-cols-4 md:gap-x-7">
              {steps.map((step, i) => (
                <li key={step} className="border-b border-[var(--hairline)] py-[18px]">
                  <span className="font-mono text-[0.7rem] tracking-[0.1em] text-signal">
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  <p className="mt-2 text-[0.95rem] leading-relaxed text-[var(--fg-dim)]">{step}</p>
                </li>
              ))}
            </ol>
          </Band>

          <Band eyebrow={t("faqEyebrow")} heading={t("faqHeading")}>
            <div className="mt-6 border-t border-[var(--hairline)]">
              {faq.map((item) => (
                <details key={item.q} className="group border-b border-[var(--hairline)] py-4">
                  <summary className="flex cursor-pointer list-none items-baseline justify-between gap-4 font-display text-[1.02rem] font-semibold">
                    {item.q}
                    <span
                      aria-hidden="true"
                      className="font-mono text-[var(--link)] transition-transform group-open:rotate-45"
                    >
                      +
                    </span>
                  </summary>
                  <p className="mt-3 max-w-[66ch] leading-relaxed text-[var(--fg-dim)]">{item.a}</p>
                </details>
              ))}
            </div>
          </Band>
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
