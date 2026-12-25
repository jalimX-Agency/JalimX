/**
 * The scope document, shown rather than described.
 *
 * The page promises "a written scope with a fixed price", and a promise about a
 * document is worth little until the buyer can see the shape of the thing they
 * will be handed. This is that shape: what the document covers, in its own
 * order, with no specimen numbers in it — a fixed price belongs in the real
 * document, not in a sample of one.
 *
 * It is drawn as a sheet rather than as a card of features, because it is a
 * sheet that arrives at the end of the call.
 */
export function ScopeSpecimen({
  title,
  rows,
  note,
}: {
  title: string;
  rows: readonly string[];
  note: string;
}) {
  return (
    <figure className="rounded-lg border border-[var(--hairline)] bg-[var(--panel)] p-6">
      <figcaption className="font-mono text-[0.62rem] uppercase tracking-[0.14em] text-[var(--fg-faint)]">
        {title}
      </figcaption>

      <ul className="mt-5 flex flex-col">
        {rows.map((row) => (
          <li
            key={row}
            className="border-t border-[var(--hairline)] py-2.5 text-sm text-[var(--fg)] first:border-t-0"
          >
            {row}
          </li>
        ))}
      </ul>

      <p className="mt-5 border-t border-[var(--hairline)] pt-4 text-xs leading-relaxed text-[var(--fg-faint)]">
        {note}
      </p>
    </figure>
  );
}
