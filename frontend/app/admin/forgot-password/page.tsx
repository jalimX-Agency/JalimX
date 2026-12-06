"use client";

import Link from "next/link";
import { useState } from "react";

import { JxMark } from "@/components/brand/logo";
import { admin, ApiError } from "@/lib/admin/client";

/**
 * Asks for a reset link. The answer is the same for every address, so this
 * page cannot be used to find out who has an account.
 */
export default function ForgotPasswordPage() {
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const email = String(new FormData(event.currentTarget).get("email"));
    setBusy(true);
    setError(null);
    try {
      await admin.forgotPassword(email);
      setSent(email);
    } catch (e) {
      setError(
        e instanceof ApiError && e.status === 429
          ? "Too many tries. Wait a minute and try again."
          : e instanceof ApiError
            ? (e.errors.email?.[0] ?? e.message)
            : "Could not reach the server.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center px-6">
      <div className="w-full max-w-sm">
        <div className="flex items-center gap-2.5">
          <JxMark className="h-6 w-auto" />
          <span className="font-display text-[0.95rem] font-semibold uppercase tracking-[0.075em]">JalimX</span>
        </div>

        {sent ? (
          <div className="mt-8" role="status">
            <h1 className="font-display text-xl font-semibold">Check your email</h1>
            <p className="mt-2 text-sm leading-relaxed text-[var(--fg-dim)]">
              If <span className="text-[var(--fg)]">{sent}</span> belongs to an account, a link is on its way. It works
              for 60 minutes, once.
            </p>
          </div>
        ) : (
          <form onSubmit={onSubmit} className="mt-8 flex flex-col gap-4">
            <div>
              <h1 className="font-display text-xl font-semibold">Forgot your password?</h1>
              <p className="mt-1 text-sm text-[var(--fg-dim)]">
                Enter your email. We send a link to choose a new one.
              </p>
            </div>
            <label className="flex flex-col gap-1.5 text-xs text-[var(--fg-dim)]">
              Email
              <input name="email" type="email" autoComplete="username" required disabled={busy} className="field border border-[var(--hairline)] bg-[var(--panel)] px-3 py-2.5" />
            </label>
            {error && (
              <p role="alert" className="text-sm text-[var(--signal-ink)]">
                {error}
              </p>
            )}
            <button type="submit" disabled={busy} className="cta w-full justify-center">
              {busy ? "Sending…" : "Send the link"}
            </button>
          </form>
        )}

        <p className="mt-4 text-center">
          <Link href="/admin/login" className="inline-flex min-h-11 items-center text-sm text-[var(--link)] hover:underline">
            Back to sign in
          </Link>
        </p>
      </div>
    </main>
  );
}
