/*
 * "Which jobs are about this?", in one place. A job is about a place when it
 * names it, or names a fixture that is in it; and one update on a job is enough
 * ("moved the outlet behind the range" belongs in the range's history).
 */

import { sql, type SQL } from "drizzle-orm";

export type About = {
  spaceId?: string;
  fixtureId?: string;
  /** Any fixture in this system. */
  systemId?: string;
  supplyId?: string;
  contactId?: string;
  seriesId?: string;
};

/* The outer row is always the table `projects`, its name written by hand (see
   the correlated-subquery rule in CLAUDE.md). */
export function aboutSql(about: About): SQL {
  const all: SQL[] = [];
  const update = (match: SQL) =>
    sql`exists (select 1 from logs l left join fixtures lf on lf.id = l.fixture_id
      where l.project_id = projects.id and l.deleted_at is null and l.moved_to_job_id is null and ${match})`;
  const fixture = (match: SQL) =>
    sql`exists (select 1 from project_fixtures pf join fixtures f on f.id = pf.fixture_id
      where pf.project_id = projects.id and ${match})`;
  if (about.spaceId)
    all.push(
      sql`(exists (select 1 from project_spaces ps where ps.project_id = projects.id and ps.space_id = ${about.spaceId})
        or ${fixture(sql`f.space_id = ${about.spaceId}`)}
        or ${update(sql`(l.space_id = ${about.spaceId} or lf.space_id = ${about.spaceId})`)})`,
    );
  if (about.fixtureId)
    all.push(
      sql`(${fixture(sql`f.id = ${about.fixtureId}`)} or ${update(sql`l.fixture_id = ${about.fixtureId}`)})`,
    );
  if (about.systemId)
    all.push(
      sql`(${fixture(sql`f.system_id = ${about.systemId}`)} or ${update(sql`lf.system_id = ${about.systemId}`)})`,
    );
  if (about.supplyId)
    all.push(
      sql`(exists (select 1 from materials m where m.project_id = projects.id and m.deleted_at is null and m.supply_id = ${about.supplyId})
        or ${update(sql`l.supply_id = ${about.supplyId}`)})`,
    );
  if (about.contactId)
    all.push(
      sql`(projects.contact_id = ${about.contactId}
        or exists (select 1 from quotes q where q.project_id = projects.id and q.deleted_at is null and q.status = 'accepted' and q.contact_id = ${about.contactId})
        or ${update(sql`l.contact_id = ${about.contactId}`)})`,
    );
  if (about.seriesId) all.push(sql`projects.series_id = ${about.seriesId}`);
  return all.length ? sql`(${sql.join(all, sql` and `)})` : sql`true`;
}
