import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";

import { ClosingBlock } from "@/components/site/footer";
import { Header } from "@/components/site/header";
import { JsonLd } from "@/components/site/json-ld";
import { Link } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";
import type { Locale } from "@/lib/api/client";
import { api } from "@/lib/api/client";
import { degrade } from "@/lib/api/degrade";
import { absoluteUrl, pageAlternates, pageOpenGraph, SITE_NAME } from "@/lib/seo";
import { SERVICE_SLUGS, servicePath } from "@/lib/services";

const SHOW_PLACEHOLDERS = process.env.VERCEL_ENV !== "production";
import { numbers, text } from "@/lib/settings";

/**
 * The services index, laid out as a spec index: a selector strip, a sticky
 * index rail, one panel per service, then how the four compound.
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
          <div className="mx-auto max-w-6xl px-6 pb-10 pt-16 sm:px-10 md:pt-24">
            <p className="font-mono text-[0.72rem] uppercase tracking-[0.18em] text-[var(--signal-ink)]">
              {t("eyebrow")}
            </p>
            <h1 className="mt-4 max-w-[12ch] font-display text-[clamp(2.8rem,8vw,5.75rem)] font-semibold leading-[0.95] tracking-[-0.03em]">
              {t("heading1")} <span className="text-[var(--link)]">{t("heading2")}</span>
            </h1>
            <p className="mt-7 max-w-[52ch] text-lg text-[var(--fg-dim)]">{t("intro")}</p>

            <nav
              aria-label={t("onPage")}
              className="mt-14 grid overflow-hidden rounded-[6px] border border-[var(--fg)] sm:grid-cols-2 lg:grid-cols-4"
            >
              {SERVICE_SLUGS.map((slug, i) => (
                <a
                  key={slug}
                  href={`#${slug}`}
                  className={`flex min-h-[8rem] flex-col justify-between gap-6 border-[var(--fg)] p-5 transition-colors hover:bg-[color-mix(in_oklab,var(--color-jx)_8%,transparent)] sm:border-r lg:last:border-r-0 ${i === 0 ? "bg-[var(--color-jx)] text-white hover:bg-[var(--color-jx)]" : ""} border-b sm:border-b-0`}
                >
                  <span className="font-mono text-[0.68rem] uppercase tracking-[0.14em] opacity-70">
                    {String(i + 1).padStart(2, "0")} · {t(`codes.${slug}`)}
                  </span>
                  <span className="font-display text-2xl font-semibold tracking-tight">
                    {t(`names.${slug}`)}
                  </span>
                </a>
              ))}
            </nav>
          </div>

          <div className="mx-auto grid max-w-6xl gap-10 px-6 pb-16 sm:px-10 lg:grid-cols-[13rem_1fr] lg:gap-16">
            <aside className="hidden lg:block">
              <div className="sticky top-24 border-l-2 border-[var(--hairline)]">
                <p className="px-4 pb-3 font-mono text-[0.66rem] uppercase tracking-[0.16em] text-[var(--fg-faint)]">
                  {t("onPage")}
                </p>
                {SERVICE_SLUGS.map((slug, i) => (
                  <a
                    key={slug}
                    href={`#${slug}`}
                    className="-ml-0.5 block border-l-2 border-transparent px-4 py-2 text-sm text-[var(--fg-dim)] hover:border-[var(--signal-ink)] hover:text-[var(--fg)]"
                  >
                    {String(i + 1).padStart(2, "0")} {t(`names.${slug}`)}
                  </a>
                ))}
              </div>
            </aside>

            <div>
              {SERVICE_SLUGS.map((slug, i) => {
                const secondTitle = t(`lists.${slug}.secondTitle`) as "how" | "fit";
                const includes = t.raw(`lists.${slug}.includes`) as string[];
                const second = t.raw(`lists.${slug}.second`) as string[];
                return (
                  <section
                    key={slug}
                    id={slug}
                    className="scroll-mt-24 border-t border-[var(--fg)] py-14 first:border-t-0 first:pt-2 md:py-20"
                  >
                    <div className="flex items-start justify-between gap-6">
                      <div>
                        <p className="font-mono text-[0.68rem] uppercase tracking-[0.16em] text-[var(--link)]">
                          {t(`codes.${slug}`)}
                        </p>
                        <h2 className="mt-2 font-display text-[clamp(2.2rem,5vw,3rem)] font-semibold leading-none tracking-[-0.02em]">
                          {t(`names.${slug}`)}
                        </h2>
                        <p className="mt-5 max-w-[48ch] text-xl text-[var(--fg-dim)]">
                          {t(`leads.${slug}`)}
                        </p>
                      </div>
                      <span
                        aria-hidden="true"
                        className="hidden select-none font-display text-[7rem] font-bold leading-[0.8] text-transparent opacity-50 [-webkit-text-stroke:1.5px_var(--color-jx)] md:block"
                      >
                        {String(i + 1).padStart(2, "0")}
                      </span>
                    </div>

                    <div className="mt-10 grid gap-6 md:grid-cols-2">
                      {[
                        { title: t("includes"), items: includes },
                        { title: t(secondTitle), items: second },
                      ].map((box) => (
                        <div
                          key={box.title}
                          className="rounded-[6px] border border-[var(--hairline)] bg-white p-6"
                        >
                          <h3 className="font-mono text-[0.68rem] uppercase tracking-[0.14em] text-[var(--link)]">
                            {box.title}
                          </h3>
                          <ul className="mt-3">
                            {box.items.map((item) => (
                              <li
                                key={item}
                                className="flex gap-3 border-t border-[var(--hairline)] py-2.5 text-[0.95rem] first:border-t-0"
                              >
                                <span aria-hidden="true" className="font-semibold text-[var(--color-signal,#e8823a)]">+</span>
                                {item}
                              </li>
                            ))}
                          </ul>
                        </div>
                      ))}
                    </div>

                    {i === 0 && (
                      <dl className="mt-6 grid grid-cols-2 overflow-hidden rounded-[6px] border border-[var(--fg)] bg-white sm:grid-cols-3">
                        <div className="border-r border-[var(--fg)] p-5">
                          <dt className="font-mono text-[0.66rem] uppercase tracking-[0.14em] text-[var(--fg-dim)]">{t("quote")}</dt>
                          <dd className="mt-1 font-display text-xl font-semibold">{t("fixed")}</dd>
                        </div>
                        {SHOW_PLACEHOLDERS && (
                          <div className="border-r border-[var(--fg)] p-5">
                            <dt className="font-mono text-[0.66rem] uppercase tracking-[0.14em] text-[var(--fg-dim)]">{t("draft")}</dt>
                            <dd className="mt-1 font-display text-xl font-semibold">
                              {t("nine")}{" "}
                              <span className="inline-block rounded-[3px] border border-dashed border-[var(--signal-ink)] px-1.5 py-0.5 align-middle font-mono text-[0.58rem] uppercase tracking-[0.14em] text-[var(--signal-ink)]">
                                {t("example")}
                              </span>
                            </dd>
                          </div>
                        )}
                        <div className="p-5">
                          <dt className="font-mono text-[0.66rem] uppercase tracking-[0.14em] text-[var(--fg-dim)]">{t("contact")}</dt>
                          <dd className="mt-1 font-display text-xl font-semibold">{t("onePerson")}</dd>
                        </div>
                      </dl>
                    )}

                    <div className="mt-8 flex flex-wrap items-center gap-x-7 gap-y-4">
                      <Link href="/contact" className="cta">
                        {t("request")}
                      </Link>
                      <Link
                        href={servicePath(slug)}
                        className="font-mono text-[0.7rem] uppercase tracking-[0.12em] text-[var(--link)] underline-offset-4 hover:underline"
                      >
                        {t("see")} →
                      </Link>
                    </div>
                  </section>
                );
              })}
            </div>
          </div>

          <section className="border-y border-[var(--hairline)] bg-[color-mix(in_oklab,var(--color-jx)_8%,var(--color-paper,#f5f6f5))] py-20">
            <div className="mx-auto max-w-6xl px-6 sm:px-10">
              <p className="font-mono text-[0.7rem] uppercase tracking-[0.16em] text-[var(--signal-ink)]">
                {t("chain.eyebrow")}
              </p>
              <h2 className="mt-3 max-w-[20ch] font-display text-[clamp(1.9rem,4vw,2.75rem)] font-semibold leading-[1.05] tracking-[-0.02em] text-balance">
                {t("chain.heading")}
              </h2>
              <ol className="relative mt-12 grid gap-10 sm:grid-cols-2 lg:grid-cols-4 lg:gap-0">
                <span
                  aria-hidden="true"
                  className="absolute left-[12%] right-[12%] top-[27px] hidden border-t-2 border-dashed border-[var(--signal-ink)] lg:block"
                />
                {chain.map((key, i) => (
                  <li key={key} className="relative flex flex-col items-center gap-3 px-3 text-center">
                    <span
                      className={`grid h-[54px] w-[54px] place-items-center rounded-full border-2 font-mono text-sm font-semibold ${i === 0 ? "border-[var(--color-jx)] bg-[var(--color-jx)] text-white" : "border-[var(--fg)] bg-white"}`}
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
