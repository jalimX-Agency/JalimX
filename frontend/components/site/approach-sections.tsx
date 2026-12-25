import { getTranslations } from "next-intl/server";

import { ScheduleBand, type ScheduledPhase } from "@/components/site/schedule-band";

/**
 * The body of /approach.
 *
 * The page has one job the rest of the site does not do: it answers "what
 * happens to me if I say yes". What it costs to start, how long each part
 * takes, what we need from the client at each step, what they end up owning,
 * and what we will not take on. A services page sells an outcome; this page
 * removes the risk of buying it.
 *
 * So the page is one document rather than a run of marketing sections:
 *
 *   the schedule   the project drawn to scale, then its key, phase by phase
 *   the clauses    what every site includes, what the client owns, what we
 *                  refuse — one continuous column, numbered like a document,
 *                  rather than three sections with three different layouts
 *
 * There is no list of technologies here. A stack list is what a developer's
 * portfolio carries; a client buying a booking system has no use for the name
 * of the framework it arrives in. If they ask, that is an answer on the call.
 *
 * The old version of this page drew the process with a scroll-driven spine.
 * That cost a client-side animation library to draw a line whose whole point
 * was the shape of the durations, which a band drawn in CSS states better,
 * instantly, and before any JavaScript arrives.
 */

const PHASES = ["call", "scope", "build", "review", "live"] as const;
const STANDARD = ["a", "b", "c", "d", "e", "f"] as const;
const OWN = ["a", "b", "c"] as const;
const LIMITS = ["a", "b", "c"] as const;

/**
 * How long each phase takes, in days, at its shortest and its longest.
 *
 * The phase copy prints these durations, and the band is drawn from them, so
 * the picture and the words come from one place. The call is forty-five
 * minutes; at this scale that is a hairline, which is the truth of it.
 */
const SPAN: Record<(typeof PHASES)[number], [number, number]> = {
  call: [0.03, 0.03],
  scope: [2, 4],
  build: [14, 35],
  review: [3, 5],
  live: [1, 1],
};

function SectionHead({ index, title }: { index: string; title: string }) {
  return (
    <div className="flex items-baseline gap-4 border-t border-[var(--hairline)] pt-8">
      <span className="font-mono text-[0.72rem] tracking-[0.16em] text-signal">
        {index}
      </span>
      <h2 className="font-display text-sm font-semibold uppercase tracking-[0.14em]">
        {title}
      </h2>
    </div>
  );
}

function Clause({
  index,
  title,
  intro,
  children,
}: {
  index: string;
  title: string;
  intro?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="border-t border-[var(--hairline)] pt-8 [&+&]:mt-16 md:[&+&]:mt-20">
      <div className="flex items-baseline gap-4">
        <span className="font-mono text-[0.72rem] tracking-[0.16em] text-signal">
          {index}
        </span>
        <h2 className="font-display text-sm font-semibold uppercase tracking-[0.14em]">
          {title}
        </h2>
      </div>

      {intro && (
        <p className="mt-6 max-w-[58ch] text-lg leading-relaxed text-[var(--fg-dim)]">
          {intro}
        </p>
      )}

      {children}
    </section>
  );
}

export async function ApproachSections() {
  const t = await getTranslations("approach");

  const phases: ScheduledPhase[] = PHASES.map((key, i) => {
    const [min, max] = SPAN[key];
    return {
      key,
      index: String(i + 1).padStart(2, "0"),
      name: t(`phases.${key}.name`),
      days: (min + max) / 2,
    };
  });

  const total = phases.reduce((sum, phase) => sum + phase.days, 0);
  const build = phases.find((phase) => phase.key === "build");
  const buildShare = Math.round(((build?.days ?? 0) / total) * 100);

  return (
    <div className="mx-auto max-w-6xl px-6 sm:px-10">
      {/* ---- the schedule ---- */}
      <section className="pb-24 pt-16 md:pb-32">
        <SectionHead index="01" title={t("processHeading")} />

        <p className="mt-8 max-w-[62ch] text-lg leading-relaxed text-[var(--fg-dim)]">
          {t("processIntro")}
        </p>
        <p className="mt-4 font-mono text-[0.72rem] tracking-[0.06em] text-signal">
          {t("processTerms")}
        </p>

        <ScheduleBand
          phases={phases}
          startLabel={t("scheduleStart")}
          endLabel={t("scheduleEnd")}
          caption={t("scheduleCaption", { share: buildShare })}
        />

        {/* The band is the picture; this is its key. Each phase states what it
            takes and what it asks of the client, because that second half is
            the part a buyer cannot get anywhere else. */}
        <ol className="mt-16 flex flex-col">
          {PHASES.map((key, i) => (
            <li
              key={key}
              className="border-t border-[var(--hairline)] py-8 md:py-10"
            >
              <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
                <span className="font-mono text-[0.72rem] tracking-[0.16em] text-signal">
                  {phases[i].index}
                </span>
                <h3 className="font-display text-xl font-semibold tracking-tight">
                  {t(`phases.${key}.name`)}
                </h3>
                <span className="ml-auto font-mono text-[0.72rem] tracking-[0.08em] text-[var(--fg-faint)]">
                  {t(`phases.${key}.duration`)}
                </span>
              </div>

              <div className="mt-4 grid gap-6 md:grid-cols-[1fr_17rem] md:gap-12">
                <p className="max-w-[62ch] leading-relaxed text-[var(--fg-dim)]">
                  {t(`phases.${key}.body`)}
                </p>

                <div className="border-l border-[var(--hairline)] pl-5">
                  <p className="font-mono text-[0.66rem] uppercase tracking-[0.12em] text-[var(--fg-faint)]">
                    {t("needLabel")}
                  </p>
                  <p className="mt-2 text-sm leading-relaxed text-[var(--fg)]">
                    {t(`phases.${key}.need`)}
                  </p>
                </div>
              </div>
            </li>
          ))}
        </ol>
      </section>

      {/* ---- the clauses ---- */}
      <div className="max-w-[68ch] pb-28 md:pb-36">
        <Clause index="§ 01" title={t("standardHeading")} intro={t("standardIntro")}>
          {/* A flat list, not cards. These are conditions of sale, and a box
              around each one invites the reader to treat them as features that
              could be traded away. */}
          <ul className="mt-10 flex flex-col">
            {STANDARD.map((key) => (
              <li
                key={key}
                className="flex gap-4 border-b border-[var(--hairline)] py-4 last:border-b-0"
              >
                <span
                  aria-hidden="true"
                  className="mt-0.5 font-mono text-[0.8rem] text-[var(--link)]"
                >
                  ✓
                </span>
                <p className="text-[var(--fg-dim)]">{t(`standard.${key}`)}</p>
              </li>
            ))}
          </ul>
        </Clause>

        <Clause index="§ 02" title={t("ownHeading")}>
          <dl className="mt-10 flex flex-col gap-8">
            {OWN.map((key) => (
              <div key={key}>
                <dt className="font-display text-lg font-semibold tracking-tight">
                  {t(`own.${key}.title`)}
                </dt>
                <dd className="mt-2 text-[var(--fg-dim)]">
                  {t(`own.${key}.body`)}
                </dd>
              </div>
            ))}
          </dl>
        </Clause>

        <Clause index="§ 03" title={t("limitsHeading")} intro={t("limitsIntro")}>
          {/* The most useful thing on the page: a limit stated up front is
              worth more to a serious buyer than another paragraph of
              capability. */}
          <ul className="mt-10 flex flex-col">
            {LIMITS.map((key) => (
              <li
                key={key}
                className="flex gap-4 border-b border-[var(--hairline)] py-4 last:border-b-0"
              >
                <span aria-hidden="true" className="mt-0.5 font-mono text-signal">
                  ×
                </span>
                <p className="text-[var(--fg-dim)]">{t(`limits.${key}`)}</p>
              </li>
            ))}
          </ul>
        </Clause>
      </div>
    </div>
  );
}
