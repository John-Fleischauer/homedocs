"use server";

import { z } from "zod";
import type { ActorContext, PropertyScope } from "@/lib/core/types";
import { db } from "@/lib/db";
import { updateNote } from "@/lib/notes/notes";
import { doneRound } from "@/lib/projects/jobs";
import { updateProject } from "@/lib/projects/projects";
import { snoozeSeries } from "@/lib/projects/series";
import { act, type ActionResult } from "@/lib/web/action";
import { id, optionalId } from "@/lib/web/fields";
import { localDay } from "@/lib/web/format";

const byId = z.object({ id: id() });
const reminder = z.object({ jobId: id(), updateId: optionalId() });

export async function doneRoundAction(seriesId: string): Promise<ActionResult> {
  return act({ id: seriesId }, byId, async (input, { scope, actor }) => {
    await doneRound(db, scope, actor, input.id);
  });
}

export async function laterUpkeepAction(
  seriesId: string,
): Promise<ActionResult> {
  return act({ id: seriesId }, byId, async (input, { scope, actor }) => {
    await snoozeSeries(db, scope, actor, input.id);
  });
}

/* A reminder is a date on a job or one of its updates: done clears it, later moves it. */
async function setReminder(
  scope: PropertyScope,
  actor: ActorContext,
  at: z.infer<typeof reminder>,
  remindAfter: string,
) {
  if (at.updateId)
    await updateNote(db, scope, actor, at.updateId, { remindAfter });
  else await updateProject(db, scope, actor, at.jobId, { remindAfter });
}

export async function doneReminderAction(
  jobId: string,
  updateId: string | null,
): Promise<ActionResult> {
  return act(
    { jobId, updateId: updateId ?? "" },
    reminder,
    async (input, v) => {
      await setReminder(v.scope, v.actor, input, "");
    },
  );
}

export async function laterReminderAction(
  jobId: string,
  updateId: string | null,
): Promise<ActionResult> {
  return act(
    { jobId, updateId: updateId ?? "" },
    reminder,
    async (input, v) => {
      const week = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
      await setReminder(v.scope, v.actor, input, localDay(week));
    },
  );
}
