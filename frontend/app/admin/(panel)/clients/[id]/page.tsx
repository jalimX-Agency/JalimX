"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from "react";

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
/* Four of them share one row on a phone, none half off the edge. */
const ACT_ADD = "btn-secondary max-sm:flex-1 max-sm:whitespace-nowrap max-sm:px-1 max-sm:text-[0.8125rem]";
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
  const [tab, showTab] = useState<Tab>("Work");
  /* The tab lives in the address, so a refresh or a shared link lands on it. */
  const setTab = useCallback((next: Tab) => {
    showTab(next);
    const url = new URL(window.location.href);
    if (next === "Work") url.searchParams.delete("tab");
    else url.searchParams.set("tab", next.toLowerCase());
    window.history.replaceState(null, "", url);
  }, []);
  const [attempt, setAttempt] = useState(0);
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
  }, [client, setTab]);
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
  /* A draft made from a piece of work opens where it is finished. */
  const openInvoiced = useCallback(
    (doc: BillingDocument) => {
      setInvoiced(doc);
      setTab("Money");
      setDocOpen(doc.id);
    },
    [setTab],
  );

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
  }, [id, attempt]);

  if (error) {
    return (
      <div>
        <p role="alert" className="text-sm text-[var(--signal-ink)]">
          {error}
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            className={ACT}
            onClick={() => {
              setError(null);
              setAttempt((n) => n + 1);
            }}
          >
            Try again
          </button>
          <Link href="/admin/clients" className={ACT}>
            All clients
          </Link>
        </div>
      </div>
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
   * Whoever keeps logins always finds the tab: hidden until a kind of work
   * asked for it, there was no way to add the first one. A role that only
   * reads them sees it once there is something to read.
   */
  const canManageLogins = can(user, "logins.manage");
  const needsLogins = can(user, "logins.view") && (canManageLogins || (client.credentials?.length ?? 0) > 0);
  const canManage = can(user, "clients.manage");
  // A role without money sees no Money tab; the API sends none either.
  const seesMoney = can(user, "money.view");
  const canManageMoney = can(user, "money.manage");

  const reach = [client.contact_name, client.email, client.phone, client.city].filter(Boolean) as string[];
  const otherPhones = (client.phones ?? []).filter((p) => p.number !== client.phone);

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
  // The day here, not in London: "en-CA" writes it as 2026-12-30.
  const today = new Date().toLocaleDateString("en-CA");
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
    if (!client.phone) {
      setTab("Details");
      toast.error("There is no number to remind them on. Add one under Phones, save, then remind.");
      return;
    }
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

  const tabs = TABS.filter((t) => (t !== "Logins" || needsLogins) && (t !== "Money" || seesMoney));

  /** Arrow keys walk the tabs, the way a screen reader says they do. */
  function moveTab(e: KeyboardEvent) {
    const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const next = tabs[(tabs.indexOf(tab) + step + tabs.length) % tabs.length];
    setTab(next);
    document.getElementById(`tab-${next}`)?.focus();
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
        {otherPhones.map((p) => (
          <a
            key={p.id ?? p.number}
            href={`tel:${p.number.replace(/[^\d+]/g, "")}`}
            className="tap-link tabular-nums text-[var(--link)] underline-offset-4 hover:underline"
          >
            {p.label ? `${p.label} ` : ""}
            {p.number}
          </a>
        ))}
        {client.city && <span>{client.city}</span>}
        {reach.length === 0 && <span className="text-[var(--fg-faint)]">No contact details yet</span>}
        {!client.ice && canManage && (
          <button
            type="button"
            onClick={() => {
              setTab("Details");
              setTimeout(() => document.getElementById("client-ice")?.focus(), 50);
            }}
            className="tap-link text-[var(--signal-ink)] underline-offset-4 hover:underline"
          >
            Add their ICE
          </button>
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
      <div className="mt-3 flex flex-wrap gap-2 sm:mt-4">
        {canManageMoney && chase.length > 0 && (
          <button type="button" onClick={remind} disabled={reminding} className={`${ACT_HOT} max-sm:w-full`}>
            Remind · {money(chased, client.currency)}
            {chase.length > 1 ? ` on ${chase.length} invoices` : ""}
          </button>
        )}
        {canManageMoney && (
          <>
            <button
              type="button"
              onClick={() => {
                setTab("Money");
                setDocSignal((s) => ({ type: "invoice", n: s.n + 1 }));
              }}
              className={ACT_ADD}
            >
              + Invoice
            </button>
            <button
              type="button"
              onClick={() => {
                setTab("Money");
                setDocSignal((s) => ({ type: "quote", n: s.n + 1 }));
              }}
              className={ACT_ADD}
            >
              + Quote
            </button>
          </>
        )}
        {canManage && (
          <button
            type="button"
            onClick={() => {
              setTab("Work");
              setWorkSignal((n) => n + 1);
            }}
            className={ACT_ADD}
          >
            + Work
          </button>
        )}
        {canManageLogins && needsLogins && (
          <button
            type="button"
            onClick={() => {
              setTab("Logins");
              setLoginSignal((n) => n + 1);
            }}
            className={ACT_ADD}
          >
            + Login
          </button>
        )}
      </div>

      <div
        role="tablist"
        aria-label="This client"
        onKeyDown={moveTab}
        className="mt-4 flex justify-between border-b border-[var(--hairline)] sm:mt-8 sm:flex-wrap sm:justify-start sm:gap-6"
      >
        {tabs.map((t) => (
          <button
            key={t}
            type="button"
            role="tab"
            id={`tab-${t}`}
            aria-controls={`panel-${t}`}
            aria-selected={tab === t}
            tabIndex={tab === t ? 0 : -1}
            onClick={() => setTab(t)}
            className={`-mb-px flex min-h-11 items-center gap-1.5 border-b-2 px-1 text-sm transition-colors sm:gap-2 ${
              tab === t
                ? "border-[var(--fg)] font-medium text-[var(--fg)]"
                : "border-transparent text-[var(--fg-dim)] hover:text-[var(--fg)]"
            }`}
          >
            {t}
            {/* Each tab says what it holds, so the problem is visible from anywhere. */}
            {t === "Work" && running > 0 && (
              <span className={CHIP_N}>
                {running}
                <span className="max-sm:sr-only"> running</span>
              </span>
            )}
            {t === "Money" && outstanding > 0 && (
              <>
                <span className={`${CHIP_DUE} hidden sm:inline`}>{money(outstanding, client.currency)} due</span>
                {/* The sum is in the line above; on a phone the tab only points at it. */}
                <span role="img" aria-label="money due" className="size-2 rounded-full bg-[var(--color-signal)] sm:hidden" />
              </>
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
      <div role="tabpanel" id="panel-Work" aria-labelledby="tab-Work" className="mt-5 sm:mt-8" hidden={tab !== "Work"}>
        <Engagements client={client} signalNew={workSignal} onRows={workChanged} onInvoiced={openInvoiced} />
      </div>

      {seesMoney && (
        <div role="tabpanel" id="panel-Money" aria-labelledby="tab-Money" className="mt-5 sm:mt-8" hidden={tab !== "Money"}>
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
        <div role="tabpanel" id="panel-Logins" aria-labelledby="tab-Logins" className="mt-5 sm:mt-8" hidden={tab !== "Logins"}>
          <Logins client={client} signalNew={loginSignal} />
        </div>
      )}

      <div role="tabpanel" id="panel-Details" aria-labelledby="tab-Details" hidden={tab !== "Details"}>
        <div className="mt-5 sm:mt-8">
          <ClientForm
            key={client.id}
            client={client}
            onSaved={(next) => setClient((c) => ({ ...c, ...next }))}
            onDirtyChange={setDetailsDirty}
            readOnly={!canManage}
          />
        </div>

        {/* Below everything, behind a hairline, with its cost spelled out:
            deleting is rare and should never sit next to Save. */}
        {canManage && (
          <div className="mt-8 flex flex-wrap items-center justify-between gap-4 border-t border-[var(--hairline)] pt-5 pb-4">
            <p className="max-w-[60ch] text-xs text-[var(--fg-dim)]">
              {docs.length > 0
                ? "They have quotes or invoices, so they cannot be deleted: the paperwork has to stay."
                : "Deleting removes the client with their work, files and logins."}
            </p>
            {docs.length === 0 && (
              <button
                type="button"
                onClick={remove}
                className="tap-link text-sm text-[var(--signal-ink)] underline-offset-4 hover:underline"
              >
                Delete this client
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
