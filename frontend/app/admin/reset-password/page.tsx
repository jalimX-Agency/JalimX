"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";

import { JxMark } from "@/components/brand/logo";
import { admin, ApiError } from "@/lib/admin/client";

/** Where a reset link lands: a new password, then straight in. */
export default function ResetPasswordPage() {
  return (
    <Suspense fallback={null}>
      <Reset />
    </Suspense>
  );
}

function Reset() {
  const router = useRouter();
  const params = useSearchParams();
  const token = params.get("token") ?? "";
  const email = params.get("email") ?? "";
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const password = String(form.get("password"));
    const confirmation = String(form.get("confirmation"));
    if (password !== confirmation) {
      setError("The two passwords are not the same.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await admin.resetPassword(token, email, password, confirmation);
      router.replace("/admin");
    } catch (e) {
      setError(
        e instanceof ApiError
          ? (e.errors?.password?.[0] ?? e.errors?.email?.[0] ?? e.message)
          : "Could not reach the server.",
      );
      setBusy(false);
    }
  }

  const incomplete = !token || !email;

  return (
    <main className="flex min-h-screen items-center justify-center px-6">
      <div className="w-full max-w-sm">
        <div className="flex items-center gap-2.5">
          <JxMark className="h-6 w-auto" />
          <span className="font-display text-[0.95rem] font-semibold uppercase tracking-[0.075em]">JalimX</span>
        </div>

        {incomplete ? (
          <p role="alert" className="mt-8 text-sm text-[var(--signal-ink)]">
            This link is incomplete. Open it again from the email, or ask for a new one.
          </p>
        ) : (
          <form onSubmit={onSubmit} className="mt-8 flex flex-col gap-4">
            <div>
              <h1 className="font-display text-xl font-semibold">Choose a new password</h1>
              <p className="mt-1 text-sm text-[var(--fg-dim)]">
                For <span className="text-[var(--fg)]">{email}</span>. At least 12 characters. You will be signed out
                everywhere else.
              </p>
            </div>
            <label className="flex flex-col gap-1.5 text-xs text-[var(--fg-dim)]">
              New password
              <input name="password" type="password" autoComplete="new-password" minLength={12} required disabled={busy} className="field border border-[var(--hairline)] bg-[var(--panel)] px-3 py-2.5" />
            </label>
            <label className="flex flex-col gap-1.5 text-xs text-[var(--fg-dim)]">
              The same password again
              <input name="confirmation" type="password" autoComplete="new-password" minLength={12} required disabled={busy} className="field border border-[var(--hairline)] bg-[var(--panel)] px-3 py-2.5" />
            </label>
            {error && (
              <p role="alert" className="text-sm text-[var(--signal-ink)]">
                {error}
              </p>
            )}
            <button type="submit" disabled={busy} className="cta w-full justify-center">
              {busy ? "Saving…" : "Save and sign in"}
            </button>
          </form>
        )}

        <p className="mt-4 text-center">
          <Link href="/admin/forgot-password" className="inline-flex min-h-11 items-center text-sm text-[var(--link)] hover:underline">
            Ask for a new link
          </Link>
        </p>
      </div>
    </main>
  );
}
