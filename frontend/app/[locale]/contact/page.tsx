import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";

import { PlottedHeadline } from "@/components/motion/plotted-headline";
import { ContactForm } from "@/components/site/contact-form";
import { DirectLines, directLines } from "@/components/site/direct-lines";
import { ScopeSpecimen } from "@/components/site/scope-specimen";
import { ClosingBlock } from "@/components/site/footer";
import { Header } from "@/components/site/header";
import { routing } from "@/i18n/routing";
import type { Locale, Service } from "@/lib/api/client";
import { api } from "@/lib/api/client";
import { pageAlternates, pageOpenGraph } from "@/lib/seo";
import { numbers, text } from "@/lib/settings";
import { degrade } from "@/lib/api/degrade";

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
    title: t("contactTitle"),
    description: t("contactDescription"),
    alternates: pageAlternates(locale, "/contact"),
    openGraph: pageOpenGraph(
      locale,
      "/contact",
      `${t("contactTitle")} · JalimX`,
      t("contactDescription")
    ),
  };
}

async function getServices(): Promise<Service[]> {
  try {
    return await api.services.list();
  } catch (error) {
    return degrade(error, []);
  }
}

export default async function ContactPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);

  const t = await getTranslations("contact");
  const active = locale as Locale;

  const [services, settings] = await Promise.all([
    getServices(),
    api.settings.all().catch((error) => degrade(error, {} as Record<string, unknown>)),
  ]);

  const email = text(settings, "contact_email");
  const phone = text(settings, "contact_phone");
  const whatsapp = numbers(settings, "contact_whatsapp");
  const location = text(settings, "contact_location");

  /*
   * The reply is the promise above the form, so the list below it starts after
   * the reply: a call, then a scope. Numbering it from the promise would print
   * the same sentence twice on one screen and put a hole in the count.
   */
  const steps = [t("next2"), t("next3")];

  const lines = directLines({
    email,
    phone,
    whatsapp,
    labels: {
      call: t("channelCall"),
      callNote: t("channelCallNote"),
      whatsapp: t("channelWhatsapp"),
      whatsappNote: t("channelWhatsappNote"),
      email: t("channelEmail"),
      emailNote: t("channelEmailNote"),
      callAlsoWhatsapp: t("channelCallAlsoWhatsapp"),
    },
  });

  const specimen = {
    title: t("specimenTitle"),
    rows: [t("specimen1"), t("specimen2"), t("specimen3"), t("specimen4")],
    note: t("specimenNote"),
  };

  /*
   * Broken at the width the headline actually wants rather than left to wrap,
   * because the pen writes one line at a time and needs to know where each one
   * ends.
   */
  const headingLines = t("heading").split(" ").reduce<string[]>((lines, word) => {
    const last = lines[lines.length - 1];
    if (last && (last + " " + word).length <= 20) {
      lines[lines.length - 1] = last + " " + word;
    } else {
      lines.push(word);
    }
    return lines;
  }, []);

  return (
    <>
      <div className="surface-light">
        <Header />

        <main className="mx-auto max-w-6xl px-6 py-16 sm:px-10 md:py-24">
          <header className="max-w-[54ch]">
            {/* The pen writes it, the same as the sheet on /approach. The
                form's own rules were too quiet to carry the page on their
                own, and this line is the one worth arriving on. */}
            <PlottedHeadline
              className="font-display text-[clamp(2.4rem,5.5vw,3.8rem)] font-semibold leading-[1.02] tracking-[-0.02em]"
              lines={headingLines}
              delay={0.25}
            />

            <p className="mt-7 text-lg leading-relaxed text-[var(--fg-dim)]">
              {t("intro")}
            </p>

            {/* The promise sits above the form rather than in the margin
                beside it: it is the answer to the question that decides
                whether anyone fills the form at all. */}
            <p className="mt-8 flex items-baseline gap-3 font-display text-lg font-semibold tracking-tight">
              <span
                aria-hidden="true"
                className="inline-block h-2 w-2 shrink-0 rounded-full bg-[var(--link)]"
              />
              {t("next1")}
            </p>
          </header>

          <div className="mt-14 grid gap-14 lg:grid-cols-[1fr_minmax(0,36%)] lg:gap-20">
            <div>
              {/* The numbers before the fields: someone who would rather call
                  should not have to scroll past a form to find out that they
                  can. */}
              {lines.length > 0 && (
                <DirectLines lines={lines} />
              )}

              <div className="mt-12">
                <ContactForm services={services} locale={active} email={email} />
              </div>
            </div>

            <aside className="flex flex-col gap-10 lg:sticky lg:top-28 lg:self-start lg:pt-4">
              <div>
                <h2 className="font-mono text-[0.68rem] uppercase tracking-[0.14em] text-[var(--fg-faint)]">
                  {t("nextHeading")}
                </h2>
                <ol className="mt-5 flex flex-col gap-4">
                  {steps.map((step, i) => (
                    <li
                      key={step}
                      className="flex gap-3 text-sm text-[var(--fg-dim)]"
                    >
                      <span className="font-mono text-[var(--link)]">
                        {String(i + 1).padStart(2, "0")}
                      </span>
                      <span>{step}</span>
                    </li>
                  ))}
                </ol>
              </div>

              {/* The third step, shown: the document the call ends in. */}
              <ScopeSpecimen {...specimen} />

              <div>
                <h2 className="font-mono text-[0.68rem] uppercase tracking-[0.14em] text-[var(--fg-faint)]">
                  {t("costHeading")}
                </h2>
                <p className="mt-5 max-w-[34ch] text-sm leading-relaxed text-[var(--fg-dim)]">
                  {t("costBody")}
                </p>
              </div>

            </aside>
          </div>
        </main>
      </div>

      <ClosingBlock
        email={email}
        phone={phone}
        whatsapp={whatsapp}
        location={location}
        showCta={false}
      />
    </>
  );
}
