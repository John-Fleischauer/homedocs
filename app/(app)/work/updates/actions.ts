"use server";

import { and, eq, isNull } from "drizzle-orm";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { supplyUses } from "@/lib/db/schema";
import {
  createNote,
  deleteNote,
  getNote,
  suggestedNeed,
  updateNote,
} from "@/lib/notes/notes";
import { updateUse } from "@/lib/parts/parts";
import { ValidationError } from "@/lib/core/types";
import { act, type ActionResult } from "@/lib/web/action";
import { id, optionalId, text, timestamp, withForm } from "@/lib/web/fields";

const updateFields = {
  title: text(),
  happenedOn: text(200),
  body: text(),
  spaceId: optionalId(),
  fixtureId: optionalId(),
  supplyId: optionalId(),
  contactId: optionalId(),
  quantity: text(200),
  unit: text(200),
  cost: text(200),
  nextTime: text(),
  remindAfter: text(200),
};

const byId = z.object({ id: id() });

export async function createUpdateAction(
  _: ActionResult,
  fd: FormData,
): Promise<ActionResult> {
  const r = await act(
    fd,
    z.object({ ...updateFields, projectId: id() }),
    async (input, { scope, actor }) => {
      await createNote(db, scope, actor, input);
      return { to: `/work/${input.projectId}` };
    },
  );
  if (r.error) return r;
  redirect(r.to!);
}

export async function saveUpdateAction(
  noteId: string,
  _: ActionResult,
  fd: FormData,
): Promise<ActionResult> {
  const r = await act(
    withForm(fd, { id: noteId }),
    z.object({ ...updateFields, id: id(), updatedAt: timestamp() }),
    async ({ id, updatedAt, ...input }, { scope, actor }) => {
      await updateNote(db, scope, actor, id, input, updatedAt);
    },
  );
  if (r.error) return r;
  redirect(`/work/updates/${noteId}`);
}

export async function deleteUpdateAction(
  noteId: string,
): Promise<ActionResult> {
  const r = await act({ id: noteId }, byId, async (input, { scope, actor }) => {
    const { projectId } = await getNote(db, scope, input.id);
    await deleteNote(db, scope, actor, input.id);
    return { to: `/work/${projectId}` };
  });
  if (r.error) return r;
  redirect(r.to!);
}

/** "Set Amount Needed to 15 bags": carry an update's lesson onto the part's use. */
export async function applyNeedAction(noteId: string): Promise<ActionResult> {
  return act({ id: noteId }, byId, async (input, { scope, actor }) => {
    const note = await getNote(db, scope, input.id);
    const need = suggestedNeed(note);
    if (need === null || !note.supplyId || !(note.spaceId || note.fixtureId)) {
      throw new ValidationError("This update has no amount to save.");
    }
    const uses = await db
      .select({ id: supplyUses.id })
      .from(supplyUses)
      .where(
        and(
          eq(supplyUses.supplyId, note.supplyId),
          note.fixtureId
            ? eq(supplyUses.fixtureId, note.fixtureId)
            : eq(supplyUses.spaceId, note.spaceId!),
          isNull(supplyUses.deletedAt),
        ),
      );
    if (uses.length !== 1)
      throw new ValidationError(
        "Add the part to that place or fixture first, then try again.",
      );
    await updateUse(db, scope, actor, uses[0]!.id, {
      quantityNeeded: String(need),
    });
    return { message: "Amount needed saved" };
  });
}
