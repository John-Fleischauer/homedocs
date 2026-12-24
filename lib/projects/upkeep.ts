/*
 * When an upkeep comes round, and whether it says anything.
 *
 * It says nothing unless someone asked it to, and never before the day they
 * chose: a prompt that shows up too early teaches people to ignore prompts.
 * "Later" quiets it for a week. While a round is open there is no prompt either;
 * the job is on Work already.
 */

import { sql } from "drizzle-orm";
import {
  ValidationError,
  type Executor,
  type PropertyScope,
} from "../core/types";
import type { projectSeries } from "../db/schema";
import { formatDay, localDay, plural } from "../web/format";
import {
  REMINDS,
  REPEAT_UNITS,
  SEASONS,
  type Remind,
  type RepeatUnit,
  type Rhythm,
  type Season,
} from "./rhythm";

type Row = typeof projectSeries.$inferSelect;
export * from "./rhythm";

export type RhythmInput = {
  /** A season, or "every" (with everyCount and everyUnit), or "" for no set time. */
  usually?: string;
  everyCount?: string;
  everyUnit?: string;
  remind?: string;
  remindDays?: string;
};

function wholeNumber(raw: string | undefined, max: number, message: string) {
  const text = (raw ?? "").trim();
  const n = Number(text);
  if (!/^\d+$/.test(text) || n < 1 || n > max)
    throw new ValidationError(message);
  return n;
}

/** The columns a form's answers mean. Only what was given; the two halves are independent. */
export function parseRhythm(input: RhythmInput): Partial<Row> {
  const out: Partial<Row> = {};
  if (input.usually !== undefined) {
    out.season = null;
    out.everyCount = null;
    out.everyUnit = null;
    if (input.usually === "every") {
      out.everyCount = wholeNumber(
        input.everyCount,
        120,
        "Say how often, like every 3 months.",
      );
      const unit = REPEAT_UNITS.find((u) => u.value === input.everyUnit);
      if (!unit) throw new ValidationError("Pick weeks, months or years.");
      out.everyUnit = unit.value;
    } else if (input.usually) {
      const season = SEASONS.find((s) => s.value === input.usually);
      if (!season) throw new ValidationError("Pick a season.");
      out.season = season.value;
    }
  }
  if (input.remind !== undefined) {
    const remind = REMINDS.find((r) => r.value === input.remind);
    if (!remind) throw new ValidationError("Pick when to be reminded.");
    out.remind = remind.value;
    if (remind.value !== "never" && input.usually === "")
      throw new ValidationError(
        "Say when it usually happens, so there’s a date to remind you of.",
      );
    if (remind.value === "ahead")
      out.remindDays = wholeNumber(
        input.remindDays || "14",
        180,
        "Say how many days ahead.",
      );
  }
  return out;
}

function addTo(day: string, count: number, unit: RepeatUnit | "day"): string {
  const [y, m, d] = day.split("-").map(Number) as [number, number, number];
  const date = new Date(Date.UTC(y, m - 1, d));
  if (unit === "day" || unit === "week")
    date.setUTCDate(d + count * (unit === "week" ? 7 : 1));
  else {
    // Jan 31 plus a month is the end of February, not early March.
    const months = m - 1 + count * (unit === "year" ? 12 : 1);
    const last = new Date(Date.UTC(y, months + 1, 0)).getUTCDate();
    date.setUTCFullYear(y, months, Math.min(d, last));
  }
  return date.toISOString().slice(0, 10);
}

/**
 * The day it is next due, or null with no set time. `since` stands in for "last
 * done" when it never has been: the day it was written down.
 */
export function nextDue(
  rhythm: Rhythm & Partial<Pick<Row, "remind" | "remindDays">>,
  lastDone: string | null,
  since: string,
): string | null {
  if (rhythm.everyCount && rhythm.everyUnit)
    return addTo(lastDone ?? since, rhythm.everyCount, rhythm.everyUnit);
  const season = SEASONS.find((s) => s.value === rhythm.season);
  if (!season) return null;
  const start = (year: number) =>
    `${year}-${String(season.month).padStart(2, "0")}-01`;
  /* Done up to six weeks early still counts as this season's, and so does
     anything done once its reminder had come. */
  const early = Math.max(
    45,
    rhythm.remind === "ahead" ? (rhythm.remindDays ?? 0) : 0,
  );
  const year = Number((lastDone ?? since).slice(0, 4));
  for (let y = year - 1; ; y++) {
    const from = start(y);
    const end = addTo(from, 3, "month");
    if (lastDone) {
      if (addTo(from, -early, "day") > lastDone) return from;
    } else if (end > since) return from;
  }
}

/**
 * "Due", "Spring 2027", or the day. A season that went by without it says the
 * next one, unless there's a reminder on it: then it is still due.
 */
export function dueLabel(
  row: Rhythm & Pick<Row, "remind">,
  due: string | null,
  today: string,
): string {
  if (!due) return "";
  const season = SEASONS.find((s) => s.value === row.season);
  if (!season) return due <= today ? "Due" : formatDay(due);
  let from = due;
  while (row.remind === "never" && addTo(from, 3, "month") <= today)
    from = addTo(from, 1, "year");
  return from <= today ? "Due" : `${season.label} ${from.slice(0, 4)}`;
}

/** The first day Home may mention it, or null for never. */
export function remindFrom(
  row: Pick<Row, "remind" | "remindDays" | "snoozedUntil">,
  due: string | null,
): string | null {
  if (row.remind === "never" || !due) return null;
  const from =
    row.remind === "ahead" ? addTo(due, -row.remindDays, "day") : due;
  return row.snoozedUntil && row.snoozedUntil > from ? row.snoozedUntil : from;
}

/** "Every spring", "Every 3 months". */
export function rhythmLabel(r: Rhythm): string {
  if (r.season) return `Every ${r.season}`;
  if (!r.everyCount || !r.everyUnit) return "";
  return r.everyCount === 1
    ? `Every ${r.everyUnit}`
    : `Every ${r.everyCount} ${plural(r.everyUnit)}`;
}

export function remindLabel(r: Pick<Row, "remind" | "remindDays">): string {
  switch (r.remind) {
    case "never":
      return "Never";
    case "due":
      return "When Due";
    case "ahead":
      return `${r.remindDays} ${r.remindDays === 1 ? "Day" : "Days"} Ahead`;
    default: {
      const never: never = r.remind;
      return never;
    }
  }
}

export type UpkeepRow = {
  id: string;
  title: string;
  season: Season | null;
  everyCount: number | null;
  everyUnit: RepeatUnit | null;
  remind: Remind;
  remindDays: number;
  snoozedUntil: string | null;
  fixtureId: string | null;
  fixtureName: string | null;
  spaceName: string | null;
  places: string[];
  lastDone: string | null;
  rounds: number;
  /** A round being worked on now. */
  openRoundId: string | null;
  takes: {
    supplyId: string | null;
    name: string;
    quantity: string | null;
    unit: string;
  }[];
  since: string;
  due: string | null;
  /** Home should say so today. */
  dueNow: boolean;
};

/** Everything that needs doing again, soonest due first; the ones with no date last. */
export async function listUpkeep(
  exec: Executor,
  scope: PropertyScope,
  filter: { spaceId?: string; fixtureId?: string } = {},
  now = new Date(),
): Promise<UpkeepRow[]> {
  const today = localDay(now);
  const rows = await exec.execute<Omit<UpkeepRow, "due" | "dueNow">>(sql`
    select s.id, s.title, s.season, s.every_count as "everyCount", s.every_unit as "everyUnit",
      s.remind, s.remind_days as "remindDays", s.snoozed_until::text as "snoozedUntil",
      f.id as "fixtureId", f.name as "fixtureName", fs.name as "spaceName",
      s.created_at::date::text as since,
      coalesce((select json_agg(p.name order by p.name) from project_series_spaces x
        join spaces p on p.id = x.space_id where x.series_id = s.id and p.deleted_at is null), '[]') as places,
      (select max(j.done_on)::text from projects j where j.series_id = s.id and j.deleted_at is null) as "lastDone",
      (select count(*)::int from projects j where j.series_id = s.id and j.deleted_at is null) as rounds,
      (select j.id from projects j where j.series_id = s.id and j.deleted_at is null
        and j.status not in ('done', 'dropped') order by j.created_at desc limit 1) as "openRoundId",
      coalesce((select json_agg(json_build_object('supplyId', m.supply_id, 'name', m.name, 'quantity', m.quantity::text, 'unit', m.unit) order by m.sort, m.created_at)
        from materials m where m.series_id = s.id and m.deleted_at is null), '[]') as takes
    from project_series s
    left join fixtures f on f.id = s.fixture_id and f.deleted_at is null
    left join spaces fs on fs.id = f.space_id
    where s.property_id = ${scope.propertyId} and s.deleted_at is null
      ${filter.fixtureId ? sql`and s.fixture_id = ${filter.fixtureId}` : sql``}
      ${
        filter.spaceId
          ? sql`and (f.space_id = ${filter.spaceId} or exists (select 1 from project_series_spaces x
              where x.series_id = s.id and x.space_id = ${filter.spaceId}))`
          : sql``
      }
    order by s.title`);
  return [...rows]
    .map((r) => {
      const due = nextDue(r, r.lastDone, r.since);
      const from = remindFrom(r, due);
      return {
        ...r,
        due,
        dueNow: !r.openRoundId && from !== null && from <= today,
      };
    })
    .sort(
      (a, b) =>
        Number(b.dueNow) - Number(a.dueNow) ||
        (a.due ?? "9999").localeCompare(b.due ?? "9999") ||
        a.title.localeCompare(b.title),
    );
}

/** Upkeep whose reminder has come: what Home shows under Due Now. */
export async function upkeepDue(
  exec: Executor,
  scope: PropertyScope,
  now = new Date(),
) {
  return (await listUpkeep(exec, scope, {}, now)).filter((u) => u.dueNow);
}
