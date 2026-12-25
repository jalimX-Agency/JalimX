import Image from "next/image";

import type { Plate } from "@/lib/blog";

/**
 * A drawn plate: the image, its printed caption strip, and the note that says
 * how it was made. The strip is the same on the index and inside a note, so a
 * plate reads as part of the same set wherever it appears.
 */
export function BlogPlate({
  plate,
  number,
  priority = false,
  imageClassName = "aspect-[16/9]",
  sizes = "(min-width: 1024px) 1120px, 100vw",
}: {
  plate: Plate;
  /** "Plate 01", already translated. Omitted where the plate is a thumbnail. */
  number?: string;
  priority?: boolean;
  imageClassName?: string;
  sizes?: string;
}) {
  return (
    <figure className="m-0 overflow-hidden rounded-[3px] border border-[var(--hairline)] bg-white">
      <Image
        src={plate.src}
        alt={plate.alt}
        width={plate.width}
        height={plate.height}
        priority={priority}
        sizes={sizes}
        className={`w-full object-cover ${imageClassName}`}
      />
      <figcaption className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 border-t border-[var(--hairline)] bg-[var(--panel)] px-3 py-2.5">
        <span className="font-mono text-[0.66rem] uppercase tracking-[0.14em] text-[var(--fg-faint)]">
          {number ? `${number} · ` : ""}
          {plate.caption}
        </span>
        <span className="font-mono text-[0.66rem] uppercase tracking-[0.14em] text-[var(--fg-faint)]">
          {plate.note}
        </span>
      </figcaption>
    </figure>
  );
}
