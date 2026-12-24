/*
 * Migration 0011 turned log entries that stood alone into done jobs. Nothing the
 * family wrote may be lost: this builds a database as it was before, fills it,
 * migrates, and looks for every entry, amount, lesson, photo and link.
 */

import {
  cpSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { randomUUID } from "node:crypto";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";
import { afterAll, beforeAll, expect, inject, test } from "vitest";

const FOLDER = "lib/db/migrations";
const before = mkdtempSync(join(tmpdir(), "homedocs-migrations-"));
const url = new URL(inject("adminDatabaseUrl"));
const name = `migration_${randomUUID().replaceAll("-", "")}`;
let sql: postgres.Sql;

const id = {
  property: randomUUID(),
  user: randomUUID(),
  place: randomUUID(),
  fixture: randomUUID(),
  part: randomUUID(),
  contact: randomUUID(),
  open: randomUUID(),
  done: randomUUID(),
  doneByAudit: randomUUID(),
  dropped: randomUUID(),
  deletedProject: randomUUID(),
  filter: randomUUID(),
  mulch: randomUUID(),
  deleted: randomUUID(),
  update: randomUUID(),
  doneUpdate: randomUUID(),
  orphan: randomUUID(),
  photo: randomUUID(),
  updatePhoto: randomUUID(),
  link: randomUUID(),
};

beforeAll(async () => {
  cpSync(FOLDER, before, { recursive: true });
  const journalPath = join(before, "meta/_journal.json");
  const journal = JSON.parse(readFileSync(journalPath, "utf8")) as {
    entries: { idx: number }[];
  };
  journal.entries = journal.entries.filter((e) => e.idx <= 10);
  writeFileSync(journalPath, JSON.stringify(journal));

  const admin = postgres(url.toString(), { max: 1 });
  await admin.unsafe(`create database "${name}"`);
  await admin.end();
  url.pathname = `/${name}`;
  sql = postgres(url.toString(), { max: 1, onnotice: () => {} });
  await migrate(drizzle(sql), { migrationsFolder: before });

  const p = id.property;
  await sql`insert into properties (id, name) values (${p}, 'Test house')`;
  await sql`insert into users (id, email, display_name, role) values (${id.user}, 'a@example.test', 'A', 'admin')`;
  await sql`insert into spaces (id, property_id, name) values (${id.place}, ${p}, 'Utility Room')`;
  await sql`insert into fixtures (id, property_id, name, space_id) values (${id.fixture}, ${p}, 'Furnace', ${id.place})`;
  await sql`insert into supplies (id, property_id, category, name) values (${id.part}, ${p}, 'filter', '16x25x1')`;
  await sql`insert into contacts (id, property_id, name) values (${id.contact}, ${p}, 'Alder Heating')`;
  await sql`insert into projects (id, property_id, title, status, deleted_at, updated_at) values
    (${id.open}, ${p}, 'Remodel', 'in_progress', null, '2026-03-01'),
    (${id.done}, ${p}, 'Gutters', 'done', null, '2026-05-09'),
    (${id.doneByAudit}, ${p}, 'Fence', 'done', null, '2026-05-09'),
    (${id.dropped}, ${p}, 'Pool', 'dropped', null, '2026-03-01'),
    (${id.deletedProject}, ${p}, 'Old idea', 'idea', now(), '2026-03-01')`;
  await sql`insert into project_spaces (project_id, space_id) values (${id.open}, ${id.place})`;
  await sql`insert into audit_log (at, source, action, entity_type, entity_id, after, request_id)
    values ('2026-04-02 12:00Z', 'web', 'update', 'project', ${id.doneByAudit}, '{"status":"done"}', ${randomUUID()})`;
  await sql`insert into logs (id, property_id, title, body, happened_on, space_id, fixture_id, supply_id, contact_id,
      quantity, unit, cost, next_time, remind_after, created_by, updated_by) values
    (${id.filter}, ${p}, 'Replaced filter', 'Was very dusty', '2026-02-03', ${id.place}, ${id.fixture}, ${id.part}, ${id.contact},
      1, 'each', 18.50, 'Buy a 6-pack', '2026-05-03', ${id.user}, ${id.user})`;
  await sql`insert into logs (id, property_id, title, happened_on, quantity, unit) values
    (${id.mulch}, ${p}, 'Spring mulch', '2025-04-01', 12, 'bag')`;
  await sql`insert into logs (id, property_id, title, happened_on, deleted_at) values
    (${id.deleted}, ${p}, 'Deleted by mistake', '2026-01-01', now())`;
  await sql`insert into logs (id, property_id, title, happened_on, project_id) values
    (${id.update}, ${p}, 'Cabinets arrived', '2026-03-10', ${id.open}),
    (${id.doneUpdate}, ${p}, 'Cleaned', '2026-05-02', ${id.done}),
    (${id.orphan}, ${p}, 'Measured the porch', '2026-03-11', ${id.deletedProject})`;
  await sql`insert into attachments (id, property_id, sha256, mime, byte_size, log_id) values
    (${id.photo}, ${p}, 'a', 'image/jpeg', 1, ${id.filter}),
    (${id.updatePhoto}, ${p}, 'b', 'image/jpeg', 1, ${id.update})`;
  await sql`insert into external_refs (id, property_id, system, external_id, url, log_id) values
    (${id.link}, ${p}, 'paperless', '7', 'https://paperless.example.test/7', ${id.filter})`;

  await migrate(drizzle(sql), { migrationsFolder: FOLDER });
}, 60_000);

afterAll(async () => {
  await sql?.end();
  rmSync(before, { recursive: true, force: true });
});

async function job(jobId: string) {
  const [row] =
    await sql`select *, done_on::text as day, remind_after::text as reminder
    from projects where id = ${jobId}`;
  return row!;
}

test("an entry that stood alone is a done job with everything it said", async () => {
  expect(await job(id.filter)).toMatchObject({
    title: "Replaced filter",
    status: "done",
    summary: "Was very dusty",
    day: "2026-02-03",
    cost: "18.50",
    next_time: "Buy a 6-pack",
    reminder: "2026-05-03",
    contact_id: id.contact,
    created_by: id.user,
    deleted_at: null,
  });
  expect(
    await sql`select space_id from project_spaces where project_id = ${id.filter}`,
  ).toMatchObject([{ space_id: id.place }]);
  expect(
    await sql`select fixture_id from project_fixtures where project_id = ${id.filter}`,
  ).toMatchObject([{ fixture_id: id.fixture }]);
  expect(
    await sql`select name, supply_id, quantity, unit, bought from materials where project_id = ${id.filter}`,
  ).toMatchObject([
    {
      name: "16x25x1",
      supply_id: id.part,
      quantity: "1.00",
      unit: "each",
      bought: true,
    },
  ]);
});

test("an amount with no part keeps its amount", async () => {
  expect(
    await sql`select name, quantity, unit from materials where project_id = ${id.mulch}`,
  ).toMatchObject([{ name: "Spring mulch", quantity: "12.00", unit: "bag" }]);
});

test("photos and links follow the entry; an update's stay on the update", async () => {
  const photos = await sql`select id, project_id, log_id from attachments`;
  expect(photos).toHaveLength(2);
  expect(photos).toContainEqual({
    id: id.photo,
    project_id: id.filter,
    log_id: null,
  });
  expect(photos).toContainEqual({
    id: id.updatePhoto,
    project_id: null,
    log_id: id.update,
  });
  expect(
    await sql`select project_id from external_refs where id = ${id.link}`,
  ).toMatchObject([{ project_id: id.filter }]);
});

test("every entry is still there: a job of its own, or on its job", async () => {
  const [counts] = await sql`select
    (select count(*)::int from logs) as entries,
    (select count(*)::int from logs where moved_to_job_id = id) as moved,
    (select count(*)::int from logs where moved_to_job_id is null and project_id is not null) as updates,
    (select count(*)::int from projects) as jobs`;
  expect(counts).toEqual({ entries: 6, moved: 4, updates: 2, jobs: 5 + 4 });
  // A deleted one is still deleted, and can still be restored.
  expect((await job(id.deleted)).deleted_at).not.toBeNull();
  // One on a deleted project was still on the log, so it doesn't go with the project.
  expect((await job(id.orphan)).deleted_at).toBeNull();
});

test("projects keep their status, and done ones get the day they were done", async () => {
  expect(await job(id.open)).toMatchObject({
    status: "in_progress",
    day: null,
  });
  expect(await job(id.dropped)).toMatchObject({ status: "dropped", day: null });
  expect(await job(id.done)).toMatchObject({ day: "2026-05-02" });
  expect(await job(id.doneByAudit)).toMatchObject({ day: "2026-04-02" });
});

test("moved jobs and older projects are found by where they were", async () => {
  const found = await sql`select id from projects
    where search_doc @@ to_tsquery('english', 'utility:*') order by title`;
  expect(found.map((r) => r.id)).toContain(id.open);
});
