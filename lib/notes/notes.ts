/*
 * Updates: dated entries on a job — "Cabinets arrived", "Electrician moved to
 * the 12th" — each with a cost and a "next time" lesson when there is one.
 *
 * An entry used to be able to stand alone (the Log). Those are done jobs now
 * (migration 0011); their rows are still in `logs`, marked `moved_to_job_id`,
 * and `live` below keeps them out of every read.
 */

import { and, desc, eq, isNull } from "drizzle-orm";
import { diff, recordAudit } from "../core/audit";
import { assertFresh, inTransaction, liveIn } from "../core/internal";
import {
  cleanText,
  parseDate,
  parseMoney,
  parseQuantity,
  requireText,
  softDelete,
} from "../core/records";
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
  projects,
  spaces,
  supplies,
} from "../db/schema";
import { rebuildLog } from "../search/rebuild";
import { tidyUnit } from "../parts/templates";
import { localDay } from "../web/format";

export type Note = typeof logs.$inferSelect;

export type NoteInput = {
  title: string;
  happenedOn?: string;
  body?: string;
  spaceId?: string | null;
  fixtureId?: string | null;
  supplyId?: string | null;
  contactId?: string | null;
  /** The job it is on. Every entry has one. */
  projectId: string;
  quantity?: string;
  unit?: string;
  cost?: string;
  nextTime?: string;
  remindAfter?: string;
};

/** One update: this property's, not deleted, and not an old entry that became a job. */
const live = (scope: PropertyScope, id: string) =>
  and(liveIn(logs, scope.propertyId, id), isNull(logs.movedToJobId));

async function assertLinks(
  exec: Executor,
  scope: PropertyScope,
  input: Partial<NoteInput>,
) {
  const checks: [
    string | null | undefined,
    Parameters<typeof liveIn>[0],
    string,
  ][] = [
    [input.spaceId, spaces, "place"],
    [input.fixtureId, fixtures, "fixture"],
    [input.supplyId, supplies, "part"],
    [input.contactId, contacts, "contact"],
    [input.projectId, projects, "job"],
  ];
  for (const [id, table, label] of checks) {
    if (!id) continue;
    const rows = await exec
      .select({ id: table.id })
      .from(table as never)
      .where(liveIn(table, scope.propertyId, id));
    if (rows.length === 0)
      throw new ValidationError(`That ${label} no longer exists.`);
  }
}

function today(): string {
  return localDay();
}

export async function createNote(
  exec: Executor,
  scope: PropertyScope,
  actor: ActorContext,
  input: NoteInput,
) {
  assertCanEdit(actor);
  if (!input.projectId)
    throw new ValidationError("Choose the job this update is on.");
  return inTransaction(exec, async (tx) => {
    await assertLinks(tx, scope, input);
    const [row] = await tx
      .insert(logs)
      .values({
        propertyId: scope.propertyId,
        title: requireText(input.title, "Say what happened."),
        happenedOn: parseDate(input.happenedOn, "Date") ?? today(),
        body: cleanText(input.body),
        spaceId: input.spaceId || null,
        fixtureId: input.fixtureId || null,
        supplyId: input.supplyId || null,
        contactId: input.contactId || null,
        projectId: input.projectId,
        quantity: parseQuantity(input.quantity),
        unit: tidyUnit(cleanText(input.unit, 30)),
        cost: parseMoney(input.cost),
        nextTime: cleanText(input.nextTime, 2000),
        remindAfter: parseDate(input.remindAfter, "Reminder date"),
        createdBy: actor.userId,
        updatedBy: actor.userId,
      })
      .returning();
    await rebuildLog(tx, row!.id);
    await recordAudit(tx, actor, {
      action: "create",
      entityType: "log",
      entityId: row!.id,
      after: { title: row!.title },
    });
    return row!;
  });
}

export async function updateNote(
  exec: Executor,
  scope: PropertyScope,
  actor: ActorContext,
  id: string,
  input: Partial<Omit<NoteInput, "projectId">>,
  expectedUpdatedAt?: Date,
) {
  assertCanEdit(actor);
  return inTransaction(exec, async (tx) => {
    const [current] = await tx
      .select()
      .from(logs)
      .where(live(scope, id))
      .for("update");
    assertFresh("update", current, expectedUpdatedAt);
    await assertLinks(tx, scope, input);
    const patch: Partial<Note> = {};
    if (input.title !== undefined)
      patch.title = requireText(input.title, "Say what happened.");
    if (input.happenedOn !== undefined)
      patch.happenedOn =
        parseDate(input.happenedOn, "Date") ?? current!.happenedOn;
    if (input.body !== undefined) patch.body = cleanText(input.body);
    for (const key of [
      "spaceId",
      "fixtureId",
      "supplyId",
      "contactId",
    ] as const) {
      if (input[key] !== undefined) patch[key] = input[key] || null;
    }
    if (input.quantity !== undefined)
      patch.quantity = parseQuantity(input.quantity);
    if (input.unit !== undefined)
      patch.unit = tidyUnit(cleanText(input.unit, 30));
    if (input.cost !== undefined) patch.cost = parseMoney(input.cost);
    if (input.nextTime !== undefined)
      patch.nextTime = cleanText(input.nextTime, 2000);
    if (input.remindAfter !== undefined)
      patch.remindAfter = parseDate(input.remindAfter, "Reminder date");
    const changes = diff(current!, patch);
    if (Object.keys(changes.after).length === 0) return current!;
    const [row] = await tx
      .update(logs)
      .set({ ...patch, updatedAt: new Date(), updatedBy: actor.userId })
      .where(eq(logs.id, id))
      .returning();
    await rebuildLog(tx, id);
    await recordAudit(tx, actor, {
      action: "update",
      entityType: "log",
      entityId: id,
      ...changes,
    });
    return row!;
  });
}

export async function deleteNote(
  exec: Executor,
  scope: PropertyScope,
  actor: ActorContext,
  id: string,
) {
  return inTransaction(exec, async (tx) => {
    await getNote(tx, scope, id);
    await softDelete(tx, logs, "log", scope, id, actor);
  });
}

export async function getNote(
  exec: Executor,
  scope: PropertyScope,
  id: string,
) {
  const [row] = await exec.select().from(logs).where(live(scope, id));
  if (!row) throw new NotFoundError("update");
  return row;
}

export type NoteFilter = { id?: string; projectId?: string; limit?: number };

/** Newest first. An update on a deleted job goes with it, and comes back with it. */
export async function listNotes(
  exec: Executor,
  scope: PropertyScope,
  filter: NoteFilter,
) {
  return exec
    .select({
      note: logs,
      spaceName: spaces.name,
      fixtureName: fixtures.name,
      supplyName: supplies.name,
      contactName: contacts.name,
      projectTitle: projects.title,
    })
    .from(logs)
    .innerJoin(projects, eq(projects.id, logs.projectId))
    .leftJoin(spaces, eq(spaces.id, logs.spaceId))
    .leftJoin(fixtures, eq(fixtures.id, logs.fixtureId))
    .leftJoin(supplies, eq(supplies.id, logs.supplyId))
    .leftJoin(contacts, eq(contacts.id, logs.contactId))
    .where(
      and(
        eq(logs.propertyId, scope.propertyId),
        isNull(logs.deletedAt),
        isNull(logs.movedToJobId),
        isNull(projects.deletedAt),
        filter.id ? eq(logs.id, filter.id) : undefined,
        filter.projectId ? eq(logs.projectId, filter.projectId) : undefined,
      ),
    )
    .orderBy(desc(logs.happenedOn), desc(logs.createdAt))
    .limit(filter.limit ?? 200);
}

export type NoteRow = Awaited<ReturnType<typeof listNotes>>[number];

/** Pull the first number out of a next-time note: "needed 3 more bags" → 3. */
export function numberIn(text: string): number | null {
  const match = /(\d+(?:\.\d+)?)/.exec(text);
  return match ? Number(match[1]) : null;
}

/**
 * What a next-time note says the real amount is, given what was used:
 * "needed 3 more" with 12 used → 15; "get 15 next year" → 15; no number → null.
 */
export function suggestedNeed(note: {
  nextTime: string;
  quantity: string | null;
}): number | null {
  const n = numberIn(note.nextTime);
  if (n === null) return null;
  const used = note.quantity === null ? null : Number(note.quantity);
  if (/\b(more|extra|additional)\b/i.test(note.nextTime) && used !== null)
    return used + n;
  if (/\b(fewer|less)\b/i.test(note.nextTime) && used !== null)
    return Math.max(0, used - n);
  return n;
}
