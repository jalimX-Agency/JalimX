import { formatPhone, waLink } from "@/lib/phone";

/**
 * The three ways in, each labelled with what it is for.
 *
 * The page used to list the numbers under "or directly" at the bottom of a
 * column, which told a visitor they existed and nothing about which one to use.
 * A buyer at the moment of deciding wants to know whether the call is a call,
 * whether the chat is a chat, and which one takes a document. So each channel
 * is named, carries the number that belongs to it, and says in one line what
 * happens on it.
 */

export type DirectLine = {
  key: string;
  label: string;
  value: string;
  href: string;
  note: string;
  external?: boolean;
};

export function DirectLines({ lines }: { lines: readonly DirectLine[] }) {
  return (
    <ul
      className={`grid gap-px overflow-hidden rounded-lg border border-[var(--hairline)] bg-[var(--hairline)] ${
        lines.length === 3 ? "sm:grid-cols-3" : "sm:grid-cols-2"
      }`}
    >
      {lines.map((line) => (
        <li key={line.key} className="bg-[var(--bg)] p-5 sm:p-6">
          <p className="font-mono text-[0.62rem] uppercase tracking-[0.14em] text-[var(--fg-faint)]">
            {line.label}
          </p>
          <a
            href={line.href}
            {...(line.external
              ? { target: "_blank", rel: "noopener noreferrer" }
              : {})}
            className="mt-2 block tabular-nums text-[var(--link)] underline-offset-4 hover:underline"
          >
            {line.value}
          </a>
          <p className="mt-2 text-sm leading-relaxed text-[var(--fg-dim)]">
            {line.note}
          </p>
        </li>
      ))}
    </ul>
  );
}

/** The two numbers and the address, as rows rather than as a bare list. */
export function directLines({
  email,
  phone,
  whatsapp,
  labels,
}: {
  email?: string;
  phone?: string;
  whatsapp: readonly string[];
  labels: {
    call: string;
    callNote: string;
    whatsapp: string;
    whatsappNote: string;
    callAlsoWhatsapp: string;
    email: string;
    emailNote: string;
  };
}): DirectLine[] {
  const lines: DirectLine[] = [];

  const digitsOf = (value: string) => value.replace(/\D/g, "");
  const callDigits = phone ? digitsOf(phone) : "";
  const alsoChats = Boolean(callDigits) && whatsapp.includes(callDigits);

  if (phone) {
    lines.push({
      key: "call",
      label: labels.call,
      value: phone,
      href: `tel:${phone.replace(/[^\d+]/g, "")}`,
      // The dashboard lists the calling number among the WhatsApp numbers
      // too. Saying so beats printing the same number twice under two labels.
      note: alsoChats ? `${labels.callNote} ${labels.callAlsoWhatsapp}` : labels.callNote,
    });
  }

  whatsapp.filter((digits) => digits !== callDigits).forEach((digits, i) => {
    lines.push({
      key: `whatsapp-${i}`,
      label: labels.whatsapp,
      value: formatPhone(digits),
      href: waLink(digits),
      note: labels.whatsappNote,
      external: true,
    });
  });

  if (email) {
    lines.push({
      key: "email",
      label: labels.email,
      value: email,
      href: `mailto:${email}`,
      note: labels.emailNote,
    });
  }

  return lines;
}
