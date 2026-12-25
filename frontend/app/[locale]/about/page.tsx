import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";

import {
  Declarations,
  type Declaration,
} from "@/components/site/declarations";
import { ClosingBlock } from "@/components/site/footer";
import { Header } from "@/components/site/header";
import { Link } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";
import type { Locale, Project } from "@/lib/api/client";
import { api, t as pickLocale } from "@/lib/api/client";
import { pageAlternates, pageOpenGraph } from "@/lib/seo";
import { numbers, text } from "@/lib/settings";
import { degrade } from "@/lib/api/degrade";

/**
 * About, as a standard rather than a story.
 *
 * There is nobody on this page by instruction — no name, no team size, no
 * history. What is left once those are gone is the only thing that was ever
 * checkable anyway: what will not be done to a client's site, and what will.
 *
 * Refusals first. "We build fast sites" is what every studio says and nothing
 * anyone can be held to; "no monthly retainer" is a commitment that can be
 * broken, which is what makes it worth reading. The page is deliberately short
 * — padding it out would mean saying things that are not true.
 */

const REFUSE = ["templates", "builders", "retainers", "surprises"] as const;

/**
 * The newest site we can point at, for the closing route.
 *
 * The page argues a standard, and a standard is worth what a stranger can check
 * against it. A link to the work index would send the reader to a list to do
 * that work themselves; a link to one case sends them to a site they can open.
 * No client name here: names live on the work pages, not on this one.
 */
async function newestProject(): Promise<Project | null> {
  try {
    const projects = await api.projects.list();
    const ordered = [...projects].sort((a, b) =>
      (b.published_at ?? "").localeCompare(a.published_at ?? "")
    );
    return ordered[0] ?? null;
  } catch {
    return null;
  }
}
const PROMISE = ["scope", "price", "code", "accounts"] as const;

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
    title: t("aboutTitle"),
    description: t("aboutDescription"),
    alternates: pageAlternates(locale, "/about"),
    openGraph: pageOpenGraph(
      locale,
      "/about",
      `${t("aboutTitle")} · JalimX`,
      t("aboutDescription")
    ),
  };
}

export default async function AboutPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);

  const t = await getTranslations("about");
  const [settings, project] = await Promise.all([
    api.settings.all().catch((error) => degrade(error, {} as Record<string, unknown>)),
    newestProject(),
  ]);
  const active = locale as Locale;

  /*
   * Split on the sentence boundary rather than left to wrap. The heading is two
   * halves — what will not happen, and what will — and that is the shape of the
   * page underneath it, so the break is information rather than typesetting.
   */
  const [refuseLine, ...promiseRest] = t("heading").split(". ");
  const promiseLine = promiseRest.join(". ");

  const build = (
    group: "refuse" | "promise",
    keys: readonly string[],
  ): Declaration[] =>
    keys.map((key) => ({
      key,
      term: t(`${group}.${key}.term`),
      note: t(`${group}.${key}.note`),
    }));

  return (
    <>
      <div className="surface-light">
        <Header />

        <main className="mx-auto max-w-6xl px-6 py-16 sm:px-10 md:py-24">
          <header>
            <p className="font-mono text-[0.72rem] uppercase tracking-[0.18em] text-[var(--fg-faint)]">
              {t("title")}
            </p>
            {/* The measure belongs on the heading, not the header: `ch` resolves
                against the element's own font size, and on the wrapper that is
                the body size — which broke this across six lines. */}
            <h1 className="mt-6 max-w-[22ch] font-display text-[clamp(2.2rem,5vw,3.4rem)] font-semibold leading-[1.04] tracking-[-0.02em]">
              <span className="block">{refuseLine}.</span>
              {promiseLine && (
                <span className="block text-[var(--link)]">{promiseLine}</span>
              )}
            </h1>
          </header>

          <p className="mt-8 max-w-[56ch] text-lg leading-relaxed text-[var(--fg-dim)]">
            {t("intro")}
          </p>

          {/* ---- what will not happen ---- */}
          <section className="mt-20 md:mt-24">
            <h2 className="border-t border-[var(--hairline)] pt-8 font-mono text-[0.72rem] uppercase tracking-[0.18em] text-signal">
              {t("refuseHeading")}
            </h2>

            <div className="mt-10">
              <Declarations items={build("refuse", REFUSE)} mode="strike" />
            </div>
          </section>

          {/* ---- what will ---- */}
          <section className="mt-16 md:mt-20">
            <h2 className="border-t border-[var(--hairline)] pt-8 font-mono text-[0.72rem] uppercase tracking-[0.18em] text-[var(--link)]">
              {t("promiseHeading")}
            </h2>

            <div className="mt-10">
              <Declarations items={build("promise", PROMISE)} mode="mark" />
            </div>
          </section>

          {/* ---- the evidence route ----
              The page makes a claim about how a site should be built. This is
              where the reader gets to check it, on a site they can open,
              rather than on our word. */}
          <section className="mt-24 border-t border-[var(--hairline)] pt-10">
            <div className="grid gap-10 md:grid-cols-[minmax(0,1fr)_minmax(0,22rem)] md:gap-16">
              <div className="max-w-[52ch]">
                <h2 className="font-display text-2xl font-semibold tracking-tight">
                  {t("proofHeading")}
                </h2>
                <p className="mt-4 leading-relaxed text-[var(--fg-dim)]">
                  {t("proofBody")}
                </p>

                <p className="mt-6 text-sm leading-relaxed text-[var(--fg-faint)]">
                  {t("studioLine")}
                </p>
              </div>

              <div className="flex flex-col gap-6">
                {project ? (
                  <Link
                    href={`/work/${project.slug}`}
                    className="group block rounded-lg border border-[var(--hairline)] bg-[var(--panel)] p-6 transition-colors hover:border-[var(--fg-faint)]"
                  >
                    <span className="font-mono text-[0.62rem] uppercase tracking-[0.14em] text-[var(--fg-faint)]">
                      {t("proofCase")}
                      {project.year ? ` · ${project.year}` : ""}
                    </span>
                    <span className="mt-3 block font-display text-xl font-semibold leading-tight tracking-tight group-hover:text-[var(--link)]">
                      {pickLocale(project.title, active)}
                    </span>
                    <span className="mt-2 block text-sm leading-relaxed text-[var(--fg-dim)]">
                      {pickLocale(project.summary, active)}
                    </span>
                    <span className="mt-4 inline-flex items-center gap-2 text-sm text-[var(--link)] underline-offset-4 group-hover:underline">
                      {t("proofCaseLink")}
                      <span aria-hidden="true">→</span>
                    </span>
                  </Link>
                ) : (
                  <Link
                    href="/work"
                    className="text-sm text-[var(--link)] underline-offset-4 hover:underline"
                  >
                    {t("proofAllLink")} →
                  </Link>
                )}

                <div className="border-t border-[var(--hairline)] pt-5">
                  <h3 className="font-display text-base font-semibold tracking-tight">
                    {t("deeperHeading")}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-[var(--fg-dim)]">
                    {t("deeperBody")}
                  </p>
                  <Link
                    href="/approach"
                    className="group mt-3 inline-flex items-center gap-2 text-sm text-[var(--link)] underline-offset-4 hover:underline"
                  >
                    {t("deeperLink")}
                    <span
                      aria-hidden="true"
                      className="transition-transform duration-200 group-hover:translate-x-1"
                    >
                      →
                    </span>
                  </Link>
                </div>
              </div>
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
