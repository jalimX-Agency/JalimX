/*
 * What the client page and its four tabs are drawn with: one panel, one icon
 * set, one way of writing an amount large, one slim bar. A row that opens
 * something ends in the same chevron on every tab.
 */

/** The box every list and form of the page sits in. */
export const PANEL = "overflow-hidden rounded-[6px] border border-[var(--hairline)] bg-[var(--panel)]";

/** The strip at the top of a panel. */
export const PANEL_HEAD =
  "flex min-h-14 flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-[var(--hairline)] px-4 py-2.5 sm:px-5";

/** A whole row that opens a dialog. The focus ring sits inside: the panel clips what leaves it. */
export const ROW =
  "group w-full px-4 py-3.5 text-left transition-colors hover:bg-[color-mix(in_oklab,var(--link)_4%,transparent)] focus-visible:-outline-offset-2 sm:px-5";

/** Names the columns of a list, from the width where it has columns. */
export const COLUMN_HEAD =
  "border-b border-[var(--hairline)] bg-[var(--ground)] px-5 py-2 font-mono text-[0.75rem] uppercase tracking-[0.08em] text-[var(--fg-faint)]";

const PATHS = {
  work: <path d="M2 5.5h12v8H2zM5.5 5.5v-2a1 1 0 0 1 1-1h3a1 1 0 0 1 1 1v2M2 9h12" />,
  money: <path d="M3.5 1.5h9v13l-2.25-1.5L8 14.5 5.75 13 3.5 14.5zM6 5.5h4M6 8.5h4" />,
  login: <path d="M10.5 8.5a3 3 0 1 0-2.8-2L2.5 11.7v2h2.6v-1.8h1.8v-1.8l1-1a3 3 0 0 0 2.6-.6zM11 5h.01" />,
  details: <path d="M2 3h12v10H2zM5.7 7.6a1.2 1.2 0 1 0 0-2.4 1.2 1.2 0 0 0 0 2.4zM3.8 10.8c.2-1.1 1-1.6 1.9-1.6s1.7.5 1.9 1.6M10 6.5h2M10 9.5h2" />,
  person: <path d="M8 7.5a2.7 2.7 0 1 0 0-5.4 2.7 2.7 0 0 0 0 5.4zM2.8 14c.3-2.7 2.4-4.2 5.2-4.2s4.9 1.5 5.2 4.2" />,
  mail: <path d="M1.8 3.5h12.4v9H1.8zM2 4l6 4.7L14 4" />,
  phone: <path d="M3 2h2.7l1.2 3.2-1.6 1.1a8 8 0 0 0 4.4 4.4l1.1-1.6L14 10.3V13a1 1 0 0 1-1 1C7 14 2 9 2 3a1 1 0 0 1 1-1z" />,
  pin: <path d="M8 14.5s4.8-4.3 4.8-8a4.8 4.8 0 1 0-9.6 0c0 3.7 4.8 8 4.8 8zM8 8a1.6 1.6 0 1 0 0-3.2A1.6 1.6 0 0 0 8 8z" />,
  globe: <path d="M8 14.2A6.2 6.2 0 1 0 8 1.8a6.2 6.2 0 0 0 0 12.4zM1.8 8h12.4M8 1.8c2 2 2.6 4 2.6 6.2S10 12.2 8 14.2C6 12.2 5.4 10.2 5.4 8S6 3.8 8 1.8z" />,
  copy: <path d="M5.5 5.5h8v8h-8zM10.5 5.5v-3h-8v8h3" />,
  check: <path d="M3 8.5l3.2 3.2L13 4.8" />,
  chevron: <path d="M6 3.5L10.5 8 6 12.5" />,
  pencil: <path d="M10.8 2.7l2.5 2.5-7.8 7.8-3 .5.5-3z" />,
  remove: <path d="M4 4l8 8M12 4l-8 8" />,
  plus: <path d="M8 3v10M3 8h10" />,
  search: <path d="M7 11.5a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9zM10.3 10.3L14 14" />,
  chat: <path d="M2 13.8l.9-3A5.7 5.7 0 1 1 5.2 13zM5.8 7h4.4M5.8 9.3h2.6" />,
  file: <path d="M9.5 1.8H4a.8.8 0 0 0-.8.8v10.8c0 .4.4.8.8.8h8c.4 0 .8-.4.8-.8V5.1zM9.5 1.8v3.3h3.3M5.7 8.3h4.6M5.7 10.8h4.6" />,
  task: <path d="M2.5 2.5h11v11h-11zM5.2 8.2l2 2 3.7-4.2" />,
  team: <path d="M6 7.3a2.3 2.3 0 1 0 0-4.6 2.3 2.3 0 0 0 0 4.6zM1.8 13c.2-2.3 1.9-3.6 4.2-3.6s4 1.3 4.2 3.6M10.4 2.9a2.3 2.3 0 0 1 0 4.3M11.7 9.6c1.5.4 2.4 1.6 2.6 3.4" />,
  eye: <path d="M1.5 8S3.8 3.8 8 3.8 14.5 8 14.5 8 12.2 12.2 8 12.2 1.5 8 1.5 8zM8 9.8a1.8 1.8 0 1 0 0-3.6 1.8 1.8 0 0 0 0 3.6z" />,
  download: <path d="M8 2v7.5M4.8 6.6L8 9.8l3.2-3.2M2.5 12.8h11" />,
  play: <path d="M5 3l7.5 5L5 13z" />,
  pause: <path d="M5.5 3.5v9M10.5 3.5v9" />,
  send: <path d="M14 2L7.3 8.7M14 2l-4.3 12-2.4-5.3L2 6.3z" />,
} as const;

export type IconName = keyof typeof PATHS;

/** Always beside a word, or on a button that carries its own label. */
export function Icon({ name, className = "size-4" }: { name: IconName; className?: string }) {
  return (
    <svg
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.3}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
    >
      {PATHS[name]}
    </svg>
  );
}

/** Says the row opens, and leans that way under the pointer. */
export const RowChevron = ({ className = "" }: { className?: string }) => (
  <Icon
    name="chevron"
    className={`size-3.5 text-[var(--fg-faint)] transition-transform group-hover:translate-x-0.5 group-hover:text-[var(--link)] ${className}`}
  />
);

/** A share of a whole. The numbers are always written beside it. */
export function Bar({ value, of, done, className = "" }: { value: number; of: number; done?: boolean; className?: string }) {
  const share = of > 0 ? Math.min(100, Math.max(0, (value / of) * 100)) : 0;
  return (
    <span aria-hidden="true" className={`block h-1 overflow-hidden rounded-full bg-[var(--hairline)] ${className}`}>
      <span
        className={`block h-full rounded-full ${done ? "bg-[#2f9163]" : "bg-[var(--color-jx)]"}`}
        style={{ width: `${share}%` }}
      />
    </span>
  );
}

/** One of the figures under the client's name. The whole cell opens its tab. */
export function Figure({
  label,
  value,
  unit,
  note,
  hot,
  onOpen,
  action,
  children,
}: {
  label: string;
  value: string;
  unit?: string;
  note?: React.ReactNode;
  /** Something here needs doing. */
  hot?: boolean;
  onOpen: () => void;
  /** The button that settles it. Beside the note, or under it where there is no room. */
  action?: React.ReactNode;
  /** A bar. */
  children?: React.ReactNode;
}) {
  return (
    <div className="relative flex min-w-0 flex-col bg-[var(--panel)] px-4 py-3 transition-colors hover:bg-[color-mix(in_oklab,var(--link)_4%,var(--panel))] sm:px-5 sm:py-4">
      <button
        type="button"
        onClick={onOpen}
        className="text-left after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-[var(--color-signal)] max-md:!min-h-0"
      >
        <span className="block text-xs text-[var(--fg-dim)]">{label}</span>
        <span
          className={`mt-1 block font-display text-xl font-semibold leading-tight tabular-nums sm:text-2xl ${hot ? "text-[var(--signal-ink)]" : ""}`}
        >
          {value}
          {unit && <span className="ml-1 font-sans text-xs font-normal text-[var(--fg-dim)]">{unit}</span>}
        </span>
      </button>
      <span className="mt-1 flex flex-wrap items-center justify-between gap-x-3 gap-y-2 text-xs text-[var(--fg-dim)]">
        {note && <span>{note}</span>}
        {action}
      </span>
      {children}
    </div>
  );
}
