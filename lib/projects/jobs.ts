/*
 * Jobs as lists: what is open, what was done, and the history of a fixture or a
 * place. One query, so every row anywhere says the same things about a job.
 */

import { sql } from "drizzle-orm";
import { inTransaction } from "../core/internal";
import type { ActorContext, Executor, PropertyScope } from "../core/types";
import {
  formatDay,
  formatDollars,
  formatMoney,
  formatQty,
} from "../web/format";
import { aboutSql, type About } from "./about";
import { addMaterial, type MaterialInput } from "./materials";
import {
  addItem,
  createProject,
  STATUS_LABEL,
  type Project,
  type ProjectInput,
} from "./projects";
import { getSeries, nextTitle } from "./series";

export type JobRow = {
  id: string;
  title: string;
  status: Project["status"];
  priority: Project["priority"];
  targetDate: string | null;
  doneOn: string | null;
  cost: string | null;
  budget: string | null;
  contactName: string | null;
  places: string[];
  fixtures: string[];
  steps: number;
  stepsDone: number;
  nextStep: string | null;
  quotes: number;
  quoteLow: string | null;
  quoteHigh: string | null;
  /** Materials' and updates' costs so far; the final cost is `cost`. */
  spent: string | null;
  takes: {
    supplyId: string | null;
    name: string;
    quantity: string | null;
    unit: string;
  }[];
};

export async function listJobs(
  exec: Executor,
  scope: PropertyScope,
  filter: About & {
    show?: "open" | "done" | "dropped";
    limit?: number;
    offset?: number;
  } = {},
): Promise<JobRow[]> {
  const show =
    filter.show === "open"
      ? sql`and projects.status not in ('done', 'dropped')`
      : filter.show
        ? sql`and projects.status = ${filter.show}`
        : sql``;
  const rows = await exec.execute<JobRow>(sql`
    select projects.id, projects.title, projects.status, projects.priority,
      projects.target_date::text as "targetDate", projects.done_on::text as "doneOn",
      projects.cost::text, projects.budget::text, c.name as "contactName",
      coalesce((select json_agg(s.name order by s.name) from project_spaces x join spaces s on s.id = x.space_id
        where x.project_id = projects.id and s.deleted_at is null), '[]') as places,
      coalesce((select json_agg(f.name order by f.name) from project_fixtures x join fixtures f on f.id = x.fixture_id
        where x.project_id = projects.id and f.deleted_at is null), '[]') as fixtures,
      i.steps, i."stepsDone", i."nextStep", q.quotes, q."quoteLow", q."quoteHigh",
      (select sum(v)::text from (
        select m.cost as v from materials m where m.project_id = projects.id and m.deleted_at is null
        union all select l.cost from logs l where l.project_id = projects.id and l.deleted_at is null and l.moved_to_job_id is null
      ) costs) as spent,
      coalesce((select json_agg(json_build_object('supplyId', m.supply_id, 'name', m.name, 'quantity', m.quantity::text, 'unit', m.unit) order by m.sort, m.created_at)
        from materials m where m.project_id = projects.id and m.deleted_at is null), '[]') as takes
    from projects
    left join contacts c on c.id = projects.contact_id
    cross join lateral (
      select count(*)::int as steps, (count(*) filter (where pi.done))::int as "stepsDone",
        (array_agg(pi.text order by pi.sort, pi.created_at) filter (where not pi.done))[1] as "nextStep"
      from project_items pi where pi.project_id = projects.id and pi.deleted_at is null) i
    cross join lateral (
      select count(*)::int as quotes, min(qu.amount)::text as "quoteLow", max(qu.amount)::text as "quoteHigh"
      from quotes qu where qu.project_id = projects.id and qu.deleted_at is null and qu.status <> 'declined') q
    where projects.property_id = ${scope.propertyId} and projects.deleted_at is null ${show} and ${aboutSql(filter)}
    order by projects.done_on desc nulls first,
      case projects.priority when 'high' then 0 when 'normal' then 1 else 2 end,
      projects.updated_at desc
    limit ${filter.limit ?? 200} offset ${filter.offset ?? 0}`);
  return [...rows];
}

export type OpenGroup = "In Progress" | "To Do" | "Someday";

/** Which part of Work an open job is under. */
export function openGroup(
  job: Pick<JobRow, "status" | "priority">,
): OpenGroup | null {
  switch (job.status) {
    case "in_progress":
    case "scheduled":
      return "In Progress";
    case "idea":
      return job.priority === "high" ? "To Do" : "Someday";
    case "planning":
    case "quoted":
      return job.priority === "low" ? "Someday" : "To Do";
    case "done":
    case "dropped":
      return null;
    default: {
      const never: never = job.status;
      return never;
    }
  }
}

/** "3 × A19 LED", "12 bags Mulch", or just the part's name. */
export function takesLabel(
  t: { name: string; quantity: string | null; unit: string }[],
): string {
  return t
    .map((m) => {
      if (!m.quantity) return m.name;
      const counted = !m.unit || m.unit.toLowerCase() === "each";
      return counted
        ? Number(m.quantity) === 1
          ? m.name
          : `${formatQty(m.quantity)} × ${m.name}`
        : `${formatQty(m.quantity, m.unit)} ${m.name}`;
    })
    .join(", ");
}

/** What a job's row says beside its title: [left detail, right top, right detail]. */
export function jobSummary(
  job: JobRow,
  /** The page it is on, so a room's history doesn't say the room every time. */
  hide: { place?: string; fixture?: string; contact?: string } = {},
): { detail: string; value: string; note: string } {
  const where = [
    ...job.fixtures.filter((f) => f !== hide.fixture),
    ...job.places.filter((p) => p !== hide.place),
  ].filter((name) => name.toLowerCase() !== job.title.toLowerCase());
  const who =
    job.contactName && job.contactName !== hide.contact ? job.contactName : "";
  if (job.status === "done") {
    // A job that took one thing it is named after doesn't need it said twice.
    const takes = takesLabel(job.takes.slice(0, 2));
    return {
      detail: [
        where.join(", "),
        takes && !job.title.includes(takes) ? takes : "",
        who,
      ]
        .filter(Boolean)
        .join(" · "),
      value: job.cost ? formatMoney(job.cost) : formatDay(job.doneOn),
      note: job.cost ? formatDay(job.doneOn) : "",
    };
  }
  const quoted =
    job.quoteLow && job.quoteHigh && job.quoteLow !== job.quoteHigh
      ? `${formatMoney(job.quoteLow)}–${formatMoney(job.quoteHigh)}`
      : formatMoney(job.quoteLow);
  const value = job.steps
    ? `${job.stepsDone} of ${job.steps}`
    : job.quotes
      ? `${job.quotes} ${job.quotes === 1 ? "quote" : "quotes"}`
      : job.targetDate
        ? `By ${formatDay(job.targetDate)}`
        : "";
  const note = Number(job.spent ?? 0)
    ? `${formatDollars(job.spent)} so far`
    : quoted
      ? quoted
      : job.steps && job.targetDate
        ? `By ${formatDay(job.targetDate)}`
        : "";
  return {
    detail: [
      where.join(", "),
      job.nextStep
        ? `Next: ${job.nextStep}`
        : job.status === "scheduled" || job.status === "dropped"
          ? STATUS_LABEL[job.status]
          : "",
      who,
    ]
      .filter(Boolean)
      .join(" · "),
    value,
    note,
  };
}

/**
 * Add Job in one go: the job, what it took and its first steps, so a bulb is one
 * save and a bigger job starts with more than a name.
 */
export async function addJob(
  exec: Executor,
  scope: PropertyScope,
  actor: ActorContext,
  input: ProjectInput & { takes?: MaterialInput[]; steps?: string[] },
) {
  const { takes = [], steps = [], ...rest } = input;
  return inTransaction(exec, async (tx) => {
    const job = await createProject(tx, scope, actor, rest);
    for (const m of takes)
      await addMaterial(
        tx,
        scope,
        actor,
        { projectId: job.id },
        { ...m, bought: m.bought ?? job.status === "done" },
      );
    for (const text of steps)
      if (text.trim()) await addItem(tx, scope, actor, job.id, { text });
    return job;
  });
}

/**
 * "Done" on an upkeep that is due: a finished round, today, with the usual
 * materials and steps. Anything different about it is an edit away.
 */
export async function doneRound(
  exec: Executor,
  scope: PropertyScope,
  actor: ActorContext,
  seriesId: string,
) {
  return inTransaction(exec, async (tx) => {
    const series = await getSeries(tx, scope, seriesId);
    return createProject(tx, scope, actor, {
      title: await nextTitle(tx, scope, series),
      status: "done",
      seriesId,
    });
  });
}
