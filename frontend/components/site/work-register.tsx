import { Link } from "@/i18n/navigation";

/**
 * Every project in one screen, before the long read.
 *
 * The list below shows each site at full length, which is the proof but not an
 * answer to the first question a buyer has: what have you done, and is it all
 * the same thing? This is that answer — one line a project, ordered the way
 * the list is, each row linking into the case. Text only, so it costs nothing
 * and arrives before the first frame has loaded.
 */

type Row = {
  slug: string;
  client: string;
  title: string;
  year?: number | null;
  line: string;
};

export function WorkRegister({ rows, heading }: { rows: Row[]; heading: string }) {
  return (
    <section className="mt-14 border-t border-[var(--hairline)] pt-5">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h2 className="font-mono text-[0.68rem] uppercase tracking-[0.16em] text-[var(--fg-faint)]">
          {heading}
        </h2>
        <p className="font-mono text-[0.6rem] tabular-nums uppercase tracking-[0.14em] text-[var(--fg-faint)]">
          {String(rows.length).padStart(2, "0")}
        </p>
      </div>

      <ol className="mt-3">
        {rows.map((row, i) => (
          <li key={row.slug} className="border-b border-[var(--hairline)]">
            <Link
              href={`/work/${row.slug}`}
              className="group grid grid-cols-[1.5rem_1fr] items-baseline gap-x-4 gap-y-1 py-3 md:grid-cols-[2rem_14rem_1fr_4rem]"
            >
              <span className="font-mono text-[0.6rem] tabular-nums text-[var(--fg-faint)]">
                {String(i + 1).padStart(2, "0")}
              </span>
              <span className="font-display text-[0.95rem] font-semibold leading-snug tracking-tight group-hover:underline">
                {row.client}
              </span>
              <span className="col-start-2 text-[0.85rem] leading-relaxed text-[var(--fg-dim)] md:col-start-3">
                {row.line}
              </span>
              <span className="col-start-2 font-mono text-[0.6rem] tabular-nums text-[var(--fg-faint)] md:col-start-4 md:text-right">
                {row.year ?? ""}
              </span>
            </Link>
          </li>
        ))}
      </ol>
    </section>
  );
}
