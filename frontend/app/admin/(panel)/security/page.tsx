"use client";

import { useCallback, useEffect, useState } from "react";

import { useConfirm } from "@/components/admin/confirm";
import { DeviceRows } from "@/components/admin/devices";

import { useToast } from "@/components/admin/toast";
import { admin, ApiError, isSignedOut, type DeviceList } from "@/lib/admin/client";

/**
 * Your own sign-in: change the password. Open to everyone who can sign in,
 * whatever their role. Changing it signs you out on every other device.
 */
export default function SecurityPage() {
  const toast = useToast();
  const ask = useConfirm();
  const [devices, setDevices] = useState<DeviceList | null>(null);
  const [devBusy, setDevBusy] = useState(false);
  const [busy, setBusy] = useState(false);
  const [show, setShow] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const loadDevices = useCallback(
    () => admin.mySessions().then(setDevices, (e) => !isSignedOut(e) && toast.error(e, "Could not load your devices.")),
    [toast],
  );
  useEffect(() => {
    loadDevices();
  }, [loadDevices]);

  async function end(id: string) {
    setDevBusy(true);
    try {
      setDevices(await admin.endSession(id));
      toast.success("Signed out on that device.");
    } catch (e) {
      toast.error(e, "Could not sign it out.");
    } finally {
      setDevBusy(false);
    }
  }

  async function endOthers() {
    if (
      !(await ask({
        title: "Sign out everywhere else?",
        body: "Every other device is signed out. This one stays signed in.",
        confirmLabel: "Sign out the others",
        tone: "danger",
      }))
    )
      return;
    setDevBusy(true);
    try {
      setDevices(await admin.endOtherSessions());
      toast.success("Your other devices are signed out.");
    } catch (e) {
      toast.error(e, "Could not sign them out.");
    } finally {
      setDevBusy(false);
    }
  }

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formEl = event.currentTarget;
    const form = new FormData(formEl);
    const current = String(form.get("current"));
    const password = String(form.get("password"));
    const confirmation = String(form.get("confirmation"));
    if (password !== confirmation) {
      setErrors({ confirmation: "The two passwords are not the same." });
      return;
    }
    setBusy(true);
    setErrors({});
    try {
      await admin.changePassword(current, password, confirmation);
      formEl.reset();
      toast.success("Password changed. Your other devices were signed out.");
    } catch (e) {
      if (e instanceof ApiError && e.errors) {
        setErrors({
          current: e.errors.current_password?.[0] ?? "",
          password: e.errors.password?.[0] ?? "",
          form: e.errors.current_password || e.errors.password ? "" : e.message,
        });
      } else {
        toast.error(e, "Could not change the password.");
      }
    } finally {
      setBusy(false);
    }
  }

  const type = show ? "text" : "password";
  const input = "field min-h-11 w-full border border-[var(--hairline)] bg-[var(--panel)] px-3 py-2.5 text-sm";

  return (
    <div className="w-full max-w-xl">
      <h1 className="font-display text-2xl font-semibold tracking-tight">Security</h1>
      <p className="mt-2 text-sm text-[var(--fg-dim)]">Your password and where you are signed in.</p>

      <form onSubmit={onSubmit} className="mt-6 flex flex-col gap-4 border border-[var(--hairline)] bg-[var(--panel)] p-5">
        <h2 className="text-base font-semibold">Change password</h2>
        <label className="flex flex-col gap-1.5 text-xs text-[var(--fg-dim)]">
          Current password
          <input name="current" type={type} autoComplete="current-password" required disabled={busy} className={input} />
          {errors.current && <span role="alert" className="text-sm text-[var(--signal-ink)]">{errors.current}</span>}
        </label>
        <label className="flex flex-col gap-1.5 text-xs text-[var(--fg-dim)]">
          New password
          <input name="password" type={type} autoComplete="new-password" minLength={12} required disabled={busy} className={input} />
          <span className="text-xs text-[var(--fg-faint)]">At least 12 characters. Changing it signs you out on other devices.</span>
          {errors.password && <span role="alert" className="text-sm text-[var(--signal-ink)]">{errors.password}</span>}
        </label>
        <label className="flex flex-col gap-1.5 text-xs text-[var(--fg-dim)]">
          Repeat new password
          <input name="confirmation" type={type} autoComplete="new-password" minLength={12} required disabled={busy} className={input} />
          {errors.confirmation && <span role="alert" className="text-sm text-[var(--signal-ink)]">{errors.confirmation}</span>}
        </label>
        <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-sm text-[var(--fg-dim)]">
          <input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} />
          Show the passwords
        </label>
        {errors.form && <p role="alert" className="text-sm text-[var(--signal-ink)]">{errors.form}</p>}
        <div className="flex justify-end">
          <button type="submit" disabled={busy} className="cta justify-center">
            {busy ? "Saving…" : "Save password"}
          </button>
        </div>
      </form>

      <section className="mt-4 border border-[var(--hairline)] bg-[var(--panel)] p-5">
        <h2 className="text-base font-semibold">Where you are signed in</h2>
        <p className="mb-2 mt-1 text-sm text-[var(--fg-dim)]">Sessions of your account.</p>
        {devices ? <DeviceRows list={devices} onEnd={end} busy={devBusy} /> : <p className="py-3 text-sm text-[var(--fg-faint)]">Loading…</p>}
        <div className="mt-4 flex justify-end">
          <button
            type="button"
            onClick={endOthers}
            disabled={devBusy}
            className="min-h-11 border border-[color-mix(in_oklab,var(--color-signal)_40%,transparent)] bg-[var(--panel)] px-4 text-sm font-medium text-[var(--signal-ink)] disabled:opacity-60"
          >
            Sign out everywhere else
          </button>
        </div>
      </section>
    </div>
  );
}
