/*
 * Upkeep: a job done again and again — pine straw in the back yard every
 * spring, the furnace filter every three months. It belongs to the house, with
 * the fixture or places it looks after. (Tables, this module and the MCP tools
 * keep the older name, series.) When it is due, and whether it says so, is
 * lib/projects/upkeep.ts.
 *
 * It holds what each new round starts from: the places, the checklist,
 * the materials, and who usually does it. Starting a project from it copies
 * those (see `startFromSeries`), each copy linked back to its source so the
 * project can show what it changed (lib/projects/materials.ts). The "how we do
 * it" text is never copied: every project in the series shows the series' one
 * copy, so it cannot drift.
 */

import { and, asc, desc, eq, inArray, isNull, lt, ne, sql } from "drizzle-orm";
import { diff, recordAudit } from "../core/audit";
import { assertFresh, inTransaction, liveIn } from "../core/internal";
import { cleanText, requireText, softDelete } from "../core/records";
import {
  assertCanEdit,
  NotFoundError,
  ValidationError,
  type ActorContext,
  type Executor,
  type PropertyScope,
} from "../core/types";
import {
  contacts,
  fixtures,
  logs,
  materials,
  projectFixtures,
  projectItems,
  projects,
  projectSeries,
  projectSeriesItems,
  projectSeriesSpaces,
  projectSpaces,
  spaces,
} from "../db/schema";
import { rebuildSeries } from "../search/rebuild";
import { localDay } from "../web/format";
import {
  copyItems,
  copyMaterials,
  listMaterials,
  quantitiesByLine,
  seriesLines,
  touchOwner,
} from "./materials";

import { lessonsAbout, lessonsFrom, type Lesson } from "./lessons";
import { parseRhythm, type RhythmInput } from "./upkeep";

export type Series = typeof projectSeries.$inferSelect;

export type SeriesInput = {
  title: string;
  howTo?: string;
  contactId?: string | null;
  spaceIds?: string[];
  fixtureId?: string | null;
} & RhythmInput;

async function assertContact(
  exec: Executor,
  scope: PropertyScope,
  contactId: string | null | undefined,
) {
  if (!contactId) return;
  const found = await exec
    .select({ id: contacts.id })
    .from(contacts)
    .where(liveIn(contacts, scope.propertyId, contactId));
  if (found.length === 0)
    throw new ValidationError("That contact no longer exists.");
}

async function assertFixture(
  exec: Executor,
  scope: PropertyScope,
  fixtureId: string | null | undefined,
) {
  if (!fixtureId) return;
  const found = await exec
    .select({ id: fixtures.id })
    .from(fixtures)
    .where(liveIn(fixtures, scope.propertyId, fixtureId));
  if (found.length === 0)
    throw new ValidationError("That fixture no longer exists.");
}

async function setSpaces(
  tx: Executor,
  scope: PropertyScope,
  seriesId: string,
  spaceIds: string[],
) {
  const ids = [...new Set(spaceIds.filter(Boolean))];
  if (ids.length) {
    const found = await tx
      .select({ id: spaces.id })
      .from(spaces)
      .where(
        and(
          inArray(spaces.id, ids),
          eq(spaces.propertyId, scope.propertyId),
          isNull(spaces.deletedAt),
        ),
      );
    if (found.length !== ids.length)
      throw new ValidationError("One of those places no longer exists.");
  }
  await tx
    .delete(projectSeriesSpaces)
    .where(eq(projectSeriesSpaces.seriesId, seriesId));
  if (ids.length)
    await tx
      .insert(projectSeriesSpaces)
      .values(ids.map((spaceId) => ({ seriesId, spaceId })));
}

export async function listSeries(exec: Executor, scope: PropertyScope) {
  return exec
    .select({
      id: projectSeries.id,
      title: projectSeries.title,
      projectCount: sql<number>`(select count(*)::int from ${projects} p where p.series_id = project_series.id and p.deleted_at is null)`,
      lastStarted: sql<
        string | null
      >`(select max(p.created_at)::text from ${projects} p where p.series_id = project_series.id and p.deleted_at is null)`,
    })
    .from(projectSeries)
    .where(
      and(
        eq(projectSeries.propertyId, scope.propertyId),
        isNull(projectSeries.deletedAt),
      ),
    )
    .orderBy(asc(projectSeries.title));
}

export async function getSeries(
  exec: Executor,
  scope: PropertyScope,
  id: string,
) {
  const [row] = await exec
    .select()
    .from(projectSeries)
    .where(liveIn(projectSeries, scope.propertyId, id));
  if (!row) throw new NotFoundError("upkeep");
  const [places, items, lines, contact, rounds, fixture] = await Promise.all([
    exec
      .select({ id: spaces.id, name: spaces.name })
      .from(projectSeriesSpaces)
      .innerJoin(spaces, eq(spaces.id, projectSeriesSpaces.spaceId))
      .where(
        and(eq(projectSeriesSpaces.seriesId, id), isNull(spaces.deletedAt)),
      )
      .orderBy(asc(spaces.name)),
    exec
      .select({ item: projectSeriesItems, spaceName: spaces.name })
      .from(projectSeriesItems)
      .leftJoin(spaces, eq(spaces.id, projectSeriesItems.spaceId))
      .where(
        and(
          eq(projectSeriesItems.seriesId, id),
          isNull(projectSeriesItems.deletedAt),
        ),
      )
      .orderBy(asc(projectSeriesItems.sort), asc(projectSeriesItems.createdAt)),
    listMaterials(exec, { seriesId: id }),
    row.contactId
      ? exec
          .select({
            id: contacts.id,
            name: contacts.name,
            company: contacts.company,
          })
          .from(contacts)
          .where(liveIn(contacts, scope.propertyId, row.contactId))
      : Promise.resolve([]),
    exec
      .select({
        id: projects.id,
        title: projects.title,
        status: projects.status,
        targetDate: projects.targetDate,
        doneOn: projects.doneOn,
        cost: projects.cost,
        createdAt: projects.createdAt,
      })
      .from(projects)
      .where(
        and(
          eq(projects.seriesId, id),
          eq(projects.propertyId, scope.propertyId),
          isNull(projects.deletedAt),
        ),
      )
      .orderBy(
        // The open round first, then the newest: a round added late still sits at its own date.
        sql`${projects.doneOn} desc nulls first`,
        desc(projects.createdAt),
      ),
    row.fixtureId
      ? exec
          .select({
            id: fixtures.id,
            name: fixtures.name,
            spaceName: spaces.name,
          })
          .from(fixtures)
          .leftJoin(spaces, eq(spaces.id, fixtures.spaceId))
          .where(liveIn(fixtures, scope.propertyId, row.fixtureId))
      : Promise.resolve([]),
  ]);
  const used = await quantitiesByLine(
    exec,
    rounds.map((p) => p.id),
  );
  return {
    ...row,
    places,
    items,
    materials: lines,
    contact: contact[0] ?? null,
    fixture: fixture[0] ?? null,
    projects: rounds.map((p) => ({
      ...p,
      materials: used.filter((u) => u.projectId === p.id),
    })),
  };
}

/** What past rounds taught, newest first. */
export async function seriesLessons(
  exec: Executor,
  scope: PropertyScope,
  seriesId: string,
) {
  return lessonsAbout(exec, scope, { seriesId }, 50);
}

export async function createSeries(
  exec: Executor,
  scope: PropertyScope,
  actor: ActorContext,
  input: SeriesInput,
) {
  assertCanEdit(actor);
  return inTransaction(exec, async (tx) => {
    await assertContact(tx, scope, input.contactId);
    await assertFixture(tx, scope, input.fixtureId);
    const [row] = await tx
      .insert(projectSeries)
      .values({
        propertyId: scope.propertyId,
        title: requireText(input.title, "Give it a name."),
        howTo: cleanText(input.howTo),
        contactId: input.contactId || null,
        fixtureId: input.fixtureId || null,
        ...parseRhythm(input),
        createdBy: actor.userId,
        updatedBy: actor.userId,
      })
      .returning();
    await setSpaces(tx, scope, row!.id, input.spaceIds ?? []);
    await rebuildSeries(tx, row!.id);
    await recordAudit(tx, actor, {
      action: "create",
      entityType: "project_series",
      entityId: row!.id,
      after: { title: row!.title },
    });
    return row!;
  });
}

export async function updateSeries(
  exec: Executor,
  scope: PropertyScope,
  actor: ActorContext,
  id: string,
  input: Partial<SeriesInput>,
  expectedUpdatedAt?: Date,
) {
  assertCanEdit(actor);
  return inTransaction(exec, async (tx) => {
    const [current] = await tx
      .select()
      .from(projectSeries)
      .where(liveIn(projectSeries, scope.propertyId, id))
      .for("update");
    assertFresh("upkeep", current, expectedUpdatedAt);
    await assertContact(tx, scope, input.contactId);
    await assertFixture(tx, scope, input.fixtureId);
    const patch: Partial<Series> = parseRhythm(input);
    // A new rhythm starts clean: "later" was about the old one. The edit form
    // always sends the rhythm, so only a changed one counts.
    if (Object.keys(diff(current!, patch).after).length)
      patch.snoozedUntil = null;
    if (input.fixtureId !== undefined)
      patch.fixtureId = input.fixtureId || null;
    if (input.title !== undefined)
      patch.title = requireText(input.title, "Give it a name.");
    if (input.howTo !== undefined) patch.howTo = cleanText(input.howTo);
    if (input.contactId !== undefined)
      patch.contactId = input.contactId || null;
    const changes = diff(current!, patch);
    if (input.spaceIds !== undefined) {
      await setSpaces(tx, scope, id, input.spaceIds);
      changes.after.spaceIds = input.spaceIds;
    }
    if (Object.keys(changes.after).length === 0) return current!;
    const [row] = await tx
      .update(projectSeries)
      .set({ ...patch, updatedAt: new Date(), updatedBy: actor.userId })
      .where(eq(projectSeries.id, id))
      .returning();
    await rebuildSeries(tx, id);
    await recordAudit(tx, actor, {
      action: "update",
      entityType: "project_series",
      entityId: id,
      ...changes,
    });
    return row!;
  });
}

/** Its projects keep their materials and checklists; they just stop being compared with anything. */
export async function deleteSeries(
  exec: Executor,
  scope: PropertyScope,
  actor: ActorContext,
  id: string,
) {
  return inTransaction(exec, (tx) =>
    softDelete(tx, projectSeries, "project_series", scope, id, actor),
  );
}

// ─── the default checklist ───────────────────────────────────────────────────

export async function addSeriesItem(
  exec: Executor,
  scope: PropertyScope,
  actor: ActorContext,
  seriesId: string,
  input: { text: string; spaceId?: string | null },
) {
  assertCanEdit(actor);
  return inTransaction(exec, async (tx) => {
    const [series] = await tx
      .select({ id: projectSeries.id })
      .from(projectSeries)
      .where(liveIn(projectSeries, scope.propertyId, seriesId));
    if (!series) throw new NotFoundError("upkeep");
    if (input.spaceId) {
      const [s] = await tx
        .select({ id: spaces.id })
        .from(spaces)
        .where(liveIn(spaces, scope.propertyId, input.spaceId));
      if (!s) throw new ValidationError("That place no longer exists.");
    }
    const [row] = await tx
      .insert(projectSeriesItems)
      .values({
        propertyId: scope.propertyId,
        seriesId,
        text: requireText(input.text, "Say what needs doing.", 500),
        spaceId: input.spaceId || null,
        sort: Date.now() % 2_000_000_000,
        createdBy: actor.userId,
        updatedBy: actor.userId,
      })
      .returning();
    await touchOwner(tx, { seriesId }, actor);
    await recordAudit(tx, actor, {
      action: "create",
      entityType: "series_item",
      entityId: row!.id,
      after: { text: row!.text },
    });
    return row!;
  });
}

export async function updateSeriesItem(
  exec: Executor,
  scope: PropertyScope,
  actor: ActorContext,
  id: string,
  input: { text?: string; spaceId?: string | null },
) {
  assertCanEdit(actor);
  return inTransaction(exec, async (tx) => {
    const [current] = await tx
      .select()
      .from(projectSeriesItems)
      .where(liveIn(projectSeriesItems, scope.propertyId, id));
    if (!current) throw new NotFoundError("step");
    const patch: Partial<typeof projectSeriesItems.$inferSelect> = {};
    if (input.text !== undefined)
      patch.text = requireText(input.text, "Say what needs doing.", 500);
    if (input.spaceId !== undefined) patch.spaceId = input.spaceId || null;
    const changes = diff(current, patch);
    if (Object.keys(changes.after).length === 0) return current;
    const [row] = await tx
      .update(projectSeriesItems)
      .set({ ...patch, updatedAt: new Date(), updatedBy: actor.userId })
      .where(eq(projectSeriesItems.id, id))
      .returning();
    await touchOwner(tx, { seriesId: current.seriesId }, actor);
    await recordAudit(tx, actor, {
      action: "update",
      entityType: "series_item",
      entityId: id,
      ...changes,
    });
    return row!;
  });
}

export async function removeSeriesItem(
  exec: Executor,
  scope: PropertyScope,
  actor: ActorContext,
  id: string,
) {
  return inTransaction(exec, async (tx) => {
    const [current] = await tx
      .select()
      .from(projectSeriesItems)
      .where(liveIn(projectSeriesItems, scope.propertyId, id));
    if (!current) throw new NotFoundError("step");
    await softDelete(tx, projectSeriesItems, "series_item", scope, id, actor);
    await touchOwner(tx, { seriesId: current.seriesId }, actor);
  });
}

// ─── rounds ──────────────────────────────────────────────────────────────────

/**
 * What a new round is called. One a year says which ("Pine straw 2027", or the
 * next year if that round exists); one every few weeks is told apart by its date.
 */
export async function nextTitle(
  exec: Executor,
  scope: PropertyScope,
  series: Pick<Series, "id" | "title" | "everyUnit">,
) {
  if (series.everyUnit && series.everyUnit !== "year") return series.title;
  let year = Number(localDay().slice(0, 4));
  const taken = await exec
    .select({ title: projects.title })
    .from(projects)
    .where(
      and(
        eq(projects.seriesId, series.id),
        eq(projects.propertyId, scope.propertyId),
        isNull(projects.deletedAt),
      ),
    );
  const titles = new Set(taken.map((t) => t.title.toLowerCase()));
  while (titles.has(`${series.title} ${year}`.toLowerCase())) year++;
  return `${series.title} ${year}`;
}

/**
 * Inside createProject's transaction: copy the series' checklist and materials
 * into the new project, and its places and contact when the caller gave none.
 */
export async function startFromSeries(
  tx: Executor,
  scope: PropertyScope,
  actor: ActorContext,
  seriesId: string,
  projectId: string,
  given: {
    spaceIds?: string[];
    fixtureIds?: string[];
    contactId?: string | null;
    /** A round written down after it was done: its steps and materials are too. */
    done?: boolean;
  },
) {
  const [series] = await tx
    .select()
    .from(projectSeries)
    .where(liveIn(projectSeries, scope.propertyId, seriesId));
  if (!series) throw new ValidationError("That upkeep no longer exists.");
  const lines = await seriesLines(tx, seriesId);
  await copyItems(tx, scope, actor, lines.items, projectId, given.done);
  await copyMaterials(tx, scope, actor, lines.materials, projectId, given.done);
  // Starting one is the answer to "Later".
  if (series.snoozedUntil)
    await tx
      .update(projectSeries)
      .set({ snoozedUntil: null })
      .where(eq(projectSeries.id, seriesId));
  if (given.fixtureIds === undefined && series.fixtureId)
    await tx
      .insert(projectFixtures)
      .values({ projectId, fixtureId: series.fixtureId });
  const patch: Partial<typeof projects.$inferSelect> = { seriesId };
  if (given.contactId === undefined && series.contactId)
    patch.contactId = series.contactId;
  await tx.update(projects).set(patch).where(eq(projects.id, projectId));
  if (given.spaceIds === undefined) {
    const places = await tx
      .select({ spaceId: projectSeriesSpaces.spaceId })
      .from(projectSeriesSpaces)
      .where(eq(projectSeriesSpaces.seriesId, seriesId));
    if (places.length)
      await tx
        .insert(projectSpaces)
        .values(places.map((p) => ({ projectId, spaceId: p.spaceId })));
  }
}

/**
 * "Make this a series": a series from an existing project, which becomes its
 * first round. Its details become the how-to; "only this project" lines stay
 * behind.
 */
export async function createSeriesFromProject(
  exec: Executor,
  scope: PropertyScope,
  actor: ActorContext,
  projectId: string,
) {
  assertCanEdit(actor);
  return inTransaction(exec, async (tx) => {
    const [project] = await tx
      .select()
      .from(projects)
      .where(liveIn(projects, scope.propertyId, projectId))
      .for("update");
    if (!project) throw new NotFoundError("job");
    if (project.seriesId)
      throw new ValidationError("This job already belongs to an upkeep.");
    const places = await tx
      .select({ spaceId: projectSpaces.spaceId })
      .from(projectSpaces)
      .where(eq(projectSpaces.projectId, projectId));
    const about = await tx
      .select({ fixtureId: projectFixtures.fixtureId })
      .from(projectFixtures)
      .where(eq(projectFixtures.projectId, projectId));
    const series = await createSeries(tx, scope, actor, {
      title: project.title.replace(/\s+(19|20)\d\d$/, "") || project.title,
      howTo: project.summary,
      contactId: project.contactId,
      spaceIds: places.map((p) => p.spaceId),
      fixtureId: about.length === 1 ? about[0]!.fixtureId : null,
    });

    const items = await tx
      .select()
      .from(projectItems)
      .where(
        and(
          eq(projectItems.projectId, projectId),
          isNull(projectItems.deletedAt),
          eq(projectItems.oneOff, false),
        ),
      );
    for (const item of items) {
      const [copy] = await tx
        .insert(projectSeriesItems)
        .values({
          propertyId: scope.propertyId,
          seriesId: series.id,
          text: item.text,
          spaceId: item.spaceId,
          sort: item.sort,
          createdBy: actor.userId,
          updatedBy: actor.userId,
        })
        .returning();
      await tx
        .update(projectItems)
        .set({ seriesItemId: copy!.id })
        .where(eq(projectItems.id, item.id));
    }
    const lines = await tx
      .select()
      .from(materials)
      .where(
        and(
          eq(materials.projectId, projectId),
          isNull(materials.deletedAt),
          eq(materials.oneOff, false),
        ),
      );
    for (const m of lines) {
      const [copy] = await tx
        .insert(materials)
        .values({
          propertyId: scope.propertyId,
          seriesId: series.id,
          name: m.name,
          supplyId: m.supplyId,
          quantity: m.quantity,
          unit: m.unit,
          spaceId: m.spaceId,
          notes: m.notes,
          sort: m.sort,
          createdBy: actor.userId,
          updatedBy: actor.userId,
        })
        .returning();
      await tx
        .update(materials)
        .set({ seriesMaterialId: copy!.id })
        .where(eq(materials.id, m.id));
    }
    await tx
      .update(projects)
      .set({
        seriesId: series.id,
        updatedAt: new Date(),
        updatedBy: actor.userId,
      })
      .where(eq(projects.id, projectId));
    await touchOwner(tx, { seriesId: series.id }, actor);
    await recordAudit(tx, actor, {
      action: "update",
      entityType: "project",
      entityId: projectId,
      after: { seriesId: series.id },
    });
    return series;
  });
}

// ─── lessons ─────────────────────────────────────────────────────────────────

/** What the round before this one taught. */
export async function lastTimeLessons(
  exec: Executor,
  scope: PropertyScope,
  project: { id: string; seriesId: string | null; createdAt: Date },
): Promise<Lesson[]> {
  if (!project.seriesId) return [];
  const [previous] = await exec
    .select({ id: projects.id })
    .from(projects)
    .where(
      and(
        eq(projects.seriesId, project.seriesId),
        eq(projects.propertyId, scope.propertyId),
        isNull(projects.deletedAt),
        ne(projects.id, project.id),
        lt(projects.createdAt, project.createdAt),
      ),
    )
    .orderBy(desc(projects.createdAt))
    .limit(1);
  return previous ? lessonsFrom(exec, scope, [previous.id]) : [];
}

/** "Add to How We Do It": a lesson becomes part of the upkeep's standing instructions. */
export async function appendLessonToHowTo(
  exec: Executor,
  scope: PropertyScope,
  actor: ActorContext,
  from: { jobId: string; updateId?: string | null },
  expectedSeriesUpdatedAt?: Date,
) {
  assertCanEdit(actor);
  return inTransaction(exec, async (tx) => {
    const [job] = await tx
      .select({ seriesId: projects.seriesId, nextTime: projects.nextTime })
      .from(projects)
      .where(liveIn(projects, scope.propertyId, from.jobId));
    if (!job) throw new NotFoundError("job");
    let lesson = job.nextTime;
    if (from.updateId) {
      const [update] = await tx
        .select({ nextTime: logs.nextTime, projectId: logs.projectId })
        .from(logs)
        .where(liveIn(logs, scope.propertyId, from.updateId));
      if (!update || update.projectId !== from.jobId)
        throw new NotFoundError("update");
      lesson = update.nextTime;
    }
    if (!lesson)
      throw new ValidationError("There’s no “next time” lesson to add.");
    if (!job.seriesId)
      throw new ValidationError("That job doesn’t belong to an upkeep.");
    const [series] = await tx
      .select()
      .from(projectSeries)
      .where(liveIn(projectSeries, scope.propertyId, job.seriesId))
      .for("update");
    assertFresh("upkeep", series, expectedSeriesUpdatedAt);
    if (series!.howTo.includes(lesson))
      throw new ValidationError("That’s already in How We Do It.");
    const howTo = series!.howTo ? `${series!.howTo}\n\n${lesson}` : lesson;
    const [row] = await tx
      .update(projectSeries)
      .set({ howTo, updatedAt: new Date(), updatedBy: actor.userId })
      .where(eq(projectSeries.id, series!.id))
      .returning();
    await rebuildSeries(tx, series!.id);
    await recordAudit(tx, actor, {
      action: "update",
      entityType: "project_series",
      entityId: series!.id,
      before: { howTo: series!.howTo },
      after: { howTo, fromJob: from.jobId },
    });
    return row!;
  });
}

/** "Later" on Home: quiet for a week. */
export async function snoozeSeries(
  exec: Executor,
  scope: PropertyScope,
  actor: ActorContext,
  id: string,
  now = new Date(),
) {
  assertCanEdit(actor);
  const until = localDay(new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000));
  return inTransaction(exec, async (tx) => {
    const done = await tx
      .update(projectSeries)
      .set({ snoozedUntil: until })
      .where(liveIn(projectSeries, scope.propertyId, id))
      .returning({ id: projectSeries.id });
    if (done.length === 0) throw new NotFoundError("upkeep");
    await recordAudit(tx, actor, {
      action: "update",
      entityType: "project_series",
      entityId: id,
      after: { snoozedUntil: until },
    });
    return until;
  });
}
