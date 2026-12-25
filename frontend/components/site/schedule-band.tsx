/**
 * The project, drawn to scale.
 *
 * The page's promise is the whole process written down, and its rarest asset is
 * that the durations are real: forty-five minutes, three days, five weeks. A
 * list prints those numbers; a drawing shows them. So the five phases are laid
 * out from day one to launch in proportion to the time they actually take, and
 * the one thing a buyer wants to know before they commit — where the calendar
 * goes — is visible before a word is read.
 *
 * No totals are printed here. The drawing's widths come from the same spans the
 * phase list states, and the one figure in the caption is computed from them,
 * so the picture cannot drift from the words.
 */

export type ScheduledPhase = {
  key: string;
  index: string;
  name: string;
  /** Midpoint of the phase in days. The only thing the widths are drawn from. */
  days: number;
};

type Props = {
  phases: readonly ScheduledPhase[];
  startLabel: string;
  endLabel: string;
  caption: string;
};

export function ScheduleBand({ phases, startLabel, endLabel, caption }: Props) {
  const total = phases.reduce((sum, phase) => sum + phase.days, 0);
  const longest = phases.reduce((a, b) => (b.days > a.days ? b : a), phases[0]);

  /*
   * A hairline floor keeps the forty-five minute call visible as a line rather
   * than as nothing. It is the drawing convention for a dimension too small to
   * measure at this scale, and the caption says as much.
   */
  const columns = phases
    .map((phase) => `${Math.max(phase.days / total, 0.001)}fr`)
    .join(" ");

  return (
    <figure className="mt-14">
      <div className="flex items-baseline justify-between font-mono text-[0.62rem] uppercase tracking-[0.14em] text-[var(--fg-faint)]">
        <span>{startLabel}</span>
        <span>{endLabel}</span>
      </div>

      <div className="mt-3 grid h-20" style={{ gridTemplateColumns: columns }}>
        {phases.map((phase, i) => {
          const isLongest = phase.key === longest.key;
          return (
            <div
              key={phase.key}
              className={`relative h-full ${
                isLongest ? "bg-[var(--color-jx)]" : "bg-[var(--fg-faint)]/30"
              } ${i > 0 ? "border-l-2 border-[var(--color-paper)]" : ""}`}
            >
              {/*
               * One annotation, on the block that carries the answer. Numbering
               * every segment would print a series with holes in it, because the
               * call and the launch are too thin to hold a figure at this scale,
               * and the list below numbers the phases anyway. A drawing labels
               * the dimension that matters and leaves the rest to its key.
               */}
              {isLongest && (
                <span className="absolute left-3 top-2 font-mono text-[0.62rem] uppercase tracking-[0.14em] text-[var(--color-ink)]">
                  {phase.name}
                </span>
              )}
            </div>
          );
        })}
      </div>

      <figcaption className="mt-5 max-w-[62ch] text-sm leading-relaxed text-[var(--fg-dim)]">
        {caption}
      </figcaption>
    </figure>
  );
}
