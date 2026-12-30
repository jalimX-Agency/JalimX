"use client";

import { DialogFoot, DialogHead, Modal, QUIET_HOT } from "@/components/admin/modal";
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
          <DialogHead icon="file" title={file.name} note={`${KIND_LABEL[file.kind]} · ${size(file.size)}`} />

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
                <p className="text-sm font-medium">
                  No preview for this kind of file
                </p>
                <p className="text-sm text-[var(--fg-dim)]">
                  Download it to read it. Only PDFs and images open here.
                </p>
              </div>
            )}
          </div>

          <DialogFoot
            start={
              <button type="button" onClick={() => onDelete(file)} className={QUIET_HOT}>
                Delete
              </button>
            }
          >
              <a
                href={url}
                target="_blank"
                rel="noreferrer"
                className="btn-secondary text-[var(--fg)]"
              >
                Open in a tab
              </a>
              <a
                href={admin.attachmentDownload(file.id)}
                className="btn-primary"
              >
                Download
              </a>
          </DialogFoot>
        </div>
      )}
    </Modal>
  );
}
