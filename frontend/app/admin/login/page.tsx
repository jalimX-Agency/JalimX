"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";

import { JxMark } from "@/components/brand/logo";
import { admin, ApiError } from "@/lib/admin/client";

const FIELDS = [
  { name: "email", label: "Email", type: "email", auto: "username" },
  { name: "password", label: "Password", type: "password", auto: "current-password" },
] as const;

/** Only a page of this dashboard: a link cannot send someone elsewhere after signing in. */
function backTo(next: string | null) {
  return next && /^\/admin(?:[/?]|$)/.test(next) && !/^\/admin\/login/.test(next) && !/[\\]|\/\//.test(next)
    ? next
    : "/admin";
}

function SignedOutNote() {
  return useSearchParams().get("expired") ? (
    <p role="status" className="mt-8 border-l-2 border-[var(--link)] bg-[var(--panel)] px-4 py-3 text-sm text-[var(--fg-dim)]">
      You were signed out because it had been a while. Sign in and you go back to the page you were on.
    </p>
  ) : null;
}

export default function LoginPage() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);

    setBusy(true);
    setError(null);

    try {
      await admin.login(
        String(form.get("email")),
        String(form.get("password")),
        form.get("remember") === "on",
      );
      router.replace(backTo(new URLSearchParams(window.location.search).get("next")));
    } catch (e) {
      // Laravel answers a wrong password and an unknown email with the same
      // message on purpose; show it as it comes rather than guessing which.
      setError(
        e instanceof ApiError
          ? (e.errors.email?.[0] ?? e.message)
          : "Could not reach the server.",
      );
      setBusy(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center px-6">
      <div className="w-full max-w-sm">
        <div className="flex items-center gap-2.5">
          <JxMark className="h-6 w-auto" />
          <span className="font-display text-[0.95rem] font-semibold uppercase tracking-[0.075em]">
            JalimX
          </span>
          <span className="ml-auto font-mono text-[0.75rem] uppercase tracking-[0.14em] text-[var(--fg-faint)]">
            Dashboard
          </span>
        </div>

        {/* useSearchParams needs a boundary for the static build. */}
        <Suspense>
          <SignedOutNote />
        </Suspense>

        <form onSubmit={onSubmit} className="mt-8">
          <div className="grid gap-px border border-[var(--hairline)] bg-[var(--hairline)]">
            {FIELDS.map((f) => (
              <div
                key={f.name}
                className="group flex flex-col gap-2 bg-[var(--panel)] px-4 py-3.5 transition-colors focus-within:bg-[color-mix(in_oklab,var(--link)_5%,var(--panel))]"
              >
                <label
                  htmlFor={f.name}
                  className="font-mono text-[0.75rem] uppercase tracking-[0.14em] text-[var(--fg-faint)] transition-colors group-focus-within:text-[var(--link)]"
                >
                  {f.label}
                </label>
                <input
                  id={f.name}
                  name={f.name}
                  type={f.type}
                  autoComplete={f.auto}
                  required
                  disabled={busy}
                  className="field"
                />
              </div>
            ))}
          </div>

          <label className="mt-4 flex cursor-pointer items-center gap-2.5 text-sm text-[var(--fg-dim)]">
            <input type="checkbox" name="remember" defaultChecked disabled={busy} />
            Keep me signed in on this device
          </label>

          {error && (
            <p role="alert" className="mt-4 text-sm text-[var(--signal-ink)]">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={busy}
            className="btn-primary mt-6 w-full"
          >
            {busy ? "Signing in…" : "Sign in"}
          </button>
          <p className="mt-4 text-center">
            <Link href="/admin/forgot-password" className="inline-flex min-h-11 items-center text-sm text-[var(--link)] hover:underline">
              Forgot your password?
            </Link>
          </p>
        </form>
      </div>
    </main>
  );
}
