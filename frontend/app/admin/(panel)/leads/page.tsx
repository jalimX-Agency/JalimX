"use client";

import { Suspense } from "react";

import { LeadsInbox } from "@/components/admin/leads-inbox";

export default function LeadsPage() {
  // useSearchParams needs a boundary for the static build of /admin.
  return (
    <Suspense>
      <LeadsInbox />
    </Suspense>
  );
}
