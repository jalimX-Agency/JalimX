"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";

import { admin, type ClientLogo } from "@/lib/admin/client";

/**
 * The logo beside a client's name, wherever the dashboard says it.
 *
 * The logos are asked for once, by the panel, and found here by the client's
 * id. A client without one gets their initials, so every row lines up.
 */

/** The first logos, kept as files of the site and named after the case study. */
const SITE_FILES = new Set(["arabian-desert-home", "families-tours", "globale-explore-tours", "villa-serena"]);

type Logos = Map<number, { url: string; own: boolean }>;

const read = (rows: ClientLogo[]): Logos =>
  new Map(
    rows.flatMap((r) => {
      const url = r.url ?? (r.case_study && SITE_FILES.has(r.case_study) ? `/clients/${r.case_study}.webp` : null);
      return url ? [[r.id, { url, own: r.own }] as const] : [];
    }),
  );

const LogosContext = createContext<{ logos: Logos | null; put: (rows: ClientLogo[]) => void }>({
  logos: null,
  put: () => {},
});

export function ClientLogosProvider({ ready, children }: { ready: boolean; children: React.ReactNode }) {
  /** Null until the answer is in: initials that turn into a logo would flash. */
  const [logos, setLogos] = useState<Logos | null>(null);
  const put = useCallback((rows: ClientLogo[]) => setLogos(read(rows)), []);

  useEffect(() => {
    if (!ready) return;
    let live = true;
    admin.clientLogos().then(
      (rows) => live && put(rows),
      // The names are still there: initials will do.
      () => live && setLogos(new Map()),
    );
    return () => {
      live = false;
    };
  }, [ready, put]);

  const value = useMemo(() => ({ logos, put }), [logos, put]);
  return <LogosContext.Provider value={value}>{children}</LogosContext.Provider>;
}

export const useClientLogos = () => useContext(LogosContext);

/** "Riad Dar Zellige" is RD, "Kasbah" is K. */
export const initials = (name: string) =>
  (name
    .replace(/^\+/, " ")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => [...w][0] ?? "")
    .join("") || "#"
  ).toUpperCase();

const SIZES = {
  xs: "h-4 w-4 rounded-[3px] text-[0.625rem]",
  sm: "h-6 w-6 rounded-[4px] text-[0.625rem]",
  md: "h-9 w-9 rounded-[6px] text-[0.75rem]",
  lg: "h-14 w-14 rounded-[8px] text-lg",
};

/** Decoration: the name is always written next to it. */
export function ClientMark({
  id,
  name,
  size = "sm",
  className = "",
}: {
  id: number | null | undefined;
  name: string | null | undefined;
  size?: keyof typeof SIZES;
  className?: string;
}) {
  const { logos } = useClientLogos();
  const url = id ? logos?.get(id)?.url : undefined;
  const [broken, setBroken] = useState<string | null>(null);
  if (!id) return null;

  const box = `inline-flex shrink-0 select-none items-center justify-center overflow-hidden align-middle ${SIZES[size]} ${className}`;
  if (url && broken !== url) {
    return (
      <span aria-hidden="true" className={`${box} bg-white ring-1 ring-inset ring-[var(--hairline)]`}>
        {/* eslint-disable-next-line @next/next/no-img-element -- a small file already, on the media host */}
        <img
          src={url}
          alt=""
          loading="lazy"
          decoding="async"
          draggable={false}
          onError={() => setBroken(url)}
          className={`h-full w-full object-contain ${size === "xs" ? "p-px" : size === "lg" ? "p-1.5" : "p-0.5"}`}
        />
      </span>
    );
  }
  return (
    <span
      aria-hidden="true"
      className={`${box} bg-[color-mix(in_oklab,var(--link)_12%,var(--panel))] font-mono font-medium leading-none text-[var(--link)]`}
    >
      {/* Drawn from data, so copying a row does not copy the initials. */}
      {logos && <span data-text={size === "xs" ? initials(name ?? "").slice(0, 1) : initials(name ?? "")} className="before:content-[attr(data-text)]" />}
    </span>
  );
}
