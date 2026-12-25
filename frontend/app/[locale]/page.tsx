import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";

import { ClosingBlock } from "@/components/site/footer";
import { Header } from "@/components/site/header";
import { HomeDoors } from "@/components/site/home-doors";
import { HomeMotion } from "@/components/site/home-motion";
import { ClientStrip } from "@/components/site/client-strip";
import { ProcessSection } from "@/components/site/process-section";
import {
  BomSection,
  LayersSheet,
  RegisterSection,
  StampSection,
} from "@/components/site/blueprint-home";
import { routing } from "@/i18n/routing";
import type {
  Locale,
  Project,
  Service,
  Testimonial,
  Translated,
} from "@/lib/api/client";
import { api, t as tr } from "@/lib/api/client";
import { getWorkShots } from "@/lib/work-shots";
import { pageAlternates, pageOpenGraph } from "@/lib/seo";
import { numbers, pick, text } from "@/lib/settings";
import { degrade } from "@/lib/api/degrade";

/**
 * Section order follows the questions a business owner actually asks, in the
 * order they ask them: what is this → what do you do → is it real → how does it
 * go → let's talk.
 *
 * Work sits after services on purpose. A portfolio means nothing until you know
 * what you are looking at.
 */

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

/*
 * The title and description come from the layout (the homepage is the page that
 * takes its defaults); what the homepage adds is its own address.
 */
export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "seo" });

  return {
    alternates: pageAlternates(locale, "/"),
    openGraph: pageOpenGraph(locale, "/", t("homeTitle"), t("homeDescription")),
  };
}

const FALLBACK = {
  headline: { en: "Made, not assembled", fr: "Conçu, pas assemblé" },
  body: {
    en: "We build websites from an empty file — no templates, no page builders.",
    fr: "Nous construisons des sites à partir d'un fichier vide — sans gabarit ni page builder.",
  },
} satisfies Record<string, Translated>;

/*
 * Every fetch is tag-cached, never `no-store`: one uncached call would opt the
 * whole route into dynamic rendering and cost us the static build. Each is
 * wrapped separately so a backend hiccup degrades one section rather than
 * blanking the page.
 */
async function getSettings(): Promise<Record<string, unknown>> {
  try {
    return await api.settings.all();
  } catch (error) {
    return degrade(error, {} as Record<string, unknown>);
  }
}

async function getServices(): Promise<Service[]> {
  try {
    return await api.services.list();
  } catch (error) {
    return degrade(error, []);
  }
}

async function getProjects(): Promise<Project[]> {
  try {
    return await api.projects.list();
  } catch (error) {
    return degrade(error, []);
  }
}

async function getTestimonials(): Promise<Testimonial[]> {
  try {
    return await api.testimonials.list();
  } catch (error) {
    return degrade(error, []);
  }
}

export default async function Home({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);

  const doors = await getTranslations("homeDoors");
  const nav = await getTranslations("nav");

  const [settings, services, published, testimonials, shots] = await Promise.all([
    getSettings(),
    getServices(),
    getProjects(),
    getTestimonials(),
    getWorkShots(),
  ]);

  const active = locale as Locale;
  // One request serves both: the strip lists every published case study, the
  // work section only the ones marked for the homepage.
  const featured = published.filter((p) => p.is_featured);

  return (
    <>
      <div className="surface-light">
        <Header />
        <main>
          <HomeDoors
            heading={doors("heading")}
            foot={doors("foot")}
            cta={nav("cta")}
            doorOne={{
              kicker: doors("doorOneKicker"),
              title: doors("doorOneTitle"),
              note: doors("doorOneNote"),
              cta: doors("doorOneCta"),
            }}
            doorTwo={{
              kicker: doors("doorTwoKicker"),
              title: doors("doorTwoTitle"),
              cta: doors("doorTwoCta"),
            }}
            items={[
              { ref: "JX-W01", name: doors("items.web") },
              { ref: "JX-B02", name: doors("items.brand") },
              { ref: "JX-C03", name: doors("items.content") },
              { ref: "JX-S04", name: doors("items.seo") },
            ]}
          />
          <div className="mx-auto max-w-6xl px-6 pb-24 pt-20 sm:px-10 md:pb-28">
            <ClientStrip projects={published} />
          </div>
          <HomeMotion />
          <LayersSheet />
          <BomSection services={services} locale={active} />
          <RegisterSection projects={featured} shots={shots} locale={active} />
          <ProcessSection />
          <StampSection testimonials={testimonials} locale={active} />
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
