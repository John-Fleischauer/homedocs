/*
 * "Next time": what a job taught, written when it was finished or on one of its
 * updates. Homebox and paperless have nowhere to put it. It shows on the place,
 * fixture, part and upkeep it is about, and on Home once its reminder date comes.
 */

import { sql } from "drizzle-orm";
import type { Executor, PropertyScope } from "../core/types";
import { localDay } from "../web/format";
import { aboutSql, type About } from "./about";

export type Lesson = {
  jobId: string;
  /** Set when it was written on an update rather than on the job itself. */
  updateId: string | null;
  title: string;
  day: string;
  text: string;
  remindAfter: string | null;
};

/* Both places a lesson can be written, as one list. `p` is the job. */
function lessonRows(scope: PropertyScope) {
  return sql`(
    select p.id as "jobId", null::uuid as "updateId", p.title, coalesce(p.done_on, p.created_at::date)::text as day,
      p.next_time as text, p.remind_after::text as "remindAfter", p.created_at as at
    from projects p
    where p.property_id = ${scope.propertyId} and p.deleted_at is null and (p.next_time <> '' or p.remind_after is not null)
    union all
    select p.id, l.id, case when l.title = '' then p.title else l.title end, l.happened_on::text,
      l.next_time, l.remind_after::text, l.created_at
    from logs l join projects p on p.id = l.project_id
    where l.property_id = ${scope.propertyId} and l.deleted_at is null and l.moved_to_job_id is null
      and p.deleted_at is null and (l.next_time <> '' or l.remind_after is not null)
  )`;
}

/** The newest lessons about something: a fixture, a place, a part. */
export async function lessonsAbout(
  exec: Executor,
  scope: PropertyScope,
  about: About,
  limit = 3,
): Promise<Lesson[]> {
  const rows = await exec.execute<Lesson>(sql`
    select x."jobId", x."updateId", x.title, x.day, x.text, x."remindAfter"
    from ${lessonRows(scope)} x join projects on projects.id = x."jobId"
    where x.text <> '' and ${aboutSql(about)}
    order by x.day desc, x.at desc limit ${limit}`);
  return [...rows];
}

/** What a set of jobs taught, newest first. */
export async function lessonsFrom(
  exec: Executor,
  scope: PropertyScope,
  jobIds: string[],
): Promise<Lesson[]> {
  if (jobIds.length === 0) return [];
  const rows = await exec.execute<Lesson>(sql`
    select x."jobId", x."updateId", x.title, x.day, x.text, x."remindAfter"
    from ${lessonRows(scope)} x
    where x.text <> '' and x."jobId" in (${sql.join(
      jobIds.map((id) => sql`${id}::uuid`),
      sql`, `,
    )})
    order by x.day desc, x.at desc`);
  return [...rows];
}

/**
 * Reminders that have come round: from their date, never before it, and for a
 * month after. One that shows early gets ignored, and then so does the next.
 */
export async function remindersDue(
  exec: Executor,
  scope: PropertyScope,
  now = new Date(),
): Promise<Lesson[]> {
  const from = localDay(new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000));
  const rows = await exec.execute<Lesson>(sql`
    select x."jobId", x."updateId", x.title, x.day, x.text, x."remindAfter"
    from ${lessonRows(scope)} x
    where x."remindAfter" between ${from} and ${localDay(now)}
    order by x."remindAfter", x.title`);
  return [...rows];
}
