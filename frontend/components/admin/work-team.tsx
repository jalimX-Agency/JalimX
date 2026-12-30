"use client";

import { useEffect, useState } from "react";

import { chip, DIALOG, DialogFoot, DialogHead, Modal } from "@/components/admin/modal";
import { RowMenu } from "@/components/admin/row-menu";
import { useToast } from "@/components/admin/toast";
import { admin, type MyShare, type WorkPerson, type WorkTeam } from "@/lib/admin/client";

const initial = (name: string) => (name.trim()[0] ?? "?").toUpperCase();

/** A few initials in a row, for the work's header: who is on it, at a glance. */
export function AvatarStack({ team, onOpen }: { team: WorkTeam | null; onOpen: () => void }) {
  if (!team) return null;
  const shown = team.team.slice(0, 4);
  const more = team.team.length - shown.length;
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={`Team: ${team.team.length} people. Open the team.`}
      className="flex min-h-11 items-center gap-2 rounded-[6px] px-1.5 hover:bg-[color-mix(in_oklab,var(--fg)_5%,transparent)] lg:min-h-9"
    >
      <span className="flex -space-x-1.5">
        {shown.map((p) => (
          <span
            key={p.id}
            title={p.name}
            className="grid size-7 place-items-center rounded-full border border-[var(--hairline)] bg-[var(--color-jx-wash)] font-mono text-[0.75rem] text-[var(--link)]"
          >
            {initial(p.name)}
          </span>
        ))}
      </span>
      {more > 0 && <span className="font-mono text-[0.75rem] text-[var(--fg-faint)]">+{more}</span>}
    </button>
  );
}

const LEVEL_LABEL = { see: "Can view", manage: "Can edit" } as const;
type Lvl = "none" | "see" | "manage";
const WORD: Record<Lvl, string> = { none: "None", see: "View", manage: "Edit" };
const RANK: Record<Lvl, number> = { none: 0, see: 1, manage: 2 };

/** One None / View / Edit choice. Levels above the role's ceiling are greyed. */
function Levels({ label, hint, value, max, options, onChange, note }: { label: string; hint: string; value: Lvl; max: Lvl; options: Lvl[]; onChange: (l: Lvl) => void; note?: string }) {
  return (
    <div className="border-b border-[var(--hairline)] px-4 sm:px-6 py-4 last:border-b-0">
      <div className="flex items-baseline justify-between gap-3">
        <b className="text-sm font-semibold">{label}</b>
        <span className="text-xs text-[var(--fg-dim)]">{hint}</span>
      </div>
      <div className="mt-2 flex gap-2" role="radiogroup" aria-label={label}>
        {options.map((o) => {
          const off = RANK[o] > RANK[max];
          return (
            <button
              key={o}
              type="button"
              role="radio"
              aria-checked={value === o}
              disabled={off}
              onClick={() => onChange(o)}
              className={`flex-1 ${chip(value === o)}`}
            >
              {WORD[o]}
            </button>
          );
        })}
      </div>
      {note && <p className="mt-2 text-xs text-[var(--fg-faint)]">{note}</p>}
    </div>
  );
}

function Chips({ p }: { p: WorkPerson }) {
  const items: [string, Lvl][] = [
    ["Work", p.level ?? "see"],
    ["Tasks", p.tasks ?? p.level ?? "see"],
    ["Files", p.files ?? p.level ?? "see"],
  ];
  return (
    <span className="mt-1 flex flex-wrap gap-1.5">
      {p.share ? <span className="rounded-[4px] border border-[var(--signal-ink)] px-1.5 font-mono text-[0.75rem] text-[var(--signal-ink)]">Share {p.share}%</span> : null}
      {items.map(([n, l]) => (
        <span
          key={n}
          className={`rounded-[4px] border px-1.5 text-xs ${
            l === "none" ? "border-[var(--hairline)] text-[var(--fg-faint)] line-through" : "border-[var(--link)] text-[var(--link)]"
          }`}
        >
          {n}
          {l === "none" ? "" : `: ${WORD[l].toLowerCase()}`}
        </span>
      ))}
    </span>
  );
}

function status(p: WorkPerson) {
  if (p.source === "owner") return "Sees everything";
  if (p.source === "client") return "Has the whole client";
  return LEVEL_LABEL[p.level ?? "see"];
}

/** The team of one work, edited from the work itself. */
export function WorkTeamPanel({
  workId,
  team,
  error,
  onChange,
}: {
  workId: number;
  team: WorkTeam | null;
  error: string | null;
  onChange: (next: WorkTeam) => void;
}) {
  const toast = useToast();
  const [adding, setAdding] = useState(false);
  const [picked, setPicked] = useState<number[]>([]);
  const [level, setLevel] = useState<"see" | "manage">("see");
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState<number | null>(null);
  const [draft, setDraft] = useState<{ level: "see" | "manage"; tasks: Lvl; files: Lvl; share: string }>({ level: "see", tasks: "see", files: "see", share: "" });
  const editedPerson = team?.team.find((p) => p.id === editing && p.source === "work") ?? null;

  async function run(job: () => Promise<WorkTeam>, done: string) {
    setBusy(true);
    try {
      onChange(await job());
      toast.success(done);
      return true;
    } catch (e) {
      toast.error(e, "That did not work.");
      return false;
    } finally {
      setBusy(false);
    }
  }

  if (error) return <p className="px-5 py-5 text-sm text-[var(--signal-ink)] sm:px-6">{error}</p>;
  if (!team) return <p className="px-5 py-5 text-sm text-[var(--fg-faint)] sm:px-6">Loading the team…</p>;

  const onlyOwner = team.team.every((p) => p.source === "owner");

  return (
    <div className="flex-1 overflow-y-auto px-4 py-5 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <div>
          <h4 className="panel-title">Team</h4>
          <p className="text-[0.8125rem] text-[var(--fg-dim)]">Who sees this work, its tasks and its files</p>
        </div>
        <button
          type="button"
          className="btn-primary"
          disabled={team.candidates.length === 0}
          onClick={() => {
            setPicked([]);
            setLevel("see");
            setAdding(true);
          }}
        >
          + Add person
        </button>
      </div>

      <ul className="mt-4 overflow-hidden rounded-[6px] border border-[var(--hairline)] bg-[var(--panel)]">
        {team.team.map((p) => (
          <li key={p.id} className="flex min-h-16 items-center gap-3 border-b border-[var(--hairline)] px-4 py-2.5 last:border-b-0">
            <span
              className={`grid size-10 shrink-0 place-items-center rounded-[6px] font-mono text-sm ${
                p.source === "owner" ? "bg-[var(--color-jx-wash)] text-[var(--link)]" : "bg-[var(--color-ink-wash)] text-[var(--link)]"
              }`}
            >
              {initial(p.name)}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium">
                {p.name}
                {p.is_you && <span className="ml-1.5 font-normal text-[var(--fg-faint)]">you</span>}
              </span>
              {p.source === "work" ? (
                <>
                  <span className="block truncate text-xs text-[var(--fg-dim)]">{p.role}</span>
                  <Chips p={p} />
                </>
              ) : (
                <span className="block truncate text-xs text-[var(--fg-dim)]">
                  {p.role && p.source !== "owner" ? `${p.role} · ` : ""}
                  {status(p)}
                </span>
              )}
            </span>
            {p.source === "work" && (
              <button
                type="button"
                className="btn-secondary"
                onClick={() => {
                  setDraft({ level: p.level ?? "see", tasks: p.tasks ?? p.level ?? "see", files: p.files ?? p.level ?? "see", share: p.share ? String(p.share) : "" });
                  setEditing(p.id);
                }}
              >
                Control
              </button>
            )}
            {p.source === "work" && (
              <RowMenu
                label={`Actions for ${p.name}`}
                items={[
                  { label: "Remove from this work", icon: <span aria-hidden>×</span>, hot: true, run: () => run(() => admin.removeFromWork(workId, p.id), `${p.name} removed.`) },
                ]}
              />
            )}
          </li>
        ))}
      </ul>

      {onlyOwner && (
        <p className="mt-3 text-sm text-[var(--fg-dim)]">
          Nobody else is on this work yet. Add a person to share it.
        </p>
      )}
      <p className="mt-3 max-w-[56ch] text-xs text-[var(--fg-faint)]">
        Passwords (Logins) stay separate: pick them per person in Settings, Team. Someone who has the whole client is changed there too.
      </p>

      <Modal open={editedPerson !== null} onClose={() => setEditing(null)} label="What this person can do on this work">
        {editedPerson && (
          <div className={DIALOG}>
            <DialogHead
              icon="person"
              title={editedPerson.name}
              note={`${editedPerson.role} · the role sets the top level`}
            />
            <div className="min-h-0 flex-1 overflow-y-auto">
              <Levels label="The work itself" hint="name, notes, status" value={draft.level} max="manage" options={["see", "manage"]} onChange={(l) => setDraft((d) => ({ ...d, level: l as "see" | "manage" }))} />
              <Levels
                label="Tasks"
                hint="of this work"
                value={draft.tasks}
                max={editedPerson.max?.tasks ?? "manage"}
                options={["none", "see", "manage"]}
                onChange={(l) => setDraft((d) => ({ ...d, tasks: l }))}
                note={editedPerson.max?.tasks !== "manage" ? `Edit is off: ${editedPerson.name}'s role allows tasks up to ${WORD[editedPerson.max?.tasks ?? "none"]}.` : undefined}
              />
              <Levels
                label="Files"
                hint="of this work"
                value={draft.files}
                max={editedPerson.max?.files ?? "manage"}
                options={["none", "see", "manage"]}
                onChange={(l) => setDraft((d) => ({ ...d, files: l }))}
                note={editedPerson.max?.files !== "manage" ? `Edit is off: ${editedPerson.name}'s role allows files up to ${WORD[editedPerson.max?.files ?? "none"]}.` : undefined}
              />
              {team?.shares?.supported && (
                <div className="border-b border-[var(--hairline)] px-4 sm:px-6 py-4">
                  <div className="flex items-baseline justify-between gap-3">
                    <b className="text-sm font-semibold">Share of the price</b>
                    <span className="text-xs text-[var(--fg-dim)]">paid when the client has paid in full</span>
                  </div>
                  <div className="mt-2 flex items-center gap-2">
                    <input
                      inputMode="decimal"
                      aria-label="Share in percent"
                      placeholder="0"
                      value={draft.share}
                      onChange={(e) => setDraft((d) => ({ ...d, share: e.target.value.replace(",", ".") }))}
                      className="min-h-11 w-24 rounded-[6px] border border-[var(--hairline)] bg-[var(--ground)] px-3 text-right font-mono text-sm tabular-nums"
                    />
                    <span className="font-mono text-sm text-[var(--fg-dim)]">%</span>
                    <span className="ml-auto font-mono text-sm tabular-nums text-[var(--fg-dim)]">
                      = {(((Number(draft.share) || 0) / 100) * team.shares.base).toLocaleString("en-GB", { maximumFractionDigits: 2 })} MAD
                    </span>
                  </div>
                  <div className="mt-2 flex gap-2" role="radiogroup" aria-label="Worked out on">
                    {(["price", "net"] as const).map((b) => (
                      <button
                        key={b}
                        type="button"
                        role="radio"
                        aria-checked={team.shares?.basis === b}
                        disabled={busy}
                        onClick={() => run(() => admin.setShareBasis(workId, b), b === "net" ? "Shares now come off the price less costs." : "Shares now come off the price.")}
                        className={`flex-1 ${chip(team.shares?.basis === b)}`}
                      >
                        {b === "price" ? "Of the price" : "Of price less costs"}
                      </button>
                    ))}
                  </div>
                  <p className="mt-2 text-xs text-[var(--fg-faint)]">
                    Price {team.shares.price.toLocaleString("en-GB")} · costs {team.shares.expenses.toLocaleString("en-GB")} · worked out on {team.shares.base.toLocaleString("en-GB")} MAD.{" "}
                    {team.shares.fully_paid ? "The client has paid in full: shares are owed." : "Not owed yet: the client has not paid in full."}
                  </p>
                </div>
              )}
              {editedPerson.share ? (
                <div className="border-t border-[var(--hairline)] px-4 sm:px-6 py-4" data-testid="payout">
                  <b className="text-sm font-semibold">Payout</b>
                  {editedPerson.paid_out_at ? (
                    <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
                      <p className="text-sm text-[var(--fg-dim)]">Paid out on {editedPerson.paid_out_at}. This is a note only: no money moves from here.</p>
                      <button type="button" disabled={busy} className="btn-secondary" onClick={() => run(() => admin.setWorkLevel(workId, editedPerson.id, { paid: false }), "Payout note removed.")}>
                        Undo
                      </button>
                    </div>
                  ) : editedPerson.owed ? (
                    <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
                      <p className="text-sm text-[var(--fg-dim)]">The client has paid in full. Note it here once you have paid {editedPerson.name}.</p>
                      <button type="button" disabled={busy} className="btn-primary" onClick={() => run(() => admin.setWorkLevel(workId, editedPerson.id, { paid: true }), `Marked as paid to ${editedPerson.name}.`)}>
                        Mark as paid
                      </button>
                    </div>
                  ) : (
                    <p className="mt-2 text-sm text-[var(--fg-faint)]">Not owed yet: the client has not paid the whole work.</p>
                  )}
                </div>
              ) : null}
              <p className="px-4 sm:px-6 py-3 text-xs text-[var(--fg-faint)]">Passwords (Logins) stay separate: set them per person in Settings, Team.</p>
            </div>
            <DialogFoot>
              <button type="button" className="btn-secondary" onClick={() => setEditing(null)}>
                Cancel
              </button>
              <button
                type="button"
                className="btn-primary"
                disabled={busy}
                onClick={async () => {
                  if (await run(() => admin.setWorkLevel(workId, editedPerson.id, { level: draft.level, tasks: draft.tasks, files: draft.files, share: draft.share === "" ? null : Number(draft.share) }), `${editedPerson.name} updated.`)) setEditing(null);
                }}
              >
                Save
              </button>
            </DialogFoot>
          </div>
        )}
      </Modal>

      <Modal open={adding} onClose={() => setAdding(false)} label="Add people to this work">
        <div className={DIALOG}>
        <DialogHead icon="team" title="Add people to this work" />
        <ul className="min-h-0 flex-1 overflow-y-auto">
          {team.candidates.map((c) => {
            const on = picked.includes(c.id);
            return (
              <li key={c.id}>
                <label className="flex min-h-14 cursor-pointer items-center gap-3 border-b border-[var(--hairline)] px-4 sm:px-6 py-2">
                  <input
                    type="checkbox"
                    checked={on}
                    onChange={() => setPicked((p) => (on ? p.filter((id) => id !== c.id) : [...p, c.id]))}
                    className="size-5 accent-[var(--link)]"
                  />
                  <span className="grid size-9 shrink-0 place-items-center rounded-[6px] bg-[var(--color-ink-wash)] font-mono text-sm text-[var(--link)]">{initial(c.name)}</span>
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium">{c.name}</span>
                    <span className="block truncate text-xs text-[var(--fg-dim)]">{c.role ?? c.email}</span>
                  </span>
                </label>
              </li>
            );
          })}
        </ul>
        <div className="flex items-center gap-2 px-4 sm:px-6 pt-4" role="radiogroup" aria-label="What they can do">
          {(["see", "manage"] as const).map((l) => (
            <button
              key={l}
              type="button"
              role="radio"
              aria-checked={level === l}
              onClick={() => setLevel(l)}
              className={`flex-1 ${chip(level === l)}`}
            >
              {LEVEL_LABEL[l]}
            </button>
          ))}
        </div>
        <p className="px-4 sm:px-6 pb-4 pt-2 text-xs text-[var(--fg-faint)]">You can change this later, person by person.</p>
        <DialogFoot>
          <button type="button" className="btn-secondary" onClick={() => setAdding(false)}>
            Cancel
          </button>
          <button
            type="button"
            className="btn-primary"
            disabled={busy || picked.length === 0}
            onClick={async () => {
              if (await run(() => admin.addToWork(workId, picked, level), picked.length === 1 ? "Person added." : "People added.")) setAdding(false);
            }}
          >
            {picked.length ? `Add ${picked.length} ${picked.length === 1 ? "person" : "people"}` : "Add"}
          </button>
        </DialogFoot>
        </div>
      </Modal>
    </div>
  );
}

/** What the signed-in person is owed on this work: their own line, nothing else. Shows nothing when they have no share. */
export function MyShareLine({ workId }: { workId: number }) {
  const [share, setShare] = useState<MyShare | null>(null);
  useEffect(() => {
    let live = true;
    admin.myShare(workId).then((s) => live && setShare(s)).catch(() => live && setShare(null));
    return () => {
      live = false;
    };
  }, [workId]);
  if (!share) return null;
  return (
    <span>
      <span className="block text-xs text-[var(--fg-dim)]">Your share</span>
      <span className="mt-0.5 block text-sm tabular-nums">
        {share.percent}% · {share.amount.toLocaleString("en-GB", { maximumFractionDigits: 2 })} MAD{" "}
        <span className={share.owed ? "text-[var(--link)]" : "text-[var(--fg-faint)]"}>{share.owed ? "owed" : "after the client pays in full"}</span>
      </span>
    </span>
  );
}
