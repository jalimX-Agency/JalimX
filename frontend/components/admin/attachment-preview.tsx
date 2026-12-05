"use client";

import { Modal } from "@/components/admin/modal";
import { admin, type Attachment, type AttachmentKind } from "@/lib/admin/client";

/**
 * A file read in place: a PDF or an image opens over the dialog instead
 * of sending the person to a new tab and back. The file itself comes
 * from the same preview route the "Open in a tab" link uses - the
 * server decrypts it and decides it is safe to show; this modal only
 * chooses the frame. Word and Excel files never reach it (the list
 * keeps them as plain downloads), but the empty state stays as the
 * honest answer if one ever does.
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

export function AttachmentPreview({
  file,
  onClose,
  onDelete,
}: {
  file: Attachment | null;
  onClose: () => void;
  onDelete: (file: Attachment) => void;
}) {
  const url = file ? admin.attachmentPreview(file.id) : "";
  const isPdf = file ? /\.pdf$/i.test(file.name) : false;
  const isImage = file ? /\.(jpe?g|png|webp|avif|heic)$/i.test(file.name) : false;

  return (
    <Modal open={file !== null} onClose={onClose} label={file?.name ?? "File preview"} huge>
      {file && (
        <div className="flex h-full flex-col sm:h-[min(42rem,calc(100dvh-3rem))]">
          <div className="flex flex-none items-center gap-4 border-b border-[var(--hairline)] px-5 py-3">
            <div className="min-w-0">
              <p className="font-mono text-[0.6875rem] uppercase tracking-[0.14em] text-[var(--fg-faint)]">
                {KIND_LABEL[file.kind]} · {size(file.size)}
              </p>
              <p className="mt-1 truncate text-sm font-semibold">{file.name}</p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close the preview"
              className="ml-auto flex h-7 w-7 flex-none items-center justify-center rounded-[6px] border border-[var(--hairline)] text-sm text-[var(--fg-dim)] hover:border-[var(--fg)] hover:text-[var(--fg)]"
            >
              ✕
            </button>
          </div>

          <div className="min-h-0 flex-1 overflow-hidden bg-[var(--color-ink-wash)]">
            {isPdf ? (
              <iframe src={url} title={file.name} className="h-full w-full border-0" />
            ) : isImage ? (
              <div className="flex h-full items-center justify-center overflow-y-auto p-5">
                {/* a file from the bucket, not a site asset */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={url} alt={file.name} className="max-h-full max-w-full border border-[var(--hairline)] bg-[var(--panel)]" />
              </div>
            ) : (
              <div className="flex h-full flex-col items-center justify-center gap-2 p-8 text-center">
                <p className="font-mono text-[0.6875rem] uppercase tracking-[0.14em] text-[var(--fg-faint)]">
                  No preview for this kind of file
                </p>
                <p className="text-sm text-[var(--fg-dim)]">
                  Download it to read it. Only PDFs and images open here.
                </p>
              </div>
            )}
          </div>

          <div className="flex flex-none items-center gap-2 border-t border-[var(--hairline)] bg-[var(--panel)] px-5 py-3">
            <span className="hidden font-mono text-[0.6875rem] uppercase tracking-[0.14em] text-[var(--fg-faint)] sm:inline">
              Esc closes
            </span>
            <div className="ml-auto flex items-center gap-2">
              <button
                type="button"
                onClick={() => onDelete(file)}
                className="px-2 py-2 text-xs text-[var(--fg-faint)] hover:text-[var(--signal-ink)]"
              >
                Delete
              </button>
              <a
                href={url}
                target="_blank"
                rel="noreferrer"
                className="rounded-[6px] border border-[var(--hairline)] bg-[var(--panel)] px-3.5 py-2 font-mono text-[0.6875rem] uppercase tracking-[0.12em] text-[var(--fg)] hover:border-[var(--fg)]"
              >
                Open in a tab
              </a>
              <a
                href={admin.attachmentDownload(file.id)}
                className="rounded-[6px] bg-[var(--fg)] px-4 py-2 font-mono text-[0.6875rem] uppercase tracking-[0.12em] text-[var(--ground)]"
              >
                Download
              </a>
            </div>
          </div>
        </div>
      )}
    </Modal>
  );
}
