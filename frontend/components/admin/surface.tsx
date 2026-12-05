/*
 * The "Soft workspace" surfaces, shared by the admin pages: the rounded
 * card every list lives in, the small wash tags, and the mono action
 * buttons. Identity stays MACHINED - paper, hairlines, jx blue, signal
 * orange; the radius is the only softness.
 */
import Link from "next/link";

export function Card({
  title,
  hint,
  action,
  className,
  children,
}: {
  title: string;
  hint?: string;
  action?: { href: string; label: string };
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <section
      className={`overflow-hidden rounded-[6px] border border-[var(--hairline)] bg-[var(--panel)] ${className ?? ""}`}
    >
      <header className="flex flex-wrap items-baseline justify-between gap-3 border-b border-[var(--hairline)] px-5 py-3">
        <h2 className="font-mono text-[0.6875rem] font-medium uppercase tracking-[0.16em] text-[var(--fg-dim)]">
          {title}
        </h2>
        <p className="text-xs text-[var(--fg-faint)]">
          {hint}
          {action && (
            <>
              {" · "}
              <Link
                href={action.href}
                className="font-mono text-[0.6875rem] uppercase tracking-[0.12em] text-[var(--link)] max-md:py-3"
              >
                {action.label} &rarr;
              </Link>
            </>
          )}
        </p>
      </header>
      <ul>{children}</ul>
    </section>
  );
}

export function Tag({ text, tone }: { text: string; tone: "signal" | "dim" | "blue" }) {
  const styles = {
    signal: "bg-[var(--color-signal-wash)] text-[var(--signal-ink)]",
    dim: "bg-[var(--color-ink-wash)] text-[var(--fg-dim)]",
    blue: "bg-[var(--color-jx-wash)] text-[var(--color-jx-deep)]",
  }[tone];
  return (
    <span className={`rounded-[2px] px-1.5 py-0.5 font-mono text-[0.6875rem] uppercase tracking-[0.08em] ${styles}`}>
      {text}
    </span>
  );
}

export function ActionButton({
  primary,
  busy,
  onClick,
  children,
}: {
  primary?: boolean;
  busy?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      disabled={busy}
      onClick={onClick}
      className={
        primary
          ? "rounded-[3px] bg-[var(--color-jx-deep)] px-2.5 py-1.5 font-mono text-[0.6875rem] uppercase tracking-[0.08em] text-white hover:bg-[var(--color-jx)] disabled:opacity-60"
          : "rounded-[3px] border border-[var(--hairline)] px-2.5 py-1.5 font-mono text-[0.6875rem] uppercase tracking-[0.08em] text-[var(--fg-dim)] hover:border-[var(--fg-faint)] disabled:opacity-60"
      }
    >
      {busy ? "…" : children}
    </button>
  );
}
