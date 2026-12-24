import { notFound, redirect } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { logs } from "@/lib/db/schema";
import { viewer } from "@/lib/web/context";
import { isUuid } from "@/lib/web/uuid";

/*
 * Old links to a log entry. An entry that stood alone is a job now, one that
 * was on a project is an update on it, and only its row knows which.
 */
export default async function OldEntryPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { scope } = await viewer();
  if (!isUuid(id)) notFound();
  const [row] = await db
    .select({ jobId: logs.movedToJobId })
    .from(logs)
    .where(and(eq(logs.id, id), eq(logs.propertyId, scope.propertyId)));
  if (!row) notFound();
  redirect(row.jobId ? `/work/${row.jobId}` : `/work/updates/${id}`);
}
