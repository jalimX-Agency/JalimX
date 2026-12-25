import { redirect } from "next/navigation";

/**
 * The tasks live in Calendar now (List and Board). This address stays: the
 * button of the approved WhatsApp reminder template points at it.
 */
export default function TasksPage() {
  redirect("/admin/calendar?view=list");
}
