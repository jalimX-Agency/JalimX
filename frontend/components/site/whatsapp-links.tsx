import { formatPhone, telLink, waLink } from "@/lib/phone";

/**
 * The studio's numbers, one line each: the number dials, the label chats.
 *
 * The number used to be a WhatsApp link and nothing else, which meant a
 * visitor on a phone read a phone number they could not tap to call. Now the
 * number is a `tel:` link — the thing people expect a number to do — and the
 * chat sits beside it as a small label, so the WhatsApp route is still one tap
 * and screen readers get both. Only the digits are shown for the call, as
 * before.
 */
export function WhatsAppLinks({
  numbers,
  className,
  chatClassName,
}: {
  numbers: string[];
  className?: string;
  chatClassName?: string;
}) {
  return numbers.map((digits) => (
    <span key={digits} className="flex flex-wrap items-baseline gap-x-2">
      <a href={telLink(digits)} className={`tabular-nums ${className ?? ""}`}>
        {formatPhone(digits)}
      </a>
      <a
        href={waLink(digits)}
        target="_blank"
        rel="noopener"
        className={chatClassName ?? "font-mono text-[0.68rem] uppercase tracking-[0.12em] text-[var(--fg-faint)] hover:text-[var(--fg-dim)]"}
      >
        WhatsApp
      </a>
    </span>
  ));
}
