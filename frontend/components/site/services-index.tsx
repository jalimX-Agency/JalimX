"use client";

import { useState, type ReactNode } from "react";

import { Link } from "@/i18n/navigation";

export type IndexRow = {
  slug: string;
  href: string;
  code: string;
  no: string;
  name: string;
  line: string;
  items: string[];
  meta: { k: string; v: ReactNode }[];
  request: string;
  see: string;
  visual: ReactNode;
};

/**
 * The index wall: four large service names, one open at a time.
 * Closed rows are quiet; the open one is ink with a signal edge and shows
 * its deliverables and a visual. The first row starts open.
 */
export function ServicesIndex({ rows }: { rows: IndexRow[] }) {
  const [open, setOpen] = useState<string | undefined>(rows[0]?.slug);

  return (
    <div className="border-t border-[var(--fg)]">
      {rows.map((row) => {
        const isOpen = open === row.slug;
        return (
          <div
            key={row.slug}
            id={row.slug}
            className="relative scroll-mt-20 border-b border-[var(--fg)]"
          >
            {isOpen && (
              <span
                aria-hidden="true"
                className="absolute inset-y-0 -left-6 w-1 bg-[var(--color-signal)] sm:-left-10 md:w-1.5"
              />
            )}
            <button
              type="button"
              aria-expanded={isOpen}
              aria-controls={`${row.slug}-panel`}
              onClick={() => setOpen(isOpen ? undefined : row.slug)}
              className="grid w-full cursor-pointer grid-cols-[minmax(0,1fr)_1.75rem] items-center gap-x-4 gap-y-1 py-5 text-left md:grid-cols-[8rem_1fr_20rem_2rem] md:gap-x-5 md:py-7"
            >
              <span
                className={`col-span-2 flex gap-3 font-mono text-[0.72rem] uppercase tracking-[0.12em] md:col-span-1 md:block md:leading-relaxed ${isOpen ? "text-[var(--signal-ink)]" : "text-[var(--fg-dim)]"}`}
              >
                <span className={`md:block ${isOpen ? "" : "text-[var(--link)]"}`}>{row.code}</span>
                {row.no}
              </span>
              <span
                className={`col-start-1 md:col-start-auto font-display ${row.name.length > 9 ? "text-[clamp(2.6rem,6vw,4.75rem)]" : "text-[clamp(3.5rem,9vw,7rem)]"} font-semibold leading-[0.9] tracking-[-0.04em] transition-colors ${isOpen ? "text-[var(--fg)]" : "text-[#b3b3ae]"}`}
              >
                {row.name}
              </span>
              <span className="hidden text-[1.05rem] text-[var(--fg-dim)] md:block">{row.line}</span>
              <span
                aria-hidden="true"
                className={`col-start-2 row-start-2 text-right font-display text-3xl font-semibold md:col-start-auto md:row-start-auto ${isOpen ? "text-[var(--signal-ink)]" : "text-[var(--fg-dim)]"}`}
              >
                {isOpen ? "−" : "+"}
              </span>
              <span className="col-span-2 text-[0.95rem] text-[var(--fg-dim)] md:hidden">{row.line}</span>
            </button>

            <div
              id={`${row.slug}-panel`}
              role="region"
              aria-label={row.name}
              hidden={!isOpen}
              className="pb-10 md:grid md:grid-cols-[8rem_1fr_1fr] md:gap-5 md:pb-12"
            >
              <div className="md:col-start-2">
                <ul>
                  {row.items.map((item) => (
                    <li
                      key={item}
                      className="flex gap-3 border-t border-[var(--hairline)] py-3 text-[0.95rem] md:text-[1.05rem]"
                    >
                      <span aria-hidden="true" className="font-semibold text-[var(--color-signal)]">+</span>
                      {item}
                    </li>
                  ))}
                </ul>
                <dl className="mt-5 flex flex-wrap gap-x-8 gap-y-3">
                  {row.meta.map((m) => (
                    <div key={m.k}>
                      <dt className="text-[0.8rem] text-[var(--fg-dim)]">{m.k}</dt>
                      <dd className="font-display text-lg font-semibold">{m.v}</dd>
                    </div>
                  ))}
                </dl>
                <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-4">
                  <Link href="/contact" className="cta">
                    {row.request}
                  </Link>
                  <Link
                    href={row.href}
                    className="border-b border-[var(--fg)] font-mono text-[0.72rem] uppercase tracking-[0.12em]"
                  >
                    {row.see} →
                  </Link>
                </div>
              </div>
              <div className="mt-8 md:col-start-3 md:mt-0">{row.visual}</div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
