import { sql } from "drizzle-orm";
import type { Executor, PropertyScope } from "../core/types";

/**
 * What a job has cost so far. An accepted quote and the updates that paid it are
 * the same money, so labour is whichever of the two is larger, never the sum.
 */
export async function projectSpend(
  exec: Executor,
  scope: PropertyScope,
  jobId: string,
): Promise<{ spent: number; total: number }> {
  const [row] = await exec.execute<{
    materials: string;
    updates: string;
    quotes: string;
  }>(sql`
    select
      (select coalesce(sum(m.cost), 0)::text from materials m
        where m.project_id = p.id and m.deleted_at is null) as materials,
      (select coalesce(sum(l.cost), 0)::text from logs l
        where l.project_id = p.id and l.deleted_at is null and l.moved_to_job_id is null) as updates,
      (select coalesce(sum(q.amount), 0)::text from quotes q
        where q.project_id = p.id and q.deleted_at is null and q.status = 'accepted') as quotes
    from projects p
    where p.id = ${jobId} and p.property_id = ${scope.propertyId} and p.deleted_at is null`);
  if (!row) return { spent: 0, total: 0 };
  const cents = (v: string) => Math.round(Number(v) * 100);
  const [materials, updates, quotes] = [
    cents(row.materials),
    cents(row.updates),
    cents(row.quotes),
  ];
  return {
    spent: (materials + updates) / 100,
    total: (materials + Math.max(updates, quotes)) / 100,
  };
}
