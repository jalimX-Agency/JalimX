import Image from "next/image";

type T = (key: string) => string;

const frame = "overflow-hidden rounded-[6px] border border-[var(--fg)] bg-white";

function Browser({ src, alt, ratio }: { src: string; alt: string; ratio: string }) {
  return (
    <div className={frame}>
      <div className="flex h-[26px] items-center gap-1.5 border-b border-[var(--fg)] bg-[var(--color-paper)] px-2.5" aria-hidden="true">
        {[0, 1, 2].map((i) => (
          <i key={i} className="block h-2 w-2 rounded-full border border-[var(--fg)]" />
        ))}
      </div>
      <Image
        src={src}
        alt={alt}
        width={1280}
        height={800}
        sizes="(min-width: 768px) 480px, 90vw"
        className={`block w-full object-cover object-top ${ratio}`}
      />
    </div>
  );
}

const grid =
  "bg-white bg-[linear-gradient(#e6ebee_1px,transparent_1px),linear-gradient(90deg,#e6ebee_1px,transparent_1px)] bg-[length:32px_32px]";

export function ServiceVisual({ slug, t }: { slug: string; t: T }) {
  if (slug === "web-development") {
    return (
      <div>
        <Browser src="/work/globale-explore-tours-desktop.jpg" alt={t("idx.clientAlt")} ratio="aspect-[16/10]" />
        <div className="relative -mt-14 ml-auto w-[38%]">
          <Browser src="/work/arabian-desert-home-desktop.jpg" alt={t("idx.clientAlt")} ratio="aspect-[4/3]" />
        </div>
      </div>
    );
  }

  if (slug === "brand-identity") {
    return (
      <div className={`rounded-[6px] border border-[var(--fg)] p-7 ${grid}`}>
        <Image src="/brand/jx-mark.svg" alt="" width={200} height={118} className="mx-auto my-1.5 h-auto w-[70%]" />
        <div className="mt-5 flex gap-2.5" aria-hidden="true">
          {["#141414", "#2e7fb8", "#e8823a", "#f6f6f4"].map((c) => (
            <i key={c} className="block h-[54px] flex-1 rounded-[4px] border border-[var(--fg)]" style={{ background: c }} />
          ))}
        </div>
        <div className="mt-5 flex items-end justify-between">
          <span className="font-display text-6xl font-semibold leading-none">Aa</span>
          <span className="font-mono text-[0.72rem] tracking-[0.1em] text-[var(--fg-dim)]">{t("idx.display")}</span>
        </div>
      </div>
    );
  }

  if (slug === "content-social") {
    return (
      <div className="grid grid-cols-3 gap-4 md:px-5">
        {(["script", "shoot", "edit"] as const).map((k, i) => (
          <div
            key={k}
            className={`relative aspect-[9/16] overflow-hidden rounded-[18px] border border-[var(--fg)] bg-[var(--color-paper)] ${i === 1 ? "mt-8" : ""}`}
          >
            <b className="absolute left-3 top-3 font-mono text-[0.62rem] font-medium uppercase tracking-[0.1em]">
              {t(`idx.${k}`)}
            </b>
            <span
              aria-hidden="true"
              className="absolute left-1/2 top-[44%] h-0 w-0 -translate-x-[30%] -translate-y-1/2 border-y-[14px] border-l-[22px] border-y-transparent border-l-[var(--fg)]"
            />
            <span aria-hidden="true" className="absolute inset-x-3 bottom-3.5 h-1.5 rounded-[3px] bg-[var(--hairline)]">
              <span className="absolute inset-y-0 left-0 w-2/5 rounded-[3px] bg-[var(--color-signal)]" />
            </span>
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="rounded-[6px] border border-[var(--fg)] bg-white p-5">
      <div className="flex justify-between rounded-full border border-[var(--fg)] px-5 py-3 text-[1.05rem]">
        <span>{t("idx.searchQuery")}</span>
        <span className="hidden font-mono text-[0.72rem] uppercase tracking-[0.12em] sm:inline">{t("idx.search")}</span>
      </div>
      {[0, 1, 2].map((i) =>
        i === 1 ? (
          <div key={i} className="-mx-5 mt-3.5 border-l-[5px] border-[var(--color-signal)] bg-[var(--color-signal-wash)] px-5 py-4">
            <i className="font-mono text-[0.62rem] uppercase not-italic tracking-[0.1em] text-[var(--signal-ink)]">
              {t("idx.after")}
            </i>
            <b className="block font-display text-lg font-semibold">{t("idx.yours")}</b>
            <span className="text-[0.8rem] text-[var(--fg-dim)]">{t("idx.yoursLine")}</span>
          </div>
        ) : (
          <div key={i} className="border-b border-[var(--hairline)] py-4 last:border-b-0">
            <b className="block font-display text-lg font-semibold">{t("idx.another")}</b>
            <span className="text-[0.8rem] text-[var(--fg-dim)]">example.com</span>
          </div>
        )
      )}
    </div>
  );
}
