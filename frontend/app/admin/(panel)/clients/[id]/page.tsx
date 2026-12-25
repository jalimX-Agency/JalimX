"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";

import { ClientLogoEdit } from "@/components/admin/client-logo-edit";
import { useAdminUser } from "@/app/admin/(panel)/layout";
import { useConfirm } from "@/components/admin/confirm";
import { ClientForm } from "@/components/admin/client-form";
import { Documents } from "@/components/admin/documents";
import { WorkExpenses } from "@/components/admin/work-expenses";
import { Engagements } from "@/components/admin/engagements";
import { Logins } from "@/components/admin/logins";
import { usePageName } from "@/components/admin/page-name";
import { PageSkeleton, PanelsSkeleton } from "@/components/admin/skeleton";
import { useToast } from "@/components/admin/toast";
import { admin, can, isSignedOut, type BillingDocument, type Client, type DocumentType, type Engagement } from "@/lib/admin/client";

const money = (amount: number, currency: string) =>
  `${amount.toLocaleString("en-GB", { minimumFractionDigits: amount % 1 ? 2 : 0 })} ${currency}`;

/* Small bordered mono buttons, the same gesture as Today's quick actions. */
const ACT =
  "btn-secondary";
const ACT_HOT =
  "btn-secondary border-[var(--color-signal)] bg-[var(--color-signal-wash)] text-[var(--signal-ink)]";
const CHIP =
  "rounded-full px-2 py-0.5 font-mono text-[0.75rem] uppercase tracking-[0.08em]";
const CHIP_N = `${CHIP} bg-[var(--color-ink-wash)] text-[var(--fg-dim)]`;
const CHIP_DUE = `${CHIP} bg-[var(--color-signal-wash)] text-[var(--signal-ink)]`;

/**
 * One client, one page.
 *
 * Everything about them lives here — how to reach them, the work, and the
 * details an invoice needs — because chasing a client across three screens
 * to answer one question is how a dashboard becomes something you avoid.
 * The tabs swap a section in place; they are not links, and nothing is
 * fetched again when you move between them.
 */

const TABS = ["Work", "Money", "Logins", "Details"] as const;
type Tab = (typeof TABS)[number];

export default function ClientPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [client, setClient] = useState<Client | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("Work");
  const user = useAdminUser();
  const [detailsDirty, setDetailsDirty] = useState(false);
  /* Bump a signal to ask a tab to open its add form after switching to it. */
  const [workSignal, setWorkSignal] = useState(0);
  const [loginSignal, setLoginSignal] = useState(0);
  const [docOpen, setDocOpen] = useState<number | null>(null);
  usePageName(client?.name);
  const [docSignal, setDocSignal] = useState<{ type: DocumentType; n: number }>({ type: "invoice", n: 0 });
  const [reminding, setReminding] = useState(false);

  /* The Money page's "+ Invoice" arrives here with ?new=invoice: open the new invoice at once. */
  const deepLinked = useRef(false);
  useEffect(() => {
    if (!client || deepLinked.current) return;
    deepLinked.current = true;
    const docId = Number(new URLSearchParams(window.location.search).get("doc"));
    if (docId) {
      window.history.replaceState(null, "", window.location.pathname);
      const t = setTimeout(() => {
        setTab("Money");
        setDocOpen(docId);
      }, 0);
      return () => clearTimeout(t);
    }
    // The inbox sends people here for what a template can carry.
    const asked = TABS.find((t) => t.toLowerCase() === new URLSearchParams(window.location.search).get("tab"));
    if (asked) {
      window.history.replaceState(null, "", window.location.pathname);
      const t = setTimeout(() => setTab(asked), 0);
      return () => clearTimeout(t);
    }
    if (new URLSearchParams(window.location.search).get("new") === "invoice") {
      window.history.replaceState(null, "", window.location.pathname);
      const t = setTimeout(() => {
        setTab("Money");
        setDocSignal((s) => ({ type: "invoice", n: s.n + 1 }));
      }, 0);
      return () => clearTimeout(t);
    }
  }, [client]);
  const ask = useConfirm();
  const toast = useToast();

  /* The tabs keep their own lists; the page above them reads the same ones,
     so new work or a new invoice shows everywhere without a refresh. */
  const workChanged = useCallback(
    (engagements: Engagement[]) => setClient((c) => (c && c.engagements !== engagements ? { ...c, engagements } : c)),
    [],
  );
  const papersChanged = useCallback(
    (documents: BillingDocument[]) => setClient((c) => (c && c.documents !== documents ? { ...c, documents } : c)),
    [],
  );
  const [invoiced, setInvoiced] = useState<BillingDocument | null>(null);

  useEffect(() => {
    let live = true;
    admin.client(id).then(
      (c) => live && setClient(c),
      (e) =>
        live &&
        !isSignedOut(e) &&
        setError(e.status === 404 ? "This client no longer exists." : e.message),
    );
    return () => {
      live = false;
    };
  }, [id]);

  if (error) {
    return (
      <p role="alert" className="text-sm text-[var(--signal-ink)]">
        {error}
      </p>
    );
  }
  if (!client) {
    return (
      <PageSkeleton>
        <PanelsSkeleton panels={2} />
      </PageSkeleton>
    );
  }

  async function remove() {
    if (!client) return;
    if (
      !(await ask({
        title: `Delete ${client.name}?`,
        body: [
          "Everything written about them goes too: their work, files and logins.",
          "A client who has been quoted or invoiced cannot be deleted — the paperwork has to stay.",
        ],
        confirmLabel: "Delete client",
        tone: "danger",
      }))
    ) {
      return;
    }
    try {
      await admin.removeClient(client.id);
      toast.success(`${client.name} deleted.`);
      router.push("/admin/clients");
    } catch (e) {
      /*
       * The API refuses to delete a client who has been billed, and says
       * why. Swallowing that would leave the button looking broken.
       */
      toast.error(e, "Could not delete them.");
    }
  }

  /*
   * Logins only appear once they could exist: a client whose work never
   * involves signing in anywhere does not need a tab about passwords.
   */
  const needsLogins =
    can(user, "logins.view") &&
    ((client.credentials?.length ?? 0) > 0 ||
      (client.engagements ?? []).some((e) => e.work_types.some((t) => t.needs_logins)));
  // A role without money sees no Money tab; the API sends none either.
  const seesMoney = can(user, "money.view");
  const canManageMoney = can(user, "money.manage");

  const reach = [
    client.contact_name,
    client.email,
    client.phone,
    client.city,
  ].filter(Boolean) as string[];

  /*
   * The line you read before anything else on the page: what they owe, how
   * late it is, and what is running. Owed money counts issued invoices only
   * — a quote is a hope, not a debt.
   */
  const docs = client.documents ?? [];
  const owed = docs.filter(
    (d) => d.type === "invoice" && d.status === "sent" && Number(d.totals.due) > 0,
  );
  const outstanding = owed.reduce((sum, d) => sum + Number(d.totals.due), 0);
  const today = new Date().toISOString().slice(0, 10);
  const lateDays = owed.reduce((max, d) => {
    if (!d.due_date || d.due_date >= today) return max;
    return Math.max(max, Math.floor((Date.parse(today) - Date.parse(d.due_date)) / 86400000));
  }, 0);
  const running = (client.engagements ?? []).filter((e) => e.status === "active").length;
  const loginCount = client.credentials?.length ?? 0;
  const since = new Date(client.created_at).toLocaleDateString("en-GB", {
    month: "short",
    year: "numeric",
  });
  /* What a reminder chases: every late invoice, or all that is owed when none is late yet. */
  const lateOnes = owed.filter((d) => d.due_date && d.due_date < today);
  const chase = [...(lateOnes.length ? lateOnes : owed)].sort((a, b) =>
    (a.due_date ?? "9999").localeCompare(b.due_date ?? "9999"),
  );
  const chased = chase.reduce((sum, d) => sum + Number(d.totals.due), 0);
  const spared = owed.filter((d) => !chase.includes(d));

  async function remind() {
    if (!client || chase.length === 0) return;
    const many = chase.length > 1;
    const lineOf = (d: BillingDocument) => `${d.number}: ${money(Number(d.totals.due), d.currency)}`;
    const ok = await ask({
      title: many
        ? `Send ${client.name} ${chase.length} reminders on WhatsApp?`
        : `Remind ${client.name} on WhatsApp?`,
      body: [
        many
          ? `One message for each ${lateOnes.length ? "late" : "unpaid"} invoice, sent now:`
          : `A payment reminder goes out now${client.phone ? ` to ${client.phone}` : ""}:`,
        ...chase.map((d) => {
          const last = d.last_reminded_at
            ? ` (last reminded ${new Date(d.last_reminded_at).toLocaleDateString("en-GB", { day: "numeric", month: "short" })})`
            : "";
          return `${lineOf(d)}${last}`;
        }),
        ...(spared.length ? [`Not due yet, so left out: ${spared.map(lineOf).join(", ")}.`] : []),
      ],
      confirmLabel: many ? `Send ${chase.length} reminders` : "Send reminder",
    });
    if (!ok) return;
    setReminding(true);
    const sent: string[] = [];
    try {
      for (const d of chase) {
        await admin.remindDocument(d.id);
        sent.push(d.number ?? "");
      }
      toast.success(sent.length > 1 ? `${sent.length} reminders sent on WhatsApp.` : "Reminder sent on WhatsApp.");
    } catch (e) {
      toast.error(
        e,
        sent.length ? `Sent for ${sent.join(", ")}, then it stopped.` : "Could not send the reminder.",
      );
    } finally {
      setReminding(false);
    }
  }

  /*
   * The page is as wide as the window and each panel decides for itself.
   * Work is a form with three columns and a list of files beside it, and
   * squeezing that into a reading measure wasted half the screen.
   */
  return (
    <div className="w-full">
      <Link
        href="/admin/clients"
        className="tap-link font-mono text-[0.75rem] uppercase tracking-[0.14em] text-[var(--fg-faint)] hover:text-[var(--fg)]"
      >
        ← Clients
      </Link>

      <div className="mt-2 flex flex-wrap items-end justify-between gap-x-6 gap-y-1 sm:mt-6">
        <div className="flex min-w-0 items-start gap-4">
          <ClientLogoEdit client={client} canEdit={can(user, "clients.manage")} />
          <div className="min-w-0 pt-1.5">
            <h1 className="page-title">{client.name}</h1>
            {client.legal_name && client.legal_name !== client.name && (
              <p className="mt-1 text-sm text-[var(--fg-dim)]">{client.legal_name}</p>
            )}
          </div>
        </div>

        {client.lead_id && (
          <Link
            href={`/admin/leads/${client.lead_id}`}
            className="text-sm text-[var(--link)] underline-offset-4 hover:underline"
          >
            From enquiry ↗
          </Link>
        )}
      </div>

      {/* The line you read before picking up the phone. Email and number are
          live links, so the page is also the way you get in touch. */}
      <div className="mt-2 flex flex-wrap items-center gap-x-4 text-sm sm:mt-5 sm:gap-y-2 text-[var(--fg-dim)]">
        {client.contact_name && <span>{client.contact_name}</span>}
        {client.email && (
          <a
            href={`mailto:${client.email}`}
            className="tap-link break-all text-[var(--link)] underline-offset-4 hover:underline"
          >
            {client.email}
          </a>
        )}
        {client.phone && (
          <a
            href={`tel:${client.phone.replace(/[^\d+]/g, "")}`}
            className="tap-link tabular-nums text-[var(--link)] underline-offset-4 hover:underline"
          >
            {client.phone}
          </a>
        )}
        {client.city && <span>{client.city}</span>}
        {reach.length === 0 && <span className="text-[var(--fg-faint)]">No contact details yet</span>}
        {!client.ice && (
          <span className="font-mono text-[0.75rem] uppercase tracking-[0.12em] text-[var(--signal-ink)]">
            No ICE
          </span>
        )}
        {client.website && (
          <a
            href={client.website}
            target="_blank"
            rel="noreferrer"
            className="tap-link text-[var(--link)] underline-offset-4 hover:underline"
          >
            {client.website.replace(/^https?:\/\//, "")} ↗
          </a>
        )}
      </div>

      {/* What needs you here, before any tab: the debt in orange, the rest quiet. */}
      {(outstanding > 0 || running > 0 || loginCount > 0) && (
        <p className="mt-2 max-w-3xl text-[0.95rem] leading-relaxed sm:mt-5">
          {outstanding > 0 && (
            <span className="font-medium text-[var(--signal-ink)]">
              They owe you {money(outstanding, client.currency)}
              {lateDays > 0 ? `, ${lateDays} ${lateDays === 1 ? "day" : "days"} late` : ""}.{" "}
            </span>
          )}
          <span className="text-[var(--fg-dim)]">
            {[
              running > 0 ? `${running} ${running === 1 ? "piece" : "pieces"} of work running` : null,
              loginCount > 0 ? `${loginCount} ${loginCount === 1 ? "login" : "logins"} kept` : null,
              `client since ${since}`,
            ]
              .filter(Boolean)
              .join(" · ")}
          </span>
        </p>
      )}

      {/* The things you actually do from a client's page, one click each. */}
      <div className="-mx-4 mt-3 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none] *:shrink-0 sm:mx-0 sm:mt-4 sm:flex-wrap sm:px-0">
        {canManageMoney && chase.length > 0 && (
          <button type="button" onClick={remind} disabled={reminding} className={ACT_HOT}>
            Remind · {money(chased, client.currency)}
            {chase.length > 1 ? ` on ${chase.length} invoices` : ""}
          </button>
        )}
        {seesMoney && (
          <>
            <button
              type="button"
              onClick={() => {
                setTab("Money");
                setDocSignal((s) => ({ type: "invoice", n: s.n + 1 }));
              }}
              className={ACT}
            >
              + Invoice
            </button>
            <button
              type="button"
              onClick={() => {
                setTab("Money");
                setDocSignal((s) => ({ type: "quote", n: s.n + 1 }));
              }}
              className={ACT}
            >
              + Quote
            </button>
          </>
        )}
        <button
          type="button"
          onClick={() => {
            setTab("Work");
            setWorkSignal((n) => n + 1);
          }}
          className={ACT}
        >
          + Work
        </button>
        {needsLogins && (
          <button
            type="button"
            onClick={() => {
              setTab("Logins");
              setLoginSignal((n) => n + 1);
            }}
            className={ACT}
          >
            + Login
          </button>
        )}
      </div>

      <div
        role="tablist"
        aria-label="This client"
        className="-mx-4 mt-3 flex gap-5 overflow-x-auto border-b px-4 [scrollbar-width:none] *:shrink-0 sm:mx-0 sm:mt-8 sm:flex-wrap sm:gap-6 sm:px-0 border-[var(--hairline)]"
      >
        {TABS.filter((t) => (t !== "Logins" || needsLogins) && (t !== "Money" || seesMoney)).map((t) => (
          <button
            key={t}
            type="button"
            role="tab"
            aria-selected={tab === t}
            onClick={() => setTab(t)}
            className={`flex sm:-mb-px items-center gap-2 border-b px-1 pb-3 font-mono text-[0.75rem] uppercase tracking-[0.14em] transition-colors ${
              tab === t
                ? "border-[var(--fg)] text-[var(--fg)]"
                : "border-transparent text-[var(--fg-faint)] hover:text-[var(--fg)]"
            }`}
          >
            {t}
            {/* Each tab says what it holds, so the problem is visible from anywhere. */}
            {t === "Work" && running > 0 && <span className={CHIP_N}>{running} running</span>}
            {t === "Money" && outstanding > 0 && (
              <span className={CHIP_DUE}>{money(outstanding, client.currency)} due</span>
            )}
            {t === "Logins" && loginCount > 0 && <span className={CHIP_N}>{loginCount}</span>}
            {t === "Details" && detailsDirty && (
              <span
                aria-label="unsaved"
                className="inline-block h-1.5 w-1.5 rounded-full bg-[var(--color-signal)] align-middle"
              />
            )}
          </button>
        ))}
      </div>

      {/* Both panels stay mounted: switching tabs must not throw away a half
          typed note or a half filled form. */}
      <div className="mt-5 sm:mt-8" hidden={tab !== "Work"}>
        <Engagements client={client} signalNew={workSignal} onRows={workChanged} onInvoiced={setInvoiced} />
      </div>

      {seesMoney && (
        <div className="mt-5 sm:mt-8" hidden={tab !== "Money"}>
          <Documents
            client={client}
            signalStart={docSignal}
            openDoc={docOpen}
            incoming={invoiced}
            onRows={papersChanged}
          />
          <WorkExpenses client={client} canManage={canManageMoney} />
        </div>
      )}

      {needsLogins && (
        <div className="mt-5 sm:mt-8" hidden={tab !== "Logins"}>
          <Logins client={client} signalNew={loginSignal} />
        </div>
      )}

      <div hidden={tab !== "Details"}>
        <div className="mt-8">
          <ClientForm
            key={client.id}
            client={client}
            onSaved={(next) => setClient((c) => ({ ...c, ...next }))}
            onDirtyChange={setDetailsDirty}
          />
        </div>

        <p className="mt-6 max-w-[60ch] text-xs text-[var(--fg-faint)]">
          Nothing is saved until you say so: the Save bar only appears once
          something actually changed.
        </p>

        {/* Below everything, behind a hairline, with its cost spelled out:
            deleting is rare and should never sit next to Save. */}
        <div className="mt-8 flex flex-wrap items-center justify-between gap-4 border-t border-[var(--hairline)] pt-5 pb-4">
          <p className="max-w-[60ch] text-xs text-[var(--fg-faint)]">
            Deleting removes the client and everything tied to them. A client
            who has been quoted or invoiced cannot be deleted — the paperwork
            has to stay.
          </p>
          <button
            type="button"
            onClick={remove}
            className="text-xs text-[var(--signal-ink)] hover:text-[var(--signal-ink)]"
          >
            Delete this client
          </button>
        </div>
      </div>
    </div>
  );
}
