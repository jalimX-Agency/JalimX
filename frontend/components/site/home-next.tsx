import { Link } from "@/i18n/navigation";
import { getTranslations } from "next-intl/server";

import { POSTS } from "@/lib/blog";

/**
 * The page's one call to action inside the body.
 *
 * It sits after the work register, where a visitor has seen what we make, how
 * it is made and what a finished one looks like, and before the process, so
 * the next step is one click from the proof instead of a scroll past the
 * terms. It also carries the journal, which is the only proof on the site that
 * was measured rather than described.
 */
export async function HomeNext() {
  const t = await getTranslations("bp");
  const nav = await getTranslations("nav");

  return (
    <section className="mx-auto max-w-6xl px-6 pb-24 sm:px-10 md:pb-32">
      <div className="border-y border-[var(--hairline)] py-10 md:py-12">
        <div className="flex flex-col gap-8 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="font-mono text-[0.68rem] uppercase tracking-[0.18em] text-[var(--signal-ink)]">
              {t("next.label")}
            </p>
            <h2 className="mt-3 max-w-[26ch] font-display text-[clamp(1.5rem,3vw,2.25rem)] font-semibold leading-[1.08] tracking-[-0.02em] text-balance">
              {t("next.heading")}
            </h2>
            <p className="mt-4 max-w-[46ch] text-sm leading-relaxed text-[var(--fg-dim)]">
              {t("next.body")}
            </p>
          </div>
          <div className="flex flex-col gap-3 md:items-end">
            <Link href="/contact" className="cta w-fit">
              {nav("cta")}
            </Link>
            <Link
              href="/blog"
              className="font-mono text-[0.72rem] uppercase tracking-[0.12em] text-[var(--link)] underline-offset-4 hover:underline"
            >
              {t("next.journal", { count: POSTS.length })} →
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
