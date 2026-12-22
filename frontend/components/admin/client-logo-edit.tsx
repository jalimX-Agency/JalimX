"use client";

import { useRef, useState } from "react";

import { ClientMark, useClientLogos } from "@/components/admin/client-mark";
import { useConfirm } from "@/components/admin/confirm";
import { useToast } from "@/components/admin/toast";
import { admin, type Client, type ClientLogo } from "@/lib/admin/client";
import { smallLogo } from "@/lib/admin/logo-image";

/** The logo on the client's own page, which is also where it is changed. */
export function ClientLogoEdit({ client, canEdit }: { client: Client; canEdit: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const { logos, put } = useClientLogos();
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const ask = useConfirm();
  const logo = logos?.get(client.id);

  if (!canEdit) return <ClientMark id={client.id} name={client.name} size="lg" />;

  async function run(change: () => Promise<ClientLogo[]>, done: string, failed: string) {
    setBusy(true);
    try {
      put(await change());
      toast.success(done);
    } catch (e) {
      toast.error(e, failed);
    } finally {
      setBusy(false);
    }
  }

  function choose(file: File | undefined) {
    if (!file) return;
    run(async () => admin.uploadClientLogo(client.id, await smallLogo(file)), "Logo saved.", "The logo was not saved.");
  }

  async function remove() {
    const yes = await ask({
      title: `Remove the logo of ${client.name}?`,
      body: ["Their initials are shown instead, or the logo on their case study if it has one."],
      confirmLabel: "Remove logo",
      tone: "danger",
    });
    if (yes) run(() => admin.removeClientLogo(client.id), "Logo removed.", "The logo was not removed.");
  }

  return (
    <div className="flex shrink-0 flex-col items-start gap-1">
      <input
        ref={input}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/svg+xml"
        className="hidden"
        aria-label={`Logo of ${client.name}`}
        onChange={(e) => {
          choose(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      <button
        type="button"
        disabled={busy}
        onClick={() => input.current?.click()}
        aria-label={logo ? "Change the logo" : "Add a logo"}
        title={logo ? "Change the logo" : "Add a logo"}
        className={`rounded-[8px] outline-offset-2 hover:opacity-80 ${busy ? "animate-pulse" : ""}`}
      >
        <ClientMark id={client.id} name={client.name} size="lg" />
      </button>
      <span className="flex gap-2 text-xs">
        <button type="button" disabled={busy} onClick={() => input.current?.click()} className="tap-link text-[var(--link)] hover:underline">
          {busy ? "Saving…" : logo ? "Change" : "Add logo"}
        </button>
        {logo?.own && !busy && (
          <button type="button" onClick={remove} className="tap-link text-[var(--fg-dim)] hover:underline">
            Remove
          </button>
        )}
      </span>
    </div>
  );
}
