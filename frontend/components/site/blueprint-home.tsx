import Image from "next/image";
import { getTranslations } from "next-intl/server";

import { LayersStage } from "@/components/site/layers-stage";
import { Link } from "@/i18n/navigation";
import type { Locale, Project, Service, Testimonial } from "@/lib/api/client";
import { t as pickLocale } from "@/lib/api/client";
import { SERVICE_SLUGS, servicePath } from "@/lib/services";
import { shotFor, type WorkShot } from "@/lib/work-shots";

/**
 * The homepage as a set of drawing sheets.
 *
 * One idea carried through: the site is a drawing issued by a maker. Each
 * section is a numbered sheet with a title block, the parts are listed in a
 * bill of materials, the work is a drawing register. Same palette and type as
 * the rest of the site; only the structure is new.
 *
 * Anything that cannot be real yet (a client quote, a result figure, the
 * "9 days" note) is shown tagged as a placeholder on preview deploys and left
 * out entirely in production, so the public site never carries an invented
 * claim.
 */

const SHOW_PLACEHOLDERS = process.env.VERCEL_ENV !== "production";

function Tag({ children }: { children: React.ReactNode }) {
  return (
    <span className="inline-block rounded-[3px] border border-dashed border-[var(--signal-ink)] px-1.5 py-0.5 font-mono text-[0.58rem] uppercase tracking-[0.14em] text-[var(--signal-ink)]">
      {children}
    </span>
  );
}

function SheetHead({
  label,
  heading,
  intro,
}: {
  label: string;
  heading: string;
  intro?: string;
}) {
  return (
    <header data-m="head" className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
      <div>
        <p className="font-mono text-[0.68rem] uppercase tracking-[0.18em] text-[var(--signal-ink)]">
          {label}
        </p>
        <h2 className="mt-3 max-w-[22ch] font-display text-[clamp(1.75rem,3.6vw,2.75rem)] font-semibold leading-[1.05] tracking-[-0.02em] text-balance">
          {heading}
        </h2>
      </div>
      {intro && (
        <p className="max-w-[40ch] text-sm leading-relaxed text-[var(--fg-dim)]">
          {intro}
        </p>
      )}
    </header>
  );
}

/** Hero overlay: grid paper, centre lines, dimensions and a title block. */
export async function HeroSheet() {
  const t = await getTranslations("bp");
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10">
      <div className="tech-grid" />
      <div data-m="hline-x" className="absolute inset-x-0 top-1/2 hidden border-t border-dashed border-[color-mix(in_oklab,var(--color-jx)_30%,transparent)] lg:block" />
      <div data-m="hline-y" className="absolute inset-y-0 left-1/2 hidden border-l border-dashed border-[color-mix(in_oklab,var(--color-jx)_30%,transparent)] lg:block" />
      <div className="mx-auto hidden h-full max-w-6xl px-10 lg:block">
        <div className="relative h-full">
          <div data-m="hnote" className="absolute bottom-6 right-10 w-64 rounded-[3px] border border-[var(--hairline)] bg-[var(--paper,#f5f6f5)]/90 font-mono text-[0.6rem] uppercase tracking-[0.12em] text-[var(--fg-dim)]">
            <div className="grid grid-cols-2 divide-x divide-[var(--hairline)] border-b border-[var(--hairline)]">
              <p className="p-2">
                <span className="block text-[var(--fg-faint)]">{t("title.project")}</span>
                JX-001
              </p>
              <p className="p-2">
                <span className="block text-[var(--fg-faint)]">{t("title.client")}</span>
                {t("title.clientVal")}
              </p>
            </div>
            <div className="grid grid-cols-3 divide-x divide-[var(--hairline)]">
              <p className="p-2">
                <span className="block text-[var(--fg-faint)]">{t("title.sheet")}</span>
                01/04
              </p>
              <p className="p-2">
                <span className="block text-[var(--fg-faint)]">{t("title.scale")}</span>
                {t("title.scaleVal")}
              </p>
              <p className="p-2">
                <span className="block text-[var(--fg-faint)]">{t("title.drawn")}</span>
                {t("title.drawnVal")}
              </p>
            </div>
          </div>
          <p data-m="hnote" className="absolute right-10 top-6 font-mono text-[0.6rem] uppercase tracking-[0.14em] text-[var(--signal-ink)]">
            {t("dimW")} {t("dimUnit")} × {t("dimH")} {t("dimUnit")}
          </p>
        </div>
      </div>
    </div>
  );
}

const LAYERS = ["structure", "type", "motion", "build", "care"] as const;

/** Sheet 02: five stacked plates drawn in isometric. */
export async function LayersSheet() {
  const t = await getTranslations("bp");
  return (
    <section className="mx-auto max-w-6xl px-6 pb-24 sm:px-10 md:pb-32">
      <div className="border-t border-[var(--hairline)] pt-8">
        <SheetHead
          label={t("layers.sheet")}
          heading={t("layers.heading")}
          intro={t("layers.intro")}
        />
      </div>
      <div className="mt-12 grid items-center gap-10 md:grid-cols-[1fr_1fr]">
        <LayersStage
          labels={LAYERS.map((_, i) => String(i + 1).padStart(2, "0"))}
          className="w-full max-w-[460px] justify-self-center"
        >
        <svg
          viewBox="0 0 420 380"
          role="img"
          aria-label={t("layers.heading")}
          className="w-full overflow-visible"
        >
          <g fill="none" strokeLinejoin="round">
            {LAYERS.map((key, i) => {
              const y = 40 + i * 62;
              const accent = i === 0 || i === 4;
              return (
                <g key={key} data-plate={i}>
                  <path
                    d={`M210 ${y} L370 ${y + 40} L210 ${y + 80} L50 ${y + 40} Z`}
                    fill="var(--paper, #f5f6f5)"
                    stroke={accent ? "var(--color-jx)" : "var(--fg)"}
                    strokeWidth="1.25"
                  />
                  <path
                    d={`M50 ${y + 40} L50 ${y + 48} L210 ${y + 88} L370 ${y + 48} L370 ${y + 40}`}
                    stroke={accent ? "var(--color-jx)" : "var(--fg)"}
                    strokeWidth="1.25"
                  />
                  <path
                    d={`M130 ${y + 40} L210 ${y + 60} L290 ${y + 40} L210 ${y + 20} Z`}
                    stroke="var(--hairline)"
                    strokeDasharray="3 3"
                  />
                  <path
                    d={`M370 ${y + 40} L398 ${y + 40}`}
                    stroke="var(--signal-ink)"
                    strokeDasharray="2 3"
                  />
                  <text
                    x="402"
                    y={y + 44}
                    fill="var(--signal-ink)"
                    fontFamily="var(--font-mono, monospace)"
                    fontSize="11"
                  >
                    {String(i + 1).padStart(2, "0")}
                  </text>
                </g>
              );
            })}
          </g>
        </svg>
        </LayersStage>
        <ol data-m-group className="flex flex-col">
          {LAYERS.map((key, i) => (
            <li
              key={key}
              data-m-item
              className="grid grid-cols-[2.5rem_1fr] gap-x-3 border-b border-[var(--hairline)] py-4 first:pt-0 last:border-b-0"
            >
              <span className="font-mono text-[0.72rem] tracking-[0.14em] text-[var(--signal-ink)]">
                {String(i + 1).padStart(2, "0")}
              </span>
              <div>
                <h3 className="font-display text-lg font-semibold tracking-tight">
                  {t(`layers.items.${key}.t`)}
                </h3>
                <p className="mt-1 text-sm text-[var(--fg-dim)]">
                  {t(`layers.items.${key}.b`)}
                </p>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

/** Sheet 03: services as a bill of materials, plus the notes row. */
export async function BomSection({
  services,
  locale,
}: {
  services: Service[];
  locale: Locale;
}) {
  const t = await getTranslations("bp");
  if (services.length === 0) return null;
  const codes = t.raw("bom.codes") as string[];
  const notes = ["call", "writing", "days", "person"] as const;

  return (
    <section
      id="services"
      className="mx-auto max-w-6xl px-6 pb-24 sm:px-10 md:pb-32"
    >
      <div className="border-t border-[var(--hairline)] pt-8">
        <SheetHead
          label={t("bom.sheet")}
          heading={t("bom.heading")}
          intro={t("bom.intro")}
        />
      </div>

      <div className="mt-12 overflow-hidden rounded-[6px] border border-[var(--fg)]">
        <div className="hidden grid-cols-[6rem_1fr_2fr_9rem] border-b border-[var(--fg)] bg-[color-mix(in_oklab,var(--color-jx)_7%,transparent)] px-5 py-2.5 font-mono text-[0.62rem] uppercase tracking-[0.16em] text-[var(--fg-dim)] md:grid">
          <span>{t("bom.code")}</span>
          <span>{t("bom.item")}</span>
          <span>{t("bom.note")}</span>
          <span />
        </div>
        <ul>
          {services.map((service, i) => {
            const slug = service.slug;
            const href = (SERVICE_SLUGS as readonly string[]).includes(slug)
              ? servicePath(slug as (typeof SERVICE_SLUGS)[number])
              : undefined;
            return (
              <li
                key={slug}
                className="grid gap-x-4 gap-y-2 border-b border-[var(--hairline)] px-5 py-6 last:border-b-0 md:grid-cols-[6rem_1fr_2fr_9rem] md:items-baseline"
              >
                <span className="font-mono text-[0.72rem] tracking-[0.12em] text-[var(--signal-ink)]">
                  {codes[i] ?? ""}
                </span>
                <h3 className="font-display text-xl font-semibold tracking-tight">
                  {pickLocale(service.title, locale)}
                </h3>
                <p className="text-[var(--fg-dim)]">
                  {pickLocale(service.tagline, locale)}
                </p>
                {href ? (
                  <Link
                    href={href}
                    className="font-mono text-[0.68rem] uppercase tracking-[0.12em] text-[var(--link)] underline-offset-4 hover:underline md:justify-self-end"
                  >
                    {t("bom.open")} →
                  </Link>
                ) : (
                  <span />
                )}
              </li>
            );
          })}
        </ul>
      </div>

      <div className="mt-10">
        <p className="font-mono text-[0.62rem] uppercase tracking-[0.18em] text-[var(--fg-faint)]">
          {t("notes.heading")}
        </p>
        <dl
          className={`mt-4 grid grid-cols-2 gap-px overflow-hidden rounded-[6px] border border-[var(--hairline)] bg-[var(--hairline)] ${SHOW_PLACEHOLDERS ? "md:grid-cols-4" : "md:grid-cols-3"}`}
        >
          {notes
            .filter((n) => n !== "days" || SHOW_PLACEHOLDERS)
            .map((n) => (
              <div key={n} className="bg-[var(--paper,#f5f6f5)] p-5">
                <dt className="font-display text-2xl font-semibold tracking-tight">
                  {t(`notes.items.${n}.k`)}
                </dt>
                <dd className="mt-1 text-sm text-[var(--fg-dim)]">
                  {t(`notes.items.${n}.v`)}
                  {n === "days" && (
                    <>
                      {" "}
                      <Tag>{t("notes.example")}</Tag>
                    </>
                  )}
                </dd>
              </div>
            ))}
        </dl>
      </div>
    </section>
  );
}

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

/** Sheet 04: the featured projects as a drawing register. */
export async function RegisterSection({
  projects,
  shots,
  locale,
}: {
  projects: Project[];
  shots: Map<string, WorkShot[]>;
  locale: Locale;
}) {
  const t = await getTranslations("bp");
  if (projects.length === 0) return null;

  return (
    <section
      id="work"
      className="mx-auto max-w-6xl px-6 pb-24 sm:px-10 md:pb-32"
    >
      <div className="flex items-end justify-between gap-6 border-t border-[var(--hairline)] pt-8">
        <SheetHead label={t("register.sheet")} heading={t("register.heading")} />
        <Link
          href="/work"
          className="shrink-0 font-mono text-[0.68rem] uppercase tracking-[0.12em] text-[var(--link)] underline-offset-4 hover:underline"
        >
          {t("register.all")} →
        </Link>
      </div>

      <div data-m-group className="mt-12 grid gap-8 md:grid-cols-3">
        {projects.slice(0, 3).map((project, i) => {
          const shot = shotFor(shots, project.slug, "desktop");
          const alt = `${project.client_name} · ${pickLocale(project.title, locale)}`;
          return (
            <article
              key={project.slug}
              data-m-item
              className="group flex flex-col rounded-[6px] border border-[var(--fg)] bg-[var(--paper,#f5f6f5)]"
            >
              <Link
                href={`/work/${project.slug}`}
                aria-label={alt}
                tabIndex={-1}
                className="relative block aspect-[16/10] overflow-hidden border-b border-[var(--fg)]"
              >
                {shot ? (
                  <Image
                    src={shot.src}
                    alt={alt}
                    width={shot.width ?? 1920}
                    height={shot.height ?? 1080}
                    sizes="(min-width: 768px) 360px, 100vw"
                    className="h-full w-full object-cover object-top transition-transform duration-500 group-hover:scale-[1.02]"
                  />
                ) : (
                  <span className="flex h-full items-center justify-center font-display text-lg font-semibold text-[var(--fg-faint)]">
                    {project.client_name}
                  </span>
                )}
                <span className="absolute left-2 top-2 rounded-[3px] bg-[var(--paper,#f5f6f5)] px-1.5 py-0.5 font-mono text-[0.58rem] uppercase tracking-[0.14em]">
                  {t("register.rev")}
                </span>
              </Link>
              <div className="flex flex-1 flex-col gap-2 p-5">
                <p className="font-mono text-[0.62rem] uppercase tracking-[0.14em] text-[var(--signal-ink)]">
                  JX-{String(i + 1).padStart(3, "0")}
                  {project.year ? ` · ${project.year}` : ""}
                </p>
                <h3 className="font-display text-lg font-semibold leading-tight tracking-tight">
                  <Link
                    href={`/work/${project.slug}`}
                    className="underline-offset-4 hover:underline"
                  >
                    {pickLocale(project.title, locale)}
                  </Link>
                </h3>
                <p className="text-sm text-[var(--fg-dim)]">
                  {project.client_name}
                </p>
                {project.project_url && (
                  <a
                    href={project.project_url}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-auto pt-3 font-mono text-[0.66rem] uppercase tracking-[0.1em] text-[var(--link)] underline-offset-4 hover:underline"
                  >
                    {hostOf(project.project_url)} ↗
                  </a>
                )}
              </div>
            </article>
          );
        })}
      </div>

      {SHOW_PLACEHOLDERS && (
        <p className="mt-6">
          <Tag>{t("stamp.resultPlaceholder")}</Tag>
        </p>
      )}
    </section>
  );
}

/** The approval stamp: real quotes when there are some, a tagged slot on previews. */
export async function StampSection({
  testimonials,
  locale,
}: {
  testimonials: Testimonial[];
  locale: Locale;
}) {
  const t = await getTranslations("bp");
  const lead = testimonials[0];
  if (!lead && !SHOW_PLACEHOLDERS) return null;

  return (
    <section
      id="clients"
      className="mx-auto max-w-6xl px-6 pb-24 sm:px-10 md:pb-32"
    >
      <div className="relative rounded-[6px] border border-[var(--fg)] p-8 md:p-12">
        <span
          aria-hidden="true"
          className="absolute right-6 top-6 -rotate-6 rounded-[3px] border-2 border-[var(--signal-ink)] px-3 py-1 font-mono text-[0.68rem] font-semibold uppercase tracking-[0.18em] text-[var(--signal-ink)]"
        >
          {t("stamp.approved")}
        </span>
        {lead ? (
          <figure className="max-w-[60ch]">
            <blockquote className="font-display text-[clamp(1.4rem,3vw,2.1rem)] font-medium leading-[1.25] tracking-[-0.01em] text-balance">
              “{pickLocale(lead.quote, locale)}”
            </blockquote>
            <figcaption className="mt-6 font-mono text-[0.7rem] uppercase tracking-[0.14em] text-[var(--fg-dim)]">
              {lead.author_name}
              {lead.author_role && ` · ${lead.author_role}`}
              {lead.client_name && ` · ${lead.client_name}`}
            </figcaption>
          </figure>
        ) : (
          <p className="max-w-[60ch] pt-8">
            <Tag>{t("stamp.placeholder")}</Tag>
          </p>
        )}
      </div>
    </section>
  );
}
