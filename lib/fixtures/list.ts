/*
 * Fixtures as a list: each with where it is, what it takes and when it was last
 * worked on, in one query. A room's page, the Fixtures table and Home's counts
 * all read it, so a row says the same thing wherever it is.
 */

import { sql } from "drizzle-orm";
import type { Executor, PropertyScope } from "../core/types";
import { isCategory, TEMPLATES } from "../parts/templates";
import { formatQty, plural } from "../web/format";

export type FixtureRow = {
  id: string;
  name: string;
  category: string;
  spaceId: string | null;
  spaceName: string | null;
  systemId: string | null;
  systemName: string | null;
  inGuide: boolean;
  lastDone: string | null;
  takes: {
    name: string;
    category: string;
    quantity: string | null;
    unit: string;
  }[];
};

export async function listFixtureRows(
  exec: Executor,
  scope: PropertyScope,
  filter: { spaceId?: string } = {},
): Promise<FixtureRow[]> {
  const rows = await exec.execute<FixtureRow>(sql`
    select f.id, f.name, f.category, f.space_id as "spaceId", s.name as "spaceName",
      y.id as "systemId", y.name as "systemName", f.in_guide as "inGuide",
      (select max(j.done_on)::text from projects j join project_fixtures x on x.project_id = j.id
        where x.fixture_id = f.id and j.deleted_at is null) as "lastDone",
      coalesce((select json_agg(json_build_object('name', p.name, 'category', p.category,
          'quantity', u.quantity::text, 'unit', u.unit) order by p.name)
        from supply_uses u join supplies p on p.id = u.supply_id
        where u.fixture_id = f.id and u.deleted_at is null and p.deleted_at is null), '[]') as takes
    from fixtures f
    left join spaces s on s.id = f.space_id and s.deleted_at is null
    left join systems y on y.id = f.system_id and y.deleted_at is null
    where f.property_id = ${scope.propertyId} and f.deleted_at is null
      ${filter.spaceId ? sql`and f.space_id = ${filter.spaceId}` : sql``}
    order by lower(f.name)`);
  return [...rows];
}

/** What a kind of part is called beside a count: "3 bulbs", "Filter". */
function kindWord(category: string, quantity: string | null): string {
  const one = category === "bulb" ? "bulb" : category;
  if (!quantity || Number(quantity) === 1)
    return isCategory(category) ? TEMPLATES[category].label : "";
  return `${formatQty(quantity)} ${plural(one)}`;
}

/** The right side of a fixture's row: what it takes, and how many. */
export function takesOf(row: Pick<FixtureRow, "takes">): {
  value: string;
  note: string;
} {
  const [first, ...rest] = row.takes;
  if (!first) return { value: "", note: "" };
  if (rest.length)
    return {
      value: row.takes
        .slice(0, 2)
        .map((t) => t.name)
        .join(", "),
      note: rest.length > 1 ? `and ${rest.length - 1} more` : "",
    };
  const other = first.category === "other" || first.category === "landscaping";
  return {
    value: first.name,
    note: other
      ? formatQty(first.quantity, first.unit)
      : kindWord(first.category, first.quantity),
  };
}

export type LookUpCounts = {
  bulbs: number;
  filters: number;
  paint: number;
  shutoffs: number;
  appliances: number;
  contacts: number;
};

/** The number on each of Home's Look Up tiles. */
export async function lookUpCounts(
  exec: Executor,
  scope: PropertyScope,
): Promise<LookUpCounts> {
  const [row] = await exec.execute<LookUpCounts>(sql`
    select
      (count(*) filter (where k = 'bulb'))::int as bulbs,
      (count(*) filter (where k = 'filter'))::int as filters,
      (count(*) filter (where k = 'paint'))::int as paint,
      (count(*) filter (where k = 'shutoff'))::int as shutoffs,
      (count(*) filter (where k = 'appliance'))::int as appliances,
      (count(*) filter (where k = 'contact'))::int as contacts
    from (
      select category::text as k from supplies where property_id = ${scope.propertyId} and deleted_at is null
      union all
      select ${kindSql} from fixtures where property_id = ${scope.propertyId} and deleted_at is null
      union all
      select 'contact' from contacts where property_id = ${scope.propertyId} and deleted_at is null
    ) x`);
  return row!;
}

/* By words, like the icons: the family can rename a kind, and some fixtures have none. */
const kindSql = sql`case
  when fixtures.category ~* 'shut-?off|valve' or (fixtures.category = '' and fixtures.name ~* 'shut-?off') then 'shutoff'
  when fixtures.category ~* 'appliance' then 'appliance' else '' end`;

export type FixtureLook = "shutoffs" | "appliances";

export function isLook(
  look: FixtureLook,
  row: { category: string; name: string },
): boolean {
  switch (look) {
    case "shutoffs":
      return (
        /shut-?off|valve/i.test(row.category) ||
        (row.category === "" && /shut-?off/i.test(row.name))
      );
    case "appliances":
      return /appliance/i.test(row.category);
    default: {
      const never: never = look;
      return never;
    }
  }
}
