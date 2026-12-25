import Image from "next/image";

import { Link } from "@/i18n/navigation";

/**
 * The homepage opens on a choice, not on a claim.
 *
 * Most people arriving here are one of two kinds of business: one that sells a
 * place, a stay or a day out, or one that sells anything else. The first has a
 * page of its own built around the guest's path; the second has the four
 * services. Putting the choice in the first screen takes a visitor from "who
 * are these people" to the page written for them in one click, and it does it
 * without the eyebrow, heading, paragraph and button that open every other
 * page on the site.
 *
 * The tourism door carries a real screen from a live client site; the other
 * door carries the list, because there is no photograph that honestly stands
 * for "everything else". Nothing here is a stock image or a mockup.
 */

type Item = { ref: string; name: string };

type Props = {
  heading: string;
  foot: string;
  cta: string;
  doorOne: { kicker: string; title: string; note: string; cta: string };
  doorTwo: { kicker: string; title: string; cta: string };
  items: Item[];
};

export function HomeDoors({ heading, foot, cta, doorOne, doorTwo, items }: Props) {
  return (
    <section className="mx-auto max-w-6xl px-6 pb-16 pt-10 sm:px-10 md:pb-20 md:pt-14">
      <h1 className="max-w-[30ch] font-display text-[clamp(1.7rem,2.8vw,2.35rem)] font-semibold leading-[1.12] tracking-[-0.02em] text-balance">
        {heading}
      </h1>

      <div className="mt-8 grid gap-4 md:grid-cols-2">
        <Link
          href="/tourism-websites"
          className="group relative flex min-h-[24rem] flex-col justify-end overflow-hidden border border-[var(--hairline)] p-6 text-white"
        >
          <Image
            src="/work/globale-explore-tours-desktop.jpg"
            alt=""
            fill
            sizes="(min-width: 768px) 50vw, 100vw"
            className="object-cover object-top transition-transform duration-700 group-hover:scale-[1.02]"
          />
          <span aria-hidden="true" className="absolute inset-0 bg-black/35" />
          <span
            aria-hidden="true"
            className="absolute inset-0 bg-[linear-gradient(to_top,rgba(0,0,0,0.94),rgba(0,0,0,0.72)_38%,rgba(0,0,0,0.1))]"
          />
          <span className="relative">
            <span className="font-mono text-[0.64rem] uppercase tracking-[0.16em] text-white/70">
              {doorOne.kicker}
            </span>
            <span className="mt-2 block font-display text-[clamp(1.4rem,2.2vw,1.8rem)] font-semibold leading-tight tracking-tight">
              {doorOne.title}
            </span>
            <span className="mt-2 block max-w-[34ch] text-sm leading-relaxed text-white/85">
              {doorOne.note}
            </span>
            <span className="mt-4 inline-flex items-center gap-2 text-sm underline-offset-4 group-hover:underline">
              {doorOne.cta} <span aria-hidden="true">→</span>
            </span>
          </span>
        </Link>

        <Link
          href="/services"
          className="group flex min-h-[24rem] flex-col justify-between border border-[var(--hairline)] bg-white p-6"
        >
          <span className="block">
            <span className="font-mono text-[0.64rem] uppercase tracking-[0.16em] text-[var(--fg-faint)]">
              {doorTwo.kicker}
            </span>
            <span className="mt-2 block font-display text-[clamp(1.4rem,2.2vw,1.8rem)] font-semibold leading-tight tracking-tight">
              {doorTwo.title}
            </span>
          </span>

          <span className="mt-6 block">
            {items.map((item) => (
              <span
                key={item.ref}
                className="flex items-baseline gap-4 border-t border-[var(--hairline)] py-2.5"
              >
                <span className="font-mono text-[0.6rem] uppercase tracking-[0.14em] text-[var(--fg-faint)]">
                  {item.ref}
                </span>
                <span className="text-sm text-[var(--fg-dim)]">{item.name}</span>
              </span>
            ))}
          </span>

          <span className="mt-4 inline-flex items-center gap-2 text-sm text-[var(--link)] underline-offset-4 group-hover:underline">
            {doorTwo.cta} <span aria-hidden="true">→</span>
          </span>
        </Link>
      </div>

      <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-t border-[var(--hairline)] pt-5">
        <p className="max-w-[62ch] text-sm leading-relaxed text-[var(--fg-dim)]">{foot}</p>
        <Link href="/contact" className="cta">
          {cta}
        </Link>
      </div>
    </section>
  );
}
