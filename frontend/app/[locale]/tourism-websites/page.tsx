import type { Metadata } from "next";
import Image from "next/image";
import { getTranslations, setRequestLocale } from "next-intl/server";

import { ClosingBlock } from "@/components/site/footer";
import { Header } from "@/components/site/header";
import { JsonLd } from "@/components/site/json-ld";
import { WorkSection } from "@/components/site/work-section";
import { Link } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";
import type { Locale, Project } from "@/lib/api/client";
import { api } from "@/lib/api/client";
import { degrade } from "@/lib/api/degrade";
import { absoluteUrl, pageAlternates, pageOpenGraph, SITE_NAME, SITE_URL } from "@/lib/seo";
import { numbers, text } from "@/lib/settings";
import { getWorkShots } from "@/lib/work-shots";

/**
 * The page for one kind of client: tour operators, desert camps and villas.
 *
 * The rest of the site says "web development studio", which competes with
 * every agency in Marrakech. Every case study is a tourism business, so this
 * page says so, for the operator searching for exactly that.
 *
 * It is built as the guest's route rather than as a list of services: six stops
 * between a search and a booked night, each one carrying where the booking
 * leaks, what we build there, and a real project that already does it.
 *
 * The page opens on a contact sheet: six photographs of the real screens a
 * guest meets at each stop, taken on the clients' own live sites, with the
 * title set as the sheet's first frame. The artifacts are the argument — a
 * claim about a client's business is worth nothing next to their own page
 * showing it — so they come before any sentence, and each one is credited to
 * the domain it was taken from. Nothing here is a mockup, a stock photograph
 * or a drawing of a screen.
 *
 * Deliberately not in the menu (linked from Work instead), and deliberately
 * without prices or durations: both depend on the project.
 */

type Stop = {
  name: string;
  line: string;
  q: string;
  leak: string;
  build: string;
  caseSlug: string;
  caseName: string;
  caseNote: string;
  plateAlt: string;
  plateDomain: string;
  plateCaption: string;
};
type Segment = { title: string; note: string; slug: string; caseName: string };
type Faq = { q: string; a: string };

/**
 * The six artifacts, in stop order. Each one is a crop of the live client site
 * named in its caption, at the width and height it was exported at.
 */
const PLATES = [
  { src: "/tourism/found.webp", width: 1200, height: 564 },
  { src: "/tourism/read.webp", width: 1200, height: 656 },
  { src: "/tourism/ask.webp", width: 1200, height: 580 },
  { src: "/tourism/book.webp", width: 1200, height: 469 },
  { src: "/tourism/pay.webp", width: 1120, height: 940 },
  { src: "/tourism/return.webp", width: 1200, height: 949 },
];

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
    title: t("tourismTitle"),
    description: t("tourismDescription"),
    alternates: pageAlternates(locale, "/tourism-websites"),
    openGraph: pageOpenGraph(
      locale,
      "/tourism-websites",
      `${t("tourismTitle")} · JalimX`,
      t("tourismDescription")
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
 * One frame of the contact sheet: the artifact, and under it the stop it
 * belongs to and the domain it was taken from.
 */
function SheetFrame({
  plate,
  stop,
  index,
}: {
  plate: (typeof PLATES)[number];
  stop: Stop;
  index: number;
}) {
  const no = String(index + 1).padStart(2, "0");

  return (
    <a
      href={`#stop-${no}`}
      className="group flex w-[78vw] shrink-0 snap-start flex-col sm:w-auto"
    >
      <span className="block overflow-hidden border border-[var(--hairline)] bg-white">
        <Image
          src={plate.src}
          width={plate.width}
          height={plate.height}
          alt={stop.plateAlt}
          sizes="(min-width: 1024px) 360px, (min-width: 640px) 45vw, 78vw"
          className="block h-auto w-full"
        />
      </span>
      <span className="mt-2 flex items-baseline gap-2">
        <span className="font-mono text-[0.66rem] tabular-nums text-[var(--fg-faint)]">{no}</span>
        <span className="font-display text-base font-semibold tracking-tight group-hover:underline">
          {stop.name}
        </span>
      </span>
      <span className="mt-1 block font-mono text-[0.62rem] uppercase tracking-[0.12em] text-[var(--fg-faint)]">
        {stop.plateDomain}
      </span>
      <span className="mt-0.5 block text-[0.72rem] leading-snug text-[var(--fg-dim)]">
        {stop.plateCaption}
      </span>
    </a>
  );
}

function StopRow({
  stop,
  index,
  labels,
}: {
  stop: Stop;
  index: number;
  labels: { leak: string; build: string };
}) {
  const no = String(index + 1).padStart(2, "0");

  return (
    <li
      id={`stop-${no}`}
      className="grid scroll-mt-24 gap-6 border-b border-[var(--hairline)] py-10 md:grid-cols-12 md:gap-10"
    >
      <div className="md:col-span-3">
        <p className="font-mono text-[0.72rem] tabular-nums tracking-[0.18em] text-[var(--fg-faint)]">
          {no}
        </p>
        <p className="mt-1 font-display text-xl font-semibold tracking-tight">{stop.name}</p>
        <p className="mt-2 text-sm leading-relaxed text-[var(--fg-dim)]">{stop.line}</p>
      </div>

      <div className="md:col-span-9">
        <h2 className="font-display text-[clamp(1.45rem,2.4vw,1.95rem)] font-semibold leading-[1.15] tracking-[-0.015em] text-balance">
          {stop.q}
        </h2>

        <div className="mt-5 grid gap-5 sm:grid-cols-2">
          <div>
            <p className="font-mono text-[0.64rem] uppercase tracking-[0.16em] text-[var(--fg-faint)]">
              {labels.leak}
            </p>
            <p className="mt-2 text-[0.95rem] leading-relaxed text-[var(--fg-dim)]">{stop.leak}</p>
          </div>
          <div>
            <p className="font-mono text-[0.64rem] uppercase tracking-[0.16em] text-[var(--fg-faint)]">
              {labels.build}
            </p>
            <p className="mt-2 text-[0.95rem] leading-relaxed text-[var(--fg-dim)]">{stop.build}</p>
          </div>
        </div>

        <p className="mt-5 text-sm leading-relaxed text-[var(--fg-dim)]">
          <Link
            href={`/work/${stop.caseSlug}`}
            className="text-[var(--link)] underline-offset-4 hover:underline"
          >
            {stop.caseName}
          </Link>
          <span aria-hidden="true"> — </span>
          {stop.caseNote}
        </p>
      </div>
    </li>
  );
}

export default async function TourismPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);

  const t = await getTranslations("tourism");
  const active = locale as Locale;

  const [projects, settings, shots] = await Promise.all([
    getProjects(),
    api.settings.all().catch((error) => degrade(error, {} as Record<string, unknown>)),
    getWorkShots(),
  ]);

  const stops = t.raw("stops") as Stop[];
  const segments = t.raw("segments") as Segment[];
  const how = t.raw("how") as string[];
  const faq = t.raw("faq") as Faq[];

  const pageUrl = absoluteUrl(active, "/tourism-websites");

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
                { "@type": "ListItem", position: 2, name: t("eyebrow"), item: pageUrl },
              ],
            },
            {
              "@type": "Service",
              "@id": `${pageUrl}#service`,
              name: t("heading"),
              serviceType: t("eyebrow"),
              areaServed: { "@type": "Country", name: "Morocco" },
              availableLanguage: ["fr", "en"],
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

        <main className="mx-auto max-w-6xl px-6 py-14 sm:px-10 md:py-20">
          {/*
            The sheet is the page's opening: the title sits in it as its first
            frame, and the last frame is the way in, so there is no stack of
            eyebrow, heading, paragraph and button above the fold.
          */}
          <section aria-labelledby="sheet-title">
            <div className="-mx-6 flex snap-x snap-mandatory gap-4 overflow-x-auto px-6 pb-2 sm:mx-0 sm:grid sm:grid-cols-2 sm:overflow-visible sm:px-0 lg:grid-cols-3">
              <div className="flex w-[78vw] shrink-0 snap-start flex-col justify-between border border-[var(--hairline)] bg-white p-5 sm:col-span-2 sm:w-auto lg:col-span-1">
                <p className="font-mono text-[0.66rem] uppercase tracking-[0.18em] text-[var(--fg-faint)]">
                  {t("eyebrow")}
                </p>
                <h1
                  id="sheet-title"
                  className="mt-4 font-display text-[clamp(1.6rem,2.4vw,2rem)] font-semibold leading-[1.12] tracking-[-0.02em] text-balance"
                >
                  {t("heading")}
                </h1>
                <p className="mt-4 text-[0.9rem] leading-relaxed text-[var(--fg-dim)]">
                  {t("intro")}
                </p>
                <p className="mt-5 font-mono text-[0.62rem] uppercase tracking-[0.12em] text-[var(--fg-faint)]">
                  {t("sheetNote")}
                </p>
              </div>

              {stops.map((stop, index) => (
                <SheetFrame key={stop.name} plate={PLATES[index]} stop={stop} index={index} />
              ))}

              <div className="flex w-[78vw] shrink-0 snap-start flex-col border border-[var(--hairline)] bg-white p-5 sm:w-auto">
                <p className="font-display text-xl font-semibold leading-tight tracking-tight">
                  {t("cta")}
                </p>
                <p className="mt-3 text-[0.9rem] leading-relaxed text-[var(--fg-dim)]">
                  {t("sheetCtaNote")}
                </p>
                <Link
                  href="/contact"
                  className="mt-5 inline-flex items-center gap-2 text-sm text-[var(--link)] underline-offset-4 hover:underline"
                >
                  {t("sheetCtaLink")}
                  <span aria-hidden="true">→</span>
                </Link>
              </div>

              <div className="flex w-[78vw] shrink-0 snap-start flex-col justify-between border border-[var(--hairline)] bg-white p-5 sm:w-auto">
                <p className="font-mono text-[0.62rem] uppercase tracking-[0.14em] text-[var(--fg-faint)]">
                  {t("sheetFoot")}
                </p>
                <p className="mt-6 font-mono text-[0.62rem] uppercase tracking-[0.14em] text-[var(--fg-faint)]">
                  {t("sheetFootNote")}
                </p>
              </div>
            </div>
          </section>

          <ol id="stops" className="mt-10 scroll-mt-24 border-t border-[var(--hairline)]">
            {stops.map((stop, index) => (
              <StopRow
                key={stop.q}
                stop={stop}
                index={index}
                labels={{ leak: t("leakLabel"), build: t("buildLabel") }}
              />
            ))}
          </ol>

          <section className="mt-16">
            <div className="flex flex-wrap items-baseline justify-between gap-3">
              <h2 className="font-display text-2xl font-semibold tracking-tight">
                {t("segmentsHeading")}
              </h2>
              <p className="font-mono text-[0.72rem] uppercase tracking-[0.18em] text-[var(--fg-faint)]">
                {t("segmentsNote")}
              </p>
            </div>

            <ul className="mt-8 grid gap-x-10 gap-y-8 md:grid-cols-2 lg:grid-cols-4">
              {segments.map((segment) => (
                <li key={segment.title} className="border-t border-[var(--hairline)] pt-5">
                  <h3 className="font-display text-lg font-semibold tracking-tight">
                    {segment.title}
                  </h3>
                  <p className="mt-2 text-[0.95rem] leading-relaxed text-[var(--fg-dim)]">
                    {segment.note}
                  </p>
                  <Link
                    href={`/work/${segment.slug}`}
                    className="mt-3 inline-flex items-center gap-2 text-sm text-[var(--link)] underline-offset-4 hover:underline"
                  >
                    {segment.caseName}
                    <span aria-hidden="true">→</span>
                  </Link>
                </li>
              ))}
            </ul>

            <p className="mt-10 max-w-[62ch] leading-relaxed text-[var(--fg-dim)]">
              {t("marrakechLine")}{" "}
              <Link href="/marrakech" className="text-[var(--link)] underline-offset-4 hover:underline">
                {t("marrakechLink")} →
              </Link>
            </p>
          </section>

          {projects.length > 0 && (
            <>
              <div className="mt-16">
                <h2 className="border-t border-[var(--hairline)] pt-8 font-display text-2xl font-semibold tracking-tight">
                  {t("proofHeading")}
                </h2>
                <p className="mt-3 max-w-[56ch] text-[var(--fg-dim)]">{t("proofNote")}</p>
              </div>
              <WorkSection projects={projects} shots={shots} locale={active} variant="compact" />
            </>
          )}

          <section className="mt-20">
            <h2 className="border-t border-[var(--hairline)] pt-8 font-display text-2xl font-semibold tracking-tight">
              {t("howHeading")}
            </h2>
            <ol className="mt-8 grid gap-8 md:grid-cols-3">
              {how.map((step, i) => (
                <li key={step} className="flex flex-col gap-3">
                  <span className="font-mono text-[0.72rem] tabular-nums text-[var(--fg-faint)]">
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  <p className="leading-relaxed text-[var(--fg-dim)]">{step}</p>
                </li>
              ))}
            </ol>
            <Link
              href="/approach"
              className="mt-8 inline-flex items-center gap-2 text-sm text-[var(--link)] underline-offset-4 hover:underline"
            >
              {t("howLink")}
              <span aria-hidden="true">→</span>
            </Link>
          </section>

          <section className="mt-20">
            <h2 className="border-t border-[var(--hairline)] pt-8 font-display text-2xl font-semibold tracking-tight">
              {t("faqHeading")}
            </h2>
            <div className="mt-6 max-w-[70ch]">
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
