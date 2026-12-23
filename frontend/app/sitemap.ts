import type { MetadataRoute } from "next";

import { routing } from "@/i18n/routing";
import { api } from "@/lib/api/client";
import { absoluteUrl } from "@/lib/seo";
import { degrade } from "@/lib/api/degrade";
import { POSTS } from "@/lib/blog";
import { SERVICE_SLUGS, servicePath } from "@/lib/services";

/**
 * Every route in every locale, with the alternates declared.
 *
 * `alternates.languages` is what tells a search engine that /work and /fr/work
 * are the same page in two languages rather than two pages competing for the
 * same terms — the mistake that quietly halves a bilingual site's ranking.
 *
 * Built from the API rather than a hand-kept list so a project published from
 * the dashboard appears here without anyone remembering to add it.
 *
 * The addresses are the ones the site really serves (see lib/seo): a sitemap
 * listing addresses that redirect elsewhere is a list of pages Google is told
 * to index and then sent away from.
 */

/**
 * One entry per language version of a page. Google asks that every version is
 * listed on its own, each carrying the full set of alternates including itself,
 * and an x-default for visitors no language fits. Listing only the English
 * address (and the French one only as an alternate) leaves the /fr pages out
 * of the list of addresses the site offers for crawling.
 */
function entry(
  path: string,
  options: Partial<MetadataRoute.Sitemap[number]> = {}
): MetadataRoute.Sitemap {
  const languages: Record<string, string> = Object.fromEntries(
    routing.locales.map((locale) => [locale, absoluteUrl(locale, path)])
  );
  languages["x-default"] = absoluteUrl(routing.defaultLocale, path);

  return routing.locales.map((locale) => ({
    url: absoluteUrl(locale, path),
    alternates: { languages },
    ...options,
  }));
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const fixed: MetadataRoute.Sitemap = [
    ...entry("/", { changeFrequency: "monthly", priority: 1 }),
    ...entry("/work", { changeFrequency: "monthly", priority: 0.9 }),
    ...entry("/approach", { changeFrequency: "yearly", priority: 0.8 }),
    ...entry("/about", { changeFrequency: "yearly", priority: 0.6 }),
    ...entry("/contact", { changeFrequency: "yearly", priority: 0.7 }),
    ...entry("/tourism-websites", { changeFrequency: "monthly", priority: 0.9 }),
    ...entry("/marrakech", { changeFrequency: "monthly", priority: 0.9 }),
    ...entry("/services", { changeFrequency: "monthly", priority: 0.8 }),
    ...SERVICE_SLUGS.flatMap((slug) =>
      entry(servicePath(slug), { changeFrequency: "monthly", priority: 0.8 })
    ),
    ...entry("/blog", { changeFrequency: "monthly", priority: 0.7 }),
    ...POSTS.flatMap((post) =>
      entry(`/blog/${post.slug}`, { lastModified: new Date(post.published), changeFrequency: "yearly", priority: 0.7 })
    ),
    ...entry("/privacy", { changeFrequency: "yearly", priority: 0.3 }),
  ];

  try {
    const projects = await api.projects.list();

    return [
      ...fixed,
      ...projects.flatMap((project) =>
        entry(`/work/${project.slug}`, {
          // When it last changed, so an edit tells search engines to look again.
          lastModified: project.updated_at
            ? new Date(project.updated_at)
            : project.published_at
              ? new Date(project.published_at)
              : undefined,
          changeFrequency: "yearly",
          priority: 0.7,
        })
      ),
    ];
  } catch (error) {
    // A sitemap missing the case studies still beats a build failure; at
    // runtime the last good one is kept instead.
    return degrade(error, fixed);
  }
}
