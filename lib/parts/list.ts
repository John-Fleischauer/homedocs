import { sql } from "drizzle-orm";
import type { Executor, PropertyScope } from "../core/types";

export type PartRow = {
  id: string;
  name: string;
  category: string;
  fields: Record<string, string>;
  /** What it is for: the fixtures and places that take it. */
  usedIn: string[];
};

/** Parts with where each is used, for the list: "Range Hood" answers more than "Used in 1 place". */
export async function listPartRows(
  exec: Executor,
  scope: PropertyScope,
): Promise<PartRow[]> {
  const rows = await exec.execute<PartRow>(sql`
    select p.id, p.name, p.category::text, p.fields,
      coalesce((select json_agg(distinct coalesce(f.name, s.name))
        from supply_uses u
        left join fixtures f on f.id = u.fixture_id and f.deleted_at is null
        left join spaces s on s.id = u.space_id and s.deleted_at is null
        where u.supply_id = p.id and u.deleted_at is null and coalesce(f.name, s.name) is not null), '[]') as "usedIn"
    from supplies p
    where p.property_id = ${scope.propertyId} and p.deleted_at is null
    order by lower(p.name)`);
  return [...rows];
}
