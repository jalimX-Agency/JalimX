"use client";

import { useState } from "react";

import { useToast } from "@/components/admin/toast";
import { admin, ApiError } from "@/lib/admin/client";

/**
 * Your own sign-in: change the password. Open to everyone who can sign in,
 * whatever their role. Changing it signs you out on every other device.
 */
export default function SecurityPage() {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [show, setShow] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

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
      <p className="mt-2 text-sm text-[var(--fg-dim)]">Your password.</p>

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
    </div>
  );
}
