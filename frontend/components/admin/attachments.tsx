"use client";

import { useRef, useState } from "react";

import { AttachmentPreview } from "@/components/admin/attachment-preview";
import { Icon } from "@/components/admin/client-parts";
import { useConfirm } from "@/components/admin/confirm";
import { useToast } from "@/components/admin/toast";
import {
  admin,
  ATTACHMENT_KINDS,
  type Attachment,
  type AttachmentKind,
  type Engagement,
} from "@/lib/admin/client";

/**
 * The paperwork kept against a piece of work.
 *
 * Filed by what it is rather than by filename, because a folder of
 * "scan_002.pdf" answers no question anyone ever asks. A PDF or an image
 * opens in a tab; everything else is handed over as a download, because
 * previewing a Word file means asking the browser to guess.
 *
 * The files are encrypted in the bucket, so the name shown here is the
 * only readable thing about them outside this page.
 */

const KIND_LABEL: Record<AttachmentKind, string> = {
  contract: "Contract",
  quote: "Quote",
  brief: "Brief",
  image: "Image",
  invoice: "Invoice",
  other: "Other",
};

function size(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

export function Attachments({
  engagement,
  onChanged,
}: {
  engagement: Engagement;
  onChanged: (next: Engagement) => void;
}) {
  const [kind, setKind] = useState<AttachmentKind>("contract");
  const [progress, setProgress] = useState<number | null>(null);
  const [preview, setPreview] = useState<Attachment | null>(null);
  const picker = useRef<HTMLInputElement>(null);
  const ask = useConfirm();
  const toast = useToast();

  const files = engagement.attachments;

  const replaceFiles = (next: Attachment[]) => onChanged({ ...engagement, attachments: next });

  async function upload(file: File) {
    setProgress(0);
    try {
      const added = await admin.uploadAttachment(engagement.id, kind, file, setProgress);
      replaceFiles([added, ...files]);
      toast.success(`${added.name} uploaded.`);
    } catch (e) {
      toast.error(e, "The upload failed.");
    } finally {
      setProgress(null);
      // Cleared so choosing the same file twice still fires a change.
      if (picker.current) picker.current.value = "";
    }
  }

  async function remove(file: Attachment) {
    if (
      !(await ask({
        title: `Delete ${file.name}?`,
        body: "The file is removed from storage, not just from this list.",
        confirmLabel: "Delete",
        tone: "danger",
      }))
    ) {
      return;
    }
    try {
      await admin.removeAttachment(file.id);
      replaceFiles(files.filter((f) => f.id !== file.id));
      toast.success(`${file.name} deleted.`);
    } catch (e) {
      toast.error(e, "Could not delete it.");
    }
  }

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h4 className="panel-title">Files</h4>
        <div className="flex flex-wrap items-center gap-2">
          <label className="sr-only" htmlFor={`kind-${engagement.id}`}>
            What kind of file
          </label>
          <select
            id={`kind-${engagement.id}`}
            className="admin-input !w-auto text-sm"
            value={kind}
            onChange={(e) => setKind(e.target.value as AttachmentKind)}
          >
            {ATTACHMENT_KINDS.map((k) => (
              <option key={k} value={k}>
                {KIND_LABEL[k]}
              </option>
            ))}
          </select>
          <input
            ref={picker}
            type="file"
            className="sr-only"
            aria-label="Choose a file"
            accept=".pdf,.doc,.docx,.xls,.xlsx,.csv,.txt,.jpg,.jpeg,.png,.webp,.avif,.heic"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) upload(file);
            }}
          />
          <button
            type="button"
            onClick={() => picker.current?.click()}
            disabled={progress !== null}
            className="btn-primary"
          >
            {progress === null ? "+ Upload" : `${Math.round(progress * 100)}%`}
          </button>
        </div>
      </div>


      {files.length === 0 ? (
        <div className="mt-4 flex flex-col items-center rounded-[6px] border border-dashed border-[var(--hairline)] bg-[var(--panel)] px-5 py-10 text-center">
          <span className="grid size-11 place-items-center rounded-full bg-[var(--color-jx-wash)] text-[var(--link)]">
            <Icon name="file" className="size-5" />
          </span>
          <p className="mt-3 text-sm font-medium">No files yet</p>
          <p className="mt-1 max-w-[42ch] text-sm text-[var(--fg-dim)]">
            The signed contract, the brief, anything that would otherwise only live in a mailbox.
          </p>
        </div>
      ) : (
        <ul className="mt-4 overflow-hidden rounded-[6px] border border-[var(--hairline)] bg-[var(--panel)]">
          {files.map((file) => (
            <li
              key={file.id}
              className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-[var(--hairline)] px-4 py-3 last:border-b-0"
            >
              <span className="grid size-9 shrink-0 place-items-center rounded-[6px] bg-[var(--color-ink-wash)] text-[var(--fg-dim)]">
                <Icon name="file" />
              </span>
              <span className="min-w-0 flex-1 basis-40">
                {/* A PDF or an image opens in place, over the dialog; anything
                    else is a plain download, because previewing a Word file
                    means asking the browser to guess. */}
                {file.viewable ? (
                  <button
                    type="button"
                    onClick={() => setPreview(file)}
                    className="block max-w-full truncate text-left text-sm font-medium hover:text-[var(--link)]"
                  >
                    {file.name}
                  </button>
                ) : (
                  <a
                    href={admin.attachmentDownload(file.id)}
                    className="block max-w-full truncate text-sm font-medium hover:text-[var(--link)]"
                  >
                    {file.name}
                  </a>
                )}
                <span className="block text-xs tabular-nums text-[var(--fg-dim)]">
                  {KIND_LABEL[file.kind]} · {size(file.size)}
                </span>
              </span>
              <span className="flex items-center gap-4 text-[0.8125rem]">
                {file.viewable && (
                  <a
                    href={admin.attachmentPreview(file.id)}
                    target="_blank"
                    rel="noreferrer"
                    className="tap-link text-[var(--link)] hover:underline"
                  >
                    Open ↗
                  </a>
                )}
                <a href={admin.attachmentDownload(file.id)} className="tap-link text-[var(--link)] hover:underline">
                  Download
                </a>
                <button
                  type="button"
                  onClick={() => remove(file)}
                  className="tap-link text-[var(--fg-dim)] hover:text-[var(--signal-ink)]"
                >
                  Delete
                </button>
              </span>
            </li>
          ))}
        </ul>
      )}

      <AttachmentPreview
        file={preview}
        onClose={() => setPreview(null)}
        onDelete={(f) => {
          setPreview(null);
          remove(f);
        }}
      />
    </div>
  );
}
