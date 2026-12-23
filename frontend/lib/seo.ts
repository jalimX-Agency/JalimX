import type { Metadata } from "next";

import { routing } from "@/i18n/routing";

/**
 * The one address this site answers to.
 *
 * The host serves www.jalimx.com and redirects the bare domain to it, so every
 * address the site announces about itself — canonical, hreflang, sitemap,
 * robots — has to be the www one. Announcing jalimx.com while the server sends
 * visitors to www told Google two things at once: each page claimed to live at
 * an address that redirected away from it, and the same page was indexed under
 * both hosts with its signals split between them.
 *
 * If the redirect ever points the other way, this is the only line to change.
 */
export const SITE_URL = "https://www.jalimx.com";

export const SITE_NAME = "JalimX";

/**
 * What a search result actually shows: about 60 characters of a title and 160
 * of a description. Past that Google cuts the line itself, so a page that
 * writes 300 characters is writing for nobody.
 */
const TITLE_MAX = 60;
const DESCRIPTION_MAX = 160;

/**
 * Cut on a word boundary, and end where a reader would: at the end of a
 * sentence, else at a dash or colon, else at the last whole word. No ellipsis:
 * it costs three characters and buys nothing in a result.
 */
function cut(text: string, limit: number): string {
  const clean = text.replace(/\s+/g, " ").trim();

  if (clean.length <= limit) return clean;

  const slice = clean.slice(0, limit + 1);
  const sentence = slice.lastIndexOf(". ");

  if (sentence >= limit * 0.55) return slice.slice(0, sentence + 1);

  const clause = Math.max(
    slice.lastIndexOf(" — "),
    slice.lastIndexOf(": "),
    slice.lastIndexOf("; "),
    slice.lastIndexOf(", ")
  );

  if (clause >= limit * 0.6) return slice.slice(0, clause);

  const space = slice.lastIndexOf(" ");

  const words = (space > 0 ? slice.slice(0, space) : clean.slice(0, limit)).split(" ");

  // A cut that stops on "that" or "de" reads like a mistake, so trailing
  // joining words go with it.
  while (words.length > 1 && JOINERS.has(words[words.length - 1].toLowerCase().replace(/[,;:—–-]+$/, ""))) {
    words.pop();
  }

  return words.join(" ").replace(/[,;:—–-]+$/, "");
}

/** Words a title or a sentence must not end on. */
const JOINERS = new Set([
  "a", "an", "and", "as", "at", "but", "by", "for", "from", "in", "into", "of", "on", "or", "the", "to", "with",
  "au", "aux", "avec", "ce", "ces", "ceux", "comme", "dans", "de", "des", "du", "en", "et", "la", "le", "les",
  "ni", "nos", "notre", "ou", "par", "pas", "pour", "qui", "que", "sans", "ses", "son", "sur", "un", "une", "vos", "votre",
]);

/** A title that still fits once the " · JalimX" suffix the layout adds is counted. */
export function fitTitle(title: string): string {
  return cut(title, TITLE_MAX - ` · ${SITE_NAME}`.length);
}

/**
 * A case study's title: the client's name, then as much of the tagline as fits.
 *
 * The tagline is written for the page and can run long, and cutting it mid
 * phrase reads like a mistake ("... a tour catalogue that takes"). So it is
 * used whole when it fits, reduced to its first clause when it has one, and
 * dropped in favour of the client's name when it does not.
 */
export function caseStudyTitle(name: string, tagline: string): string {
  const limit = TITLE_MAX - ` · ${SITE_NAME}`.length;
  const full = tagline.toLowerCase() === name.toLowerCase() ? name : `${name} — ${tagline}`;

  if (full.length <= limit) return full;

  const head = tagline.split(/[,;:—]/)[0].trim();

  if (head && head !== tagline && head.toLowerCase() !== name.toLowerCase()) {
    const clause = `${name} — ${head}`;

    if (clause.length <= limit) return clause;
  }

  // No clause to stop at. Cutting the tagline anywhere here leaves a fragment
  // that reads like a mistake ("... a tour catalogue that takes"), so the
  // client's name stands alone until the dashboard tagline is shortened.
  return name;
}

/** A meta description inside the length a search result shows. */
export function fitDescription(description: string): string {
  return cut(description, DESCRIPTION_MAX);
}

/**
 * A path as it is served in a locale: English at the root, French under /fr.
 * "/" is "/" in English and "/fr" in French, never "/fr/".
 */
export function localePath(locale: string, path: string): string {
  const clean = path === "/" ? "" : path;

  return locale === routing.defaultLocale ? clean || "/" : `/${locale}${clean}`;
}

/** The full address of a page, for places that need one (JSON-LD, sitemap). */
export function absoluteUrl(locale: string, path: string): string {
  const local = localePath(locale, path);

  return local === "/" ? SITE_URL : `${SITE_URL}${local}`;
}

/**
 * Canonical and language alternates for a page.
 *
 * Every page declares itself: a page with no canonical leaves Google to pick
 * one, and it picks by guessing between the www and bare address, the trailing
 * slash and the `/en` variant. `x-default` is English, the version a visitor
 * gets when nothing says otherwise.
 */
export function pageAlternates(
  locale: string,
  path: string
): NonNullable<Metadata["alternates"]> {
  return {
    canonical: localePath(locale, path),
    languages: {
      en: localePath("en", path),
      fr: localePath("fr", path),
      "x-default": localePath("en", path),
    },
  };
}

/**
 * The default card for a shared link, one per language (see lib/og-card).
 * Written out in full: it has to be a real, absolute address that the page
 * names itself, not one the framework works out from whichever host it ran on.
 */
export function ogImage(locale: string) {
  const code = locale === "fr" ? "fr" : "en";

  return {
    url: `${SITE_URL}/og-${code}.png`,
    width: 1200,
    height: 630,
    alt: SITE_NAME,
  };
}

/** What a shared link says, with the site name and the page's own address. */
export function pageOpenGraph(
  locale: string,
  path: string,
  title: string,
  description: string
): NonNullable<Metadata["openGraph"]> {
  return {
    type: "website",
    siteName: SITE_NAME,
    locale: locale === "fr" ? "fr_FR" : "en_GB",
    url: localePath(locale, path),
    title,
    description,
    images: [ogImage(locale)],
  };
}
