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
        <h2 className="panel-title">
          {title}
        </h2>
        <p className="text-xs text-[var(--fg-faint)]">
          {hint}
          {action && (
            <>
              {" · "}
              <Link
                href={action.href}
                className="link-action max-md:py-3"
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

export function Tag({ text, tone }: { text: string; tone: "signal" | "dim" | "blue" | "green" }) {
  const styles = {
    signal: "bg-[var(--color-signal-wash)] text-[var(--signal-ink)]",
    dim: "bg-[var(--color-ink-wash)] text-[var(--fg-dim)]",
    blue: "bg-[var(--color-jx-wash)] text-[var(--color-jx-deep)]",
    green: "bg-[#e8f4ee] text-[#1f7a4d]",
  }[tone];
  return (
    <span className={`whitespace-nowrap rounded-[2px] px-1.5 py-0.5 font-mono text-[0.75rem] font-normal uppercase tracking-[0.08em] ${styles}`}>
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
          ? "btn-primary px-3 py-1.5 text-xs"
          : "btn-secondary px-3 py-1.5 text-xs"
      }
    >
      {busy ? "…" : children}
    </button>
  );
}
