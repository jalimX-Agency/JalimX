"use client";

import { useEffect, useState } from "react";

import { useAdminUser } from "@/app/admin/(panel)/layout";
import { useConfirm } from "@/components/admin/confirm";
import { ClientAccessModal } from "@/components/admin/client-access";
import { DeviceRows } from "@/components/admin/devices";
import { Modal } from "@/components/admin/modal";
import { useToast } from "@/components/admin/toast";
import {
  admin,
  isSignedOut,
  type DeviceList,
  type InviteResult,
  type PermissionGroup,
  type TeamMember,
  type TeamRole,
} from "@/lib/admin/client";

/**
 * Who can sign in, and what each of them can do.
 *
 * Roles are built here from the list of permissions, then given to people.
 * Someone joins through a one-time invite link and chooses their own
 * password; nobody's password is ever set or seen from this page. The API
 * enforces every permission on its own, so what a role cannot do here it
 * cannot do by any other route either.
 */

const date = (iso: string | null) =>
  iso
    ? new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })
    : null;

const STATUS: Record<TeamMember["status"], { label: string; tone: string }> = {
  active: { label: "Active", tone: "text-[var(--link)] border-[color-mix(in_oklab,var(--link)_40%,transparent)]" },
  invited: { label: "Invited", tone: "text-[var(--fg-dim)] border-[var(--hairline)]" },
  disabled: { label: "Switched off", tone: "text-[var(--signal-ink)] border-[color-mix(in_oklab,var(--color-signal)_40%,transparent)]" },
};

export default function TeamPage() {
  const me = useAdminUser();
  const toast = useToast();
  const ask = useConfirm();
  const [members, setMembers] = useState<TeamMember[] | null>(null);
  const [roles, setRoles] = useState<TeamRole[]>([]);
  const [catalog, setCatalog] = useState<PermissionGroup[]>([]);
  const [clients, setClients] = useState<{ id: number; name: string }[]>([]);
  const [picking, setPicking] = useState<number | null>(null);
  const [tab, setTab] = useState<"people" | "roles">("people");
  const [personId, setPersonId] = useState<number | null>(null);
  const [menuFor, setMenuFor] = useState<number | null>(null);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [accessOf, setAccessOf] = useState<TeamMember | null>(null);
  const [deleting, setDeleting] = useState<TeamMember | null>(null);
  const [typed, setTyped] = useState("");
  const [delBusy, setDelBusy] = useState(false);
  const [delError, setDelError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [invited, setInvited] = useState<InviteResult | null>(null);
  const [editing, setEditing] = useState<TeamRole | "new" | null>(null);

  const iAmOwner = !!me?.roles?.includes("owner");
  const [devicesOf, setDevicesOf] = useState<TeamMember | null>(null);
  const [devices, setDevices] = useState<DeviceList | null>(null);
  const [devBusy, setDevBusy] = useState(false);

  async function openDevices(m: TeamMember) {
    setDevicesOf(m);
    setDevices(null);
    try {
      setDevices(await admin.memberSessions(m.id));
    } catch (e) {
      toast.error(e, "Could not load the devices.");
      setDevicesOf(null);
    }
  }

  async function signOutEverywhere(m: TeamMember) {
    if (
      !(await ask({
        title: `Sign out ${m.name} everywhere?`,
        body: "Every device they are signed in on is signed out. They can sign in again with their password. Nothing is deleted.",
        confirmLabel: "Sign out everywhere",
        tone: "danger",
      }))
    )
      return;
    setDevBusy(true);
    try {
      setDevices(await admin.signMemberOut(m.id));
      toast.success(`${m.name} is signed out everywhere.`);
    } catch (e) {
      toast.error(e, "Could not sign them out.");
    } finally {
      setDevBusy(false);
    }
  }

  useEffect(() => {
    let live = true;
    admin.team().then(
      (t) => {
        if (!live) return;
        setMembers(t.members);
        setRoles(t.roles);
        setCatalog(t.permissions);
        setClients(t.clients);
      },
      (e) => live && !isSignedOut(e) && setError(e.message),
    );
    return () => {
      live = false;
    };
  }, []);

  const replace = (m: TeamMember) => setMembers((list) => (list ?? []).map((x) => (x.id === m.id ? m : x)));
  const refreshRoles = () => admin.team().then((t) => setRoles(t.roles));

  async function changeRole(m: TeamMember, role: string) {
    try {
      replace(await admin.updateMember(m.id, { role }));
      refreshRoles();
      toast.success(`${m.name} is now ${role}.`);
    } catch (e) {
      toast.error(e, "Could not change the role.");
    }
  }

  async function saveClients(m: TeamMember, ids: number[]) {
    try {
      replace(await admin.updateMember(m.id, { client_ids: ids }));
      setPicking(null);
      toast.success(`${m.name} now works on ${ids.length} ${ids.length === 1 ? "client" : "clients"}.`);
    } catch (e) {
      toast.error(e, "Could not save the clients.");
    }
  }

  async function toggleActive(m: TeamMember) {
    const off = m.status !== "disabled";
    if (
      off &&
      !(await ask({
        title: `Switch off ${m.name}?`,
        body: "They are signed out everywhere and cannot sign in again until you switch them back on. Nothing they did is deleted.",
        confirmLabel: "Switch off",
        tone: "danger",
      }))
    ) {
      return;
    }
    try {
      replace(await admin.updateMember(m.id, { is_active: !off }));
      toast.success(off ? `${m.name} is switched off.` : `${m.name} can sign in again.`);
    } catch (e) {
      toast.error(e, "Could not change it.");
    }
  }

  async function resend(m: TeamMember) {
    try {
      const r = await admin.resendInvite(m.id);
      replace(r.member);
      setInvited(r);
      toast.success(r.emailed ? `A new link was sent to ${m.email}.` : "New link ready. Send it yourself.");
    } catch (e) {
      toast.error(e, "Could not make a new link.");
    }
  }

  async function deleteForGood() {
    if (!deleting) return;
    setDelBusy(true);
    setDelError(null);
    try {
      await admin.deleteMember(deleting.id, typed);
      setMembers((list) => (list ?? []).filter((x) => x.id !== deleting.id));
      refreshRoles();
      toast.success(`${deleting.name} was deleted.`);
      setDeleting(null);
    } catch (e) {
      setDelError(e instanceof Error ? e.message : "Could not delete.");
    } finally {
      setDelBusy(false);
    }
  }

  async function remove(m: TeamMember) {
    if (
      !(await ask({
        title: `Cancel the invite for ${m.name}?`,
        body: "The link stops working and they are removed from the list.",
        confirmLabel: "Cancel invite",
        tone: "danger",
      }))
    ) {
      return;
    }
    try {
      await admin.removeMember(m.id);
      setMembers((list) => (list ?? []).filter((x) => x.id !== m.id));
      refreshRoles();
      toast.success("Invite cancelled.");
    } catch (e) {
      toast.error(e, "Could not cancel it.");
    }
  }

  if (error) return <p role="alert" className="text-sm text-[var(--signal-ink)]">{error}</p>;
  if (!members) return <p className="text-sm text-[var(--fg-faint)]">Loading the team…</p>;

  const mine = new Set(me?.permissions ?? []);
  // An owner can give any role. Anyone else only roles that do no more than their own.
  const assignable = roles.filter((r) => iAmOwner || (!r.locked && r.permissions.every((p) => mine.has(p))));

  const person = personId ? members.find((x) => x.id === personId) ?? null : null;
  const pending = members.filter((m) => m.status === "invited").length;
  const rowBtn = "flex min-h-12 w-full items-center justify-between gap-3 border-t border-[var(--hairline)] py-2 text-left text-sm";

  function personTags(m: TeamMember) {
    const status = STATUS[m.status];
    return (
      <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
        {m.role && <span className="border border-[var(--hairline)] px-2 py-0.5 font-mono text-xs text-[var(--fg-dim)]">{m.role}</span>}
        <span className={`border px-2 py-0.5 font-mono text-xs ${status.tone}`}>
          {m.status === "invited" ? `Invite until ${date(m.invite_expires_at) ?? "-"}` : status.label}
        </span>
        <span className="border border-[var(--hairline)] px-2 py-0.5 font-mono text-xs text-[var(--fg-dim)]">
          {m.sees_all_clients ? "Every client" : `${m.client_ids.length} ${m.client_ids.length === 1 ? "client" : "clients"}`}
        </span>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <header className="flex items-start justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight">Team</h1>
          <p className="mt-1 text-sm text-[var(--fg-dim)]">
            {members.length} {members.length === 1 ? "person" : "people"}
            {pending > 0 ? ` · ${pending} ${pending === 1 ? "invite" : "invites"} waiting` : ""}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setInviteOpen(true)}
          className="cta justify-center max-lg:fixed max-lg:bottom-24 max-lg:right-4 max-lg:z-20 max-lg:shadow-md"
        >
          + Invite person
        </button>
      </header>

      {/* Browser tabs: the open one is the same colour as the card below and
          flows into it, with small inverse curves where it meets the strip. */}
      <div className="-mb-5 flex items-end rounded-t-md bg-[color-mix(in_oklab,var(--fg)_8%,var(--ground))] px-3 pt-1.5" role="tablist" aria-label="Team sections">
        {(["people", "roles"] as const).map((t) => {
          const on = tab === t;
          return (
            <button
              key={t}
              type="button"
              role="tab"
              aria-selected={on}
              onClick={() => setTab(t)}
              className={`group relative min-h-11 min-w-32 px-2 text-sm ${on ? "z-10 -mb-px rounded-t-lg bg-[var(--panel)] font-semibold text-[var(--fg)]" : "pb-1 text-[var(--fg-dim)]"}`}
            >
              {on && (
                <>
                  <span aria-hidden className="absolute -left-2 bottom-0 size-2" style={{ background: "radial-gradient(circle at 0 0, transparent 8px, var(--panel) 8.5px)" }} />
                  <span aria-hidden className="absolute -right-2 bottom-0 size-2" style={{ background: "radial-gradient(circle at 100% 0, transparent 8px, var(--panel) 8.5px)" }} />
                </>
              )}
              <span className={`flex min-h-9 items-center justify-center rounded-md px-3 ${on ? "" : "group-hover:bg-[color-mix(in_oklab,var(--fg)_8%,transparent)]"}`}>
                {t === "people" ? "People" : "Roles"}
              </span>
            </button>
          );
        })}
      </div>

      {tab === "people" && (
        <section className="border border-[var(--hairline)] bg-[var(--panel)]" aria-label="People">
          <ul>
            {members.map((m) => {
              const lockedOwner = m.role === "owner" && !iAmOwner;
              const canDelete = iAmOwner && m.status !== "invited" && !m.is_you && m.role !== "owner";
              const canSwitch = m.status !== "invited" && !m.is_you && !lockedOwner;
              const dot = m.status === "active" ? "bg-[var(--link)]" : m.status === "invited" ? "bg-[var(--color-signal)]" : "bg-[var(--fg-faint)]";
              const line = [
                m.role,
                m.status === "invited" ? `Invite until ${date(m.invite_expires_at) ?? "-"}` : STATUS[m.status].label,
                m.sees_all_clients ? null : `${m.client_ids.length} ${m.client_ids.length === 1 ? "client" : "clients"}`,
              ].filter(Boolean).join(" · ");
              const act = (fn: () => void) => () => { setMenuFor(null); fn(); };
              const item = "flex min-h-11 w-full items-center px-3 text-left text-sm hover:bg-[color-mix(in_oklab,var(--fg)_4%,transparent)]";
              return (
                <li key={m.id} className="relative flex items-center border-b border-[var(--hairline)] last:border-b-0">
                  <button
                    type="button"
                    onClick={() => setPersonId(m.id)}
                    className="flex min-h-[4.5rem] min-w-0 flex-1 items-center gap-3.5 py-3 pl-4 pr-1 text-left"
                  >
                    <span className={`grid size-10 shrink-0 place-items-center font-display text-base font-bold ${m.status === "invited" ? "bg-[var(--signal-wash,#fdf0e4)] text-[var(--signal-ink)]" : "bg-[var(--wash,#edf4fa)] text-[var(--link)]"}`}>
                      {(m.name.trim()[0] ?? "?").toUpperCase()}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold">
                        {m.name} {m.is_you && <span className="font-normal text-[var(--fg-faint)]">you</span>}
                      </span>
                      <span className="block truncate text-xs text-[var(--fg-dim)]">{m.email}</span>
                      <span className="mt-0.5 flex items-center gap-1.5 text-xs text-[var(--fg-dim)]">
                        <span aria-hidden className={`size-1.5 shrink-0 rounded-full ${dot}`} />
                        <span className="truncate">{line}</span>
                      </span>
                    </span>
                  </button>
                  {!lockedOwner && (
                    <button
                      type="button"
                      aria-label={`Actions for ${m.name}`}
                      aria-haspopup="menu"
                      aria-expanded={menuFor === m.id}
                      onClick={() => setMenuFor(menuFor === m.id ? null : m.id)}
                      className="grid size-12 shrink-0 place-items-center text-xl leading-none text-[var(--fg-dim)] hover:text-[var(--fg)]"
                    >
                      <span aria-hidden>⋯</span>
                    </button>
                  )}
                  {menuFor === m.id && (
                    <>
                      <button type="button" aria-label="Close menu" onClick={() => setMenuFor(null)} className="fixed inset-0 z-20 cursor-default" />
                      <div role="menu" className="absolute right-2 top-12 z-30 w-60 border border-[var(--hairline)] bg-[var(--panel)] py-1 shadow-md">
                        <button role="menuitem" type="button" className={item} onClick={act(() => setPersonId(m.id))}>
                          {m.status === "invited" ? "Open" : "Change role or clients"}
                        </button>
                        {m.status === "invited" && (
                          <>
                            <button role="menuitem" type="button" className={item} onClick={act(() => resend(m))}>New link</button>
                            <button role="menuitem" type="button" className={`${item} text-[var(--signal-ink)]`} onClick={act(() => remove(m))}>Cancel invite</button>
                          </>
                        )}
                        {m.status === "active" && (
                          <button role="menuitem" type="button" className={item} onClick={act(() => openDevices(m))}>Devices</button>
                        )}
                        {canSwitch && (
                          <button role="menuitem" type="button" className={item} onClick={act(() => toggleActive(m))}>
                            {m.status === "disabled" ? "Switch back on" : "Switch off"}
                          </button>
                        )}
                        {canDelete && (
                          <button role="menuitem" type="button" className={`${item} border-t border-[var(--hairline)] font-semibold text-[var(--signal-ink)]`} onClick={act(() => { setTyped(""); setDelError(null); setDeleting(m); })}>
                            Delete for good
                          </button>
                        )}
                      </div>
                    </>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <Modal open={!!person} onClose={() => { setPersonId(null); setPicking(null); }} label="Person">
        {person && (() => {
          const m = person;
          const lockedOwner = m.role === "owner" && !iAmOwner;
          const closeThen = (fn: () => void) => { setPersonId(null); setPicking(null); fn(); };
          return (
            <div className="w-full p-5 sm:min-w-[28rem]">
              <div className="flex items-center gap-3">
                <span className="grid size-11 shrink-0 place-items-center bg-[var(--wash,#edf4fa)] font-display text-lg font-bold text-[var(--link)]">
                  {(m.name.trim()[0] ?? "?").toUpperCase()}
                </span>
                <div className="min-w-0">
                  <h2 className="truncate text-lg font-semibold">{m.name}</h2>
                  <p className="truncate text-xs text-[var(--fg-dim)]">{m.email}</p>
                </div>
              </div>
              {personTags(m)}
              <p className="mt-1.5 text-xs text-[var(--fg-faint)]">
                {m.status === "invited"
                  ? `Link valid until ${date(m.invite_expires_at) ?? "-"}`
                  : m.last_login_at ? `Last signed in ${date(m.last_login_at)}` : "Never signed in"}
              </p>

              <p className="mb-1 mt-4 font-mono text-[0.6875rem] uppercase tracking-[0.08em] text-[var(--fg-faint)]">Role</p>
              <select
                value={m.role ?? ""}
                disabled={m.is_you || lockedOwner}
                onChange={(e) => changeRole(m, e.target.value)}
                aria-label={`Role of ${m.name}`}
                className="min-h-11 w-full border border-[var(--hairline)] bg-transparent px-3 text-sm disabled:opacity-60"
              >
                {!m.role && <option value="">No role</option>}
                {(lockedOwner ? roles : assignable).map((r) => (
                  <option key={r.id} value={r.name}>{r.name}</option>
                ))}
              </select>

              {!m.sees_all_clients && (
                <>
                  <p className="mb-1 mt-4 font-mono text-[0.6875rem] uppercase tracking-[0.08em] text-[var(--fg-faint)]">Clients</p>
                  <button type="button" onClick={() => setPicking(picking === m.id ? null : m.id)} className={rowBtn}>
                    <span>
                      {m.client_ids.length === 0
                        ? "No clients yet. Choose their clients"
                        : clients.filter((c) => m.client_ids.includes(c.id)).map((c) => c.name).slice(0, 3).join(", ") + (m.client_ids.length > 3 ? "…" : "")}
                    </span>
                    <span className="text-xs font-medium text-[var(--link)]">{picking === m.id ? "Close" : "Choose"}</span>
                  </button>
                  {picking === m.id && (
                    <ClientPicker clients={clients} initial={m.client_ids} onCancel={() => setPicking(null)} onSave={(ids) => saveClients(m, ids)} />
                  )}
                  {m.client_ids.length > 0 && !lockedOwner && (
                    <button type="button" onClick={() => closeThen(() => setAccessOf(m))} className={rowBtn}>
                      <span>What they can do per client</span>
                      <span aria-hidden className="text-xl text-[var(--fg-faint)]">›</span>
                    </button>
                  )}
                </>
              )}

              <p className="mb-1 mt-4 font-mono text-[0.6875rem] uppercase tracking-[0.08em] text-[var(--fg-faint)]">
                {m.status === "invited" ? "Invite" : "Security"}
              </p>
              {m.status === "invited" && (
                <>
                  <button type="button" onClick={() => resend(m)} className={rowBtn}>
                    <span>Make a new link<span className="block text-xs text-[var(--fg-dim)]">The old link stops working</span></span>
                    <span className="text-xs font-medium text-[var(--link)]">New link</span>
                  </button>
                  <button type="button" onClick={() => closeThen(() => remove(m))} className={rowBtn}>
                    <span className="text-[var(--signal-ink)]">Cancel invite</span>
                  </button>
                </>
              )}
              {m.status === "active" && !lockedOwner && (
                <button type="button" onClick={() => closeThen(() => openDevices(m))} className={rowBtn}>
                  <span>Devices<span className="block text-xs text-[var(--fg-dim)]">Where they are signed in</span></span>
                  <span aria-hidden className="text-xl text-[var(--fg-faint)]">›</span>
                </button>
              )}
              {m.status !== "invited" && !m.is_you && !lockedOwner && (
                <button type="button" onClick={() => closeThen(() => toggleActive(m))} className={rowBtn}>
                  <span>
                    {m.status === "disabled" ? "Switch back on" : "Switch off"}
                    <span className="block text-xs text-[var(--fg-dim)]">
                      {m.status === "disabled" ? "They can sign in again" : "Blocks sign in, keeps everything"}
                    </span>
                  </span>
                  <span className="border border-[var(--hairline)] px-3 py-2 text-xs font-medium">{m.status === "disabled" ? "Switch on" : "Switch off"}</span>
                </button>
              )}
              {iAmOwner && m.status !== "invited" && !m.is_you && m.role !== "owner" && (
                <button type="button" onClick={() => closeThen(() => { setTyped(""); setDelError(null); setDeleting(m); })} className={rowBtn}>
                  <span className="font-semibold text-[var(--signal-ink)]">
                    Delete for good
                    <span className="block text-xs font-normal text-[var(--fg-dim)]">Owner only. You type their email to confirm.</span>
                  </span>
                  <span aria-hidden className="text-xl text-[var(--fg-faint)]">›</span>
                </button>
              )}
              <div className="mt-4 flex justify-end">
                <button type="button" onClick={() => { setPersonId(null); setPicking(null); }} className="min-h-11 border border-[var(--hairline)] bg-[var(--panel)] px-4 text-sm font-medium">
                  Close
                </button>
              </div>
            </div>
          );
        })()}
      </Modal>

      <Modal open={inviteOpen} onClose={() => setInviteOpen(false)} label="Invite a person">
        <div className="w-full p-5 sm:min-w-[30rem]">
          <h2 className="text-lg font-semibold">Invite a person</h2>
          <p className="mb-1 mt-1 text-sm text-[var(--fg-dim)]">They get a one-time link and choose their own password.</p>
          <InviteForm
            roles={assignable}
            clients={clients}
            onCancel={() => setInviteOpen(false)}
            onInvited={(r) => {
              setMembers((list) => [...(list ?? []), r.member]);
              setInvited(r);
              refreshRoles();
              setInviteOpen(false);
            }}
          />
        </div>
      </Modal>

      <ClientAccessModal
        member={accessOf ? members.find((x) => x.id === accessOf.id) ?? accessOf : null}
        roles={roles}
        clients={clients}
        open={!!accessOf}
        onClose={() => setAccessOf(null)}
        onSave={async (clientId, levels, items) => {
          if (!accessOf) return;
          try {
            replace(await admin.updateMember(accessOf.id, { client_access: { [String(clientId)]: levels }, client_items: { [String(clientId)]: items } }));
            toast.success("Saved.");
          } catch (e) {
            toast.error(e, "Could not save the access.");
            throw e;
          }
        }}
      />

      <Modal open={!!deleting} onClose={() => setDeleting(null)} label="Delete a person">
        {deleting && (
          <div className="w-full p-5 sm:min-w-[26rem]">
            <h2 className="text-lg font-semibold">Delete {deleting.name} for good?</h2>
            <ul className="mb-3 mt-2 list-disc space-y-1 pl-5 text-sm text-[var(--fg-dim)]">
              <li>They are signed out everywhere and cannot sign in again.</li>
              <li>What they did stays in the Activity history under their name.</li>
              <li>This cannot be undone. To keep them for later, use Switch off instead.</li>
            </ul>
            <label className="block text-sm font-medium" htmlFor="confirm-email">
              Type their email to confirm
            </label>
            <p className="mb-1.5 font-mono text-xs text-[var(--fg-dim)]">{deleting.email}</p>
            <input
              id="confirm-email"
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              autoComplete="off"
              className="min-h-11 w-full border border-[var(--hairline)] bg-transparent px-3 text-sm"
            />
            {delError && <p role="alert" className="mt-2 text-sm text-[var(--signal-ink)]">{delError}</p>}
            <div className="mt-4 flex flex-wrap justify-end gap-2">
              <button type="button" onClick={() => setDeleting(null)} className="min-h-11 border border-[var(--hairline)] bg-[var(--panel)] px-4 text-sm font-medium">
                Cancel
              </button>
              <button
                type="button"
                disabled={delBusy || typed.trim().toLowerCase() !== deleting.email.toLowerCase()}
                onClick={deleteForGood}
                className="min-h-11 border border-[var(--signal-ink)] bg-[var(--signal-ink)] px-4 text-sm font-semibold text-white disabled:opacity-40"
              >
                Delete for good
              </button>
            </div>
          </div>
        )}
      </Modal>

      <Modal open={!!devicesOf} onClose={() => setDevicesOf(null)} label="Devices">
        {devicesOf && (
          <div className="w-full p-5 sm:min-w-[24rem]">
            <h2 className="text-lg font-semibold">{devicesOf.name}</h2>
            <p className="mb-2 mt-1 text-sm text-[var(--fg-dim)]">Where they are signed in.</p>
            {devices ? <DeviceRows list={devices} /> : <p className="py-3 text-sm text-[var(--fg-faint)]">Loading…</p>}
            <div className="mt-4 flex flex-wrap justify-end gap-2">
              <button type="button" onClick={() => setDevicesOf(null)} className="min-h-11 border border-[var(--hairline)] bg-[var(--panel)] px-4 text-sm font-medium">
                Close
              </button>
              {!devicesOf.is_you && (
                <button
                  type="button"
                  disabled={devBusy}
                  onClick={() => signOutEverywhere(devicesOf)}
                  className="min-h-11 border border-[color-mix(in_oklab,var(--color-signal)_40%,transparent)] bg-[var(--panel)] px-4 text-sm font-medium text-[var(--signal-ink)] disabled:opacity-60"
                >
                  Sign out everywhere
                </button>
              )}
            </div>
          </div>
        )}
      </Modal>

      {invited && <InviteLink result={invited} onClose={() => setInvited(null)} />}

      {/* ---- Roles ---- */}
      {tab === "roles" && (
      <section className="border border-[var(--hairline)] bg-[var(--panel)]">
        <header className="flex items-baseline justify-between gap-3 border-b border-[var(--hairline)] px-5 py-3.5">
          <h2 className="text-sm font-semibold">Roles</h2>
          {iAmOwner ? (
            <button
              type="button"
              onClick={() => setEditing(editing === "new" ? null : "new")}
              className="text-xs font-medium text-[var(--link)] hover:underline"
            >
              {editing === "new" ? "Cancel" : "+ New role"}
            </button>
          ) : (
            <p className="text-xs text-[var(--fg-faint)]">Only an owner edits roles</p>
          )}
        </header>

        {editing === "new" && (
          <RoleEditor
            catalog={catalog}
            onCancel={() => setEditing(null)}
            onSave={async (input) => {
              setRoles(await admin.createRole(input));
              setEditing(null);
              toast.success(`Role “${input.name}” created.`);
            }}
          />
        )}

        <ul>
          {roles.map((r) => (
            <li key={r.id} className="border-t border-[var(--hairline)] first:border-t-0">
              {editing !== "new" && editing?.id === r.id ? (
                <RoleEditor
                  role={r}
                  catalog={catalog}
                  onCancel={() => setEditing(null)}
                  onSave={async (input) => {
                    setRoles(await admin.updateRole(r.id, input));
                    setEditing(null);
                    toast.success(`Role “${input.name}” saved.`);
                  }}
                  onDelete={async () => {
                    setRoles(await admin.deleteRole(r.id));
                    setEditing(null);
                    toast.success(`Role “${r.name}” deleted.`);
                  }}
                />
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
                  <div>
                    <p className="text-sm font-medium capitalize">{r.name}</p>
                    <p className="mt-0.5 text-xs text-[var(--fg-faint)]">
                      {r.locked
                        ? "Every permission, always. Cannot be changed."
                        : `${r.permissions.length} ${r.permissions.length === 1 ? "permission" : "permissions"}`}
                      {" · "}
                      {r.client_scope === "assigned" ? "Assigned clients only" : "Every client"}
                      {" · "}
                      {r.members} {r.members === 1 ? "person" : "people"}
                    </p>
                  </div>
                  {!r.locked && iAmOwner && (
                    <button type="button" onClick={() => setEditing(r)} className="text-xs text-[var(--link)] hover:underline">
                      Edit
                    </button>
                  )}
                </div>
              )}
            </li>
          ))}
        </ul>
      </section>
      )}
    </div>
  );
}

function InviteForm({
  roles,
  clients,
  onInvited,
  onCancel,
}: {
  roles: TeamRole[];
  clients: { id: number; name: string }[];
  onInvited: (r: InviteResult) => void;
  onCancel: () => void;
}) {
  const toast = useToast();
  const choosable = roles.filter((r) => !r.locked);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("");
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [busy, setBusy] = useState(false);

  const chosen = role || choosable[0]?.name || roles[0]?.name || "";
  const limited = roles.find((r) => r.name === chosen)?.client_scope === "assigned";
  const [clientIds, setClientIds] = useState<number[]>([]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErrors({});
    try {
      const r = await admin.inviteMember({
        name: name.trim(),
        email: email.trim(),
        role: chosen,
        client_ids: limited ? clientIds : [],
      });
      setClientIds([]);
      onInvited(r);
      setName("");
      setEmail("");
      toast.success(r.emailed ? `Invite sent to ${r.member.email}.` : "Invite ready. The email did not go: send the link yourself.");
    } catch (err) {
      const fields = (err as { errors?: Record<string, string[]> }).errors;
      if (fields) setErrors(fields);
      toast.error(err, "Could not send the invite.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="mt-3 grid gap-3">
      <label className="flex flex-col gap-1.5 text-xs text-[var(--fg-dim)]">
        Name
        <input value={name} onChange={(e) => setName(e.target.value)} required maxLength={120} className="min-h-11 border border-[var(--hairline)] bg-transparent px-3 text-sm text-[var(--fg)] outline-none" />
        {errors.name && <span className="text-[var(--signal-ink)]">{errors.name[0]}</span>}
      </label>
      <label className="flex flex-col gap-1.5 text-xs text-[var(--fg-dim)]">
        Email
        <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required maxLength={190} className="min-h-11 border border-[var(--hairline)] bg-transparent px-3 text-sm text-[var(--fg)] outline-none" />
        {errors.email && <span className="text-[var(--signal-ink)]">{errors.email[0]}</span>}
      </label>
      <label className="flex flex-col gap-1.5 text-xs text-[var(--fg-dim)]">
        Role
        <select value={chosen} onChange={(e) => setRole(e.target.value)} className="min-h-11 border border-[var(--hairline)] bg-transparent px-2 text-sm text-[var(--fg)]">
          {roles.map((r) => (
            <option key={r.id} value={r.name}>
              {r.name}
            </option>
          ))}
        </select>
      </label>
      <div className="flex flex-wrap justify-end gap-2">
        <button type="button" onClick={onCancel} className="min-h-11 border border-[var(--hairline)] bg-[var(--panel)] px-4 text-sm font-medium">
          Cancel
        </button>
        <button type="submit" disabled={busy || !chosen} className="cta justify-center disabled:opacity-60">
          {busy ? "Sending…" : "Send invite"}
        </button>
      </div>
      {limited && (
        <div>
          <p className="mb-2 text-xs text-[var(--fg-dim)]">
            This role only sees the clients you choose. Pick theirs now, or later from their page.
          </p>
          <ClientChecklist clients={clients} picked={clientIds} onChange={setClientIds} />
        </div>
      )}
      {choosable.length === 0 && (
        <p className="text-xs text-[var(--fg-faint)]">
          Create a role below first, so the person you invite gets only what they need.
        </p>
      )}
    </form>
  );
}

/** The link, shown after an invite, so it can also go by WhatsApp. */
function InviteLink({ result, onClose }: { result: InviteResult; onClose: () => void }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="border border-[color-mix(in_oklab,var(--link)_40%,transparent)] bg-[color-mix(in_oklab,var(--link)_6%,transparent)] px-5 py-4">
      <p className="text-sm font-medium">
        {result.emailed ? `Invite emailed to ${result.member.email}.` : `The email to ${result.member.email} did not go.`}
      </p>
      {!result.emailed && result.email_error && <p className="mt-1 text-xs text-[var(--signal-ink)]">{result.email_error}</p>}
      <p className="mt-2 text-xs text-[var(--fg-dim)]">You can also send this link yourself, on WhatsApp for example. It works once and for 7 days.</p>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <code className="max-w-full overflow-x-auto break-all border border-[var(--hairline)] bg-[var(--panel)] px-2 py-1 text-xs">{result.invite_url}</code>
        <button
          type="button"
          onClick={async () => {
            await navigator.clipboard.writeText(result.invite_url).catch(() => {});
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
          }}
          className="text-xs font-medium text-[var(--link)] hover:underline"
        >
          {copied ? "Copied" : "Copy link"}
        </button>
        <button type="button" onClick={onClose} className="ml-auto text-xs text-[var(--fg-faint)] hover:text-[var(--fg)]">
          Close
        </button>
      </div>
    </div>
  );
}

function RoleEditor({
  role,
  catalog,
  onSave,
  onCancel,
  onDelete,
}: {
  role?: TeamRole;
  catalog: PermissionGroup[];
  onSave: (input: { name: string; permissions: string[]; client_scope: "all" | "assigned" }) => Promise<void>;
  onCancel: () => void;
  onDelete?: () => Promise<void>;
}) {
  const toast = useToast();
  const ask = useConfirm();
  const [name, setName] = useState(role?.name ?? "");
  const [picked, setPicked] = useState<Set<string>>(new Set(role?.permissions ?? []));
  const [scope, setScope] = useState<"all" | "assigned">(role?.client_scope ?? "all");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const toggle = (perm: string) =>
    setPicked((s) => {
      const next = new Set(s);
      if (next.has(perm)) next.delete(perm);
      else next.add(perm);
      return next;
    });

  const toggleGroup = (g: PermissionGroup) =>
    setPicked((s) => {
      const next = new Set(s);
      const all = g.items.every((i) => next.has(i.name));
      for (const i of g.items) {
        if (all) next.delete(i.name);
        else next.add(i.name);
      }
      return next;
    });

  async function save() {
    setBusy(true);
    setError(null);
    try {
      await onSave({ name: name.trim(), permissions: [...picked], client_scope: scope });
    } catch (e) {
      const fields = (e as { errors?: Record<string, string[]> }).errors;
      setError(fields?.name?.[0] ?? (e as Error).message);
      toast.error(e, "Could not save the role.");
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!onDelete) return;
    if (
      !(await ask({
        title: `Delete the role “${role?.name}”?`,
        body: "Only possible when nobody has it.",
        confirmLabel: "Delete role",
        tone: "danger",
      }))
    ) {
      return;
    }
    try {
      await onDelete();
    } catch (e) {
      toast.error(e, "Could not delete the role.");
    }
  }

  return (
    <div className="flex flex-col gap-5 border-t border-[var(--hairline)] px-5 py-5 first:border-t-0">
      <label className="flex max-w-sm flex-col gap-1.5 text-xs text-[var(--fg-dim)]">
        Role name
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={60}
          placeholder="e.g. Developer, Designer, Accountant"
          className="border border-[var(--hairline)] bg-transparent px-3 py-2 text-sm text-[var(--fg)] outline-none placeholder:text-[var(--fg-faint)]"
        />
        {error && <span className="text-[var(--signal-ink)]">{error}</span>}
      </label>

      <fieldset className="border border-[var(--hairline)] px-4 py-3">
        <legend className="px-1 text-sm font-semibold">Which clients</legend>
        <div className="mt-1 flex flex-col gap-2.5 sm:flex-row sm:gap-8">
          {(
            [
              ["all", "Every client", "Sees all clients, and everything about them the permissions below allow."],
              ["assigned", "Only their clients", "Sees only the clients you assign to each person: their work, invoices, logins, tasks and WhatsApp conversations."],
            ] as const
          ).map(([value, label, hint]) => (
            <label key={value} className="flex flex-1 cursor-pointer items-start gap-2.5">
              <input type="radio" name="client-scope" checked={scope === value} onChange={() => setScope(value)} className="mt-1" />
              <span>
                <span className="block text-sm">{label}</span>
                <span className="block text-xs text-[var(--fg-faint)]">{hint}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      <div className="grid gap-4 md:grid-cols-2">
        {catalog.map((g) => {
          const all = g.items.every((i) => picked.has(i.name));
          return (
            <fieldset key={g.key} className="border border-[var(--hairline)] px-4 py-3">
              <legend className="flex items-center gap-3 px-1 text-sm font-semibold">
                {g.label}
                <button type="button" onClick={() => toggleGroup(g)} className="text-xs font-normal text-[var(--link)] hover:underline">
                  {all ? "None" : "All"}
                </button>
              </legend>
              <div className="mt-1 flex flex-col gap-2.5">
                {g.items.map((item) => (
                  <label key={item.name} className="flex cursor-pointer items-start gap-2.5">
                    <input type="checkbox" checked={picked.has(item.name)} onChange={() => toggle(item.name)} className="mt-1" />
                    <span>
                      <span className="block text-sm">{item.label}</span>
                      <span className="block text-xs text-[var(--fg-faint)]">{item.hint}</span>
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        {onDelete ? (
          <button type="button" onClick={remove} className="text-xs text-[var(--fg-dim)] hover:text-[var(--signal-ink)]">
            Delete role
          </button>
        ) : (
          <span />
        )}
        <div className="flex items-center gap-4">
          <button type="button" onClick={onCancel} className="text-xs text-[var(--fg-dim)] hover:text-[var(--fg)]">
            Cancel
          </button>
          <button
            type="button"
            onClick={save}
            disabled={busy || !name.trim()}
            className="bg-[var(--fg)] px-4 py-2.5 text-xs font-medium uppercase tracking-[0.08em] text-[var(--ground)] disabled:opacity-40"
          >
            {busy ? "Saving…" : `Save · ${picked.size} ${picked.size === 1 ? "permission" : "permissions"}`}
          </button>
        </div>
      </div>
    </div>
  );
}

/** Checkboxes for clients, with a search once the list is long. */
function ClientChecklist({
  clients,
  picked,
  onChange,
}: {
  clients: { id: number; name: string }[];
  picked: number[];
  onChange: (ids: number[]) => void;
}) {
  const [q, setQ] = useState("");
  const shown = clients.filter((c) => c.name.toLowerCase().includes(q.trim().toLowerCase()));
  const toggle = (id: number) => onChange(picked.includes(id) ? picked.filter((x) => x !== id) : [...picked, id]);

  if (clients.length === 0) return <p className="text-xs text-[var(--fg-faint)]">No clients yet.</p>;

  return (
    <div>
      {clients.length > 8 && (
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search clients"
          aria-label="Search clients"
          className="mb-2 w-full max-w-xs border border-[var(--hairline)] bg-transparent px-3 py-1.5 text-sm outline-none"
        />
      )}
      <div className="grid max-h-56 gap-1.5 overflow-y-auto sm:grid-cols-2 lg:grid-cols-3">
        {shown.map((c) => (
          <label key={c.id} className="flex cursor-pointer items-center gap-2 text-sm">
            <input type="checkbox" checked={picked.includes(c.id)} onChange={() => toggle(c.id)} />
            <span className="truncate">{c.name}</span>
          </label>
        ))}
      </div>
    </div>
  );
}

function ClientPicker({
  clients,
  initial,
  onSave,
  onCancel,
}: {
  clients: { id: number; name: string }[];
  initial: number[];
  onSave: (ids: number[]) => void;
  onCancel: () => void;
}) {
  const [picked, setPicked] = useState<number[]>(initial);
  return (
    <div className="w-full border border-[var(--hairline)] bg-[color-mix(in_oklab,var(--fg)_2%,transparent)] px-4 py-3">
      <p className="mb-2 text-xs text-[var(--fg-dim)]">
        The clients this person works on. They see these and nothing else.
      </p>
      <ClientChecklist clients={clients} picked={picked} onChange={setPicked} />
      <div className="mt-3 flex items-center justify-end gap-4">
        <button type="button" onClick={onCancel} className="text-xs text-[var(--fg-dim)] hover:text-[var(--fg)]">
          Cancel
        </button>
        <button
          type="button"
          onClick={() => onSave(picked)}
          className="bg-[var(--fg)] px-4 py-2 text-[0.8125rem] font-medium text-[var(--ground)]"
        >
          Save · {picked.length} {picked.length === 1 ? "client" : "clients"}
        </button>
      </div>
    </div>
  );
}
