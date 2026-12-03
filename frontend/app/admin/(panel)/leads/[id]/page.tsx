"use client";

import { useParams } from "next/navigation";
import { Suspense } from "react";

import { LeadsInbox } from "@/components/admin/leads-inbox";

/**
 * The lead's own URL, kept because the email notification links here: it
 * opens the inbox with that lead's modal already up. Closing the modal
 * returns to the plain list.
 */
export default function LeadPage() {
  const { id } = useParams<{ id: string }>();
  const leadId = Number(id);

  return (
    <Suspense>
      <LeadsInbox key={leadId} initialLeadId={leadId} />
    </Suspense>
  );
}
