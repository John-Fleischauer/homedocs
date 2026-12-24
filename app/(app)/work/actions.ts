"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import {
  addItem,
  addQuote,
  deleteProject,
  getProject,
  removeItem,
  removeQuote,
  setProjectStatus,
  updateItem,
  updateProject,
  updateQuote,
  type Quote,
} from "@/lib/projects/projects";
import { finishJob, houseFacts } from "@/lib/projects/finish";
import { addJob } from "@/lib/projects/jobs";
import { applyJobNeed } from "@/lib/projects/need";
import {
  addMaterial,
  copySeriesLineToProject,
  removeMaterial,
  updateMaterial,
  updateSeriesFromProject,
  type MaterialOwner,
} from "@/lib/projects/materials";
import {
  appendLessonToHowTo,
  createSeriesFromProject,
} from "@/lib/projects/series";
import { act, type ActionResult } from "@/lib/web/action";
import type { Viewer } from "@/lib/web/context";
import {
  bool,
  checked,
  id,
  ids,
  json,
  keptId,
  oneOf,
  optionalId,
  sentText,
  text,
  timestamp,
  withForm,
} from "@/lib/web/fields";

/* What a job's form sends. Status and priority are checked by the domain,
   which says which ones there are; here they only have to be short text. The
   form shows a finished job's cost and an open one's budget, so what it didn't
   send stays as it was. */
const jobFields = {
  title: text(),
  status: text(200).transform((value) => value || undefined),
  priority: text(200).transform((value) => value || undefined),
  targetDate: sentText(200),
  doneOn: sentText(200),
  cost: sentText(200),
  budget: sentText(200),
  summary: text(),
  nextTime: sentText(),
  remindAfter: sentText(200),
  spaceIds: ids(),
  fixtureIds: ids(),
  contactId: optionalId(),
};

const byId = z.object({ id: id() });

/**
 * Add Job. Says where to go next rather than going there, because the form may
 * have photos to send once the job has an id. A finished job that used
 * something the house doesn't list yet goes on to ask about it.
 */
export async function createJobAction(
  _: ActionResult,
  fd: FormData,
): Promise<ActionResult> {
  return act(
    fd,
    z.object({
      ...jobFields,
      contactId: keptId(),
      seriesId: optionalId(),
      partId: optionalId(),
      partName: text(200),
      quantity: text(200),
      unit: sentText(200),
      steps: text(),
    }),
    async (input, { scope, actor }) => {
      const { partId, partName, quantity, unit, steps, ...rest } = input;
      return db.transaction(async (tx) => {
        const job = await addJob(tx, scope, actor, {
          ...rest,
          // A round is about whatever its upkeep is; the form doesn't ask again.
          ...(rest.seriesId
            ? { spaceIds: undefined, fixtureIds: undefined }
            : {}),
          takes:
            partId || partName
              ? [{ supplyId: partId, name: partName, quantity, unit }]
              : [],
          steps: steps.split("\n"),
        });
        const facts =
          job.status === "done" && !rest.seriesId
            ? await houseFacts(tx, scope, await getProject(tx, scope, job.id))
            : [];
        return {
          id: job.id,
          to: facts.length ? `/work/${job.id}/finish` : `/work/${job.id}`,
        };
      });
    },
  );
}

export async function updateProjectAction(
  projectId: string,
  _: ActionResult,
  fd: FormData,
): Promise<ActionResult> {
  const r = await act(
    withForm(fd, { id: projectId }),
    z.object({ ...jobFields, id: id(), updatedAt: timestamp() }),
    async ({ id, updatedAt, ...input }, { scope, actor }) => {
      await updateProject(db, scope, actor, id, input, updatedAt);
    },
  );
  if (r.error) return r;
  redirect(`/work/${projectId}`);
}

export async function deleteProjectAction(
  projectId: string,
): Promise<ActionResult> {
  const r = await act(
    { id: projectId },
    byId,
    async (input, { scope, actor }) => {
      await deleteProject(db, scope, actor, input.id);
    },
  );
  if (r.error) return r;
  redirect("/work");
}

export async function setStatusAction(
  projectId: string,
  status: string,
): Promise<ActionResult> {
  return act(
    { id: projectId, status },
    z.object({ id: id(), status: text(200) }),
    async (input, { scope, actor }) => {
      await setProjectStatus(db, scope, actor, input.id, input.status);
    },
  );
}

export async function addItemAction(
  projectId: string,
  _: ActionResult,
  fd: FormData,
): Promise<ActionResult> {
  return act(
    withForm(fd, { projectId }),
    z.object({
      projectId: id(),
      text: text(),
      spaceId: optionalId(),
      quoteId: optionalId(),
      oneOff: checked(),
    }),
    async ({ projectId, ...input }, { scope, actor }) => {
      await addItem(db, scope, actor, projectId, input);
    },
  );
}

export async function setItemOneOffAction(
  itemId: string,
  oneOff: boolean,
): Promise<ActionResult> {
  return act(
    { id: itemId, oneOff },
    z.object({ id: id(), oneOff: bool() }),
    async (input, { scope, actor }) => {
      await updateItem(db, scope, actor, input.id, { oneOff: input.oneOff });
    },
  );
}

export async function toggleItemAction(
  itemId: string,
  done: boolean,
): Promise<ActionResult> {
  return act(
    { id: itemId, done },
    z.object({ id: id(), done: bool() }),
    async (input, { scope, actor }) => {
      await updateItem(db, scope, actor, input.id, { done: input.done });
    },
  );
}

export async function removeItemAction(itemId: string): Promise<ActionResult> {
  return act({ id: itemId }, byId, async (input, { scope, actor }) => {
    await removeItem(db, scope, actor, input.id);
  });
}

export async function addQuoteAction(
  projectId: string,
  _: ActionResult,
  fd: FormData,
): Promise<ActionResult> {
  return act(
    withForm(fd, { projectId }),
    z.object({
      projectId: id(),
      contactId: optionalId(),
      amount: text(200),
      receivedOn: text(200),
      notes: text(),
    }),
    async ({ projectId, ...input }, { scope, actor }) => {
      await addQuote(db, scope, actor, projectId, input);
    },
  );
}

const QUOTE_STATUSES = [
  "pending",
  "accepted",
  "declined",
] as const satisfies readonly Quote["status"][];

export async function setQuoteStatusAction(
  quoteId: string,
  status: Quote["status"],
): Promise<ActionResult> {
  return act(
    { id: quoteId, status },
    z.object({ id: id(), status: oneOf(QUOTE_STATUSES) }),
    async (input, { scope, actor }) => {
      await updateQuote(db, scope, actor, input.id, { status: input.status });
    },
  );
}

export async function removeQuoteAction(
  quoteId: string,
): Promise<ActionResult> {
  return act({ id: quoteId }, byId, async (input, { scope, actor }) => {
    await removeQuote(db, scope, actor, input.id);
  });
}

// ─── materials ───────────────────────────────────────────────────────────────

const materialFields = {
  name: text(),
  supplyId: optionalId(),
  quantity: text(200),
  unit: text(200),
  spaceId: optionalId(),
  notes: text(),
  /* On a job's lines only; an upkeep's form doesn't ask. */
  cost: sentText(200),
};

export async function addMaterialAction(
  owner: "project" | "series",
  ownerId: string,
  _: ActionResult,
  fd: FormData,
): Promise<ActionResult> {
  return act(
    withForm(fd, { owner, ownerId }),
    z.object({
      ...materialFields,
      owner: oneOf(["project", "series"]),
      ownerId: id(),
      oneOff: checked(),
    }),
    async ({ owner, ownerId, oneOff, ...input }, { scope, actor }) => {
      const where: MaterialOwner =
        owner === "project" ? { projectId: ownerId } : { seriesId: ownerId };
      await addMaterial(db, scope, actor, where, {
        ...input,
        oneOff: owner === "project" && oneOff,
      });
    },
  );
}

export async function updateMaterialAction(
  materialId: string,
  _: ActionResult,
  fd: FormData,
): Promise<ActionResult> {
  return act(
    withForm(fd, { id: materialId }),
    z.object({ ...materialFields, id: id() }),
    async ({ id, ...input }, { scope, actor }) => {
      await updateMaterial(db, scope, actor, id, input);
    },
  );
}

export async function setMaterialBoughtAction(
  materialId: string,
  bought: boolean,
): Promise<ActionResult> {
  return act(
    { id: materialId, bought },
    z.object({ id: id(), bought: bool() }),
    async (input, { scope, actor }) => {
      await updateMaterial(db, scope, actor, input.id, {
        bought: input.bought,
      });
    },
  );
}

export async function setMaterialOneOffAction(
  materialId: string,
  oneOff: boolean,
): Promise<ActionResult> {
  return act(
    { id: materialId, oneOff },
    z.object({ id: id(), oneOff: bool() }),
    async (input, { scope, actor }) => {
      await updateMaterial(db, scope, actor, input.id, {
        oneOff: input.oneOff,
      });
    },
  );
}

export async function removeMaterialAction(
  materialId: string,
): Promise<ActionResult> {
  return act({ id: materialId }, byId, async (input, { scope, actor }) => {
    await removeMaterial(db, scope, actor, input.id);
  });
}

// ─── the job's upkeep ────────────────────────────────────────────────────

/* Shared by "send all" and the per-line buttons, so they stay one behaviour. */
async function sendToSeries(
  v: Viewer,
  projectId: string,
  pick: "all" | { materials?: string[]; items?: string[] },
  seenAt: Date | undefined,
) {
  const { applied } = await updateSeriesFromProject(
    db,
    v.scope,
    v.actor,
    projectId,
    pick,
    seenAt,
  );
  return {
    message:
      applied === 1 ? "Usual updated" : `Usual updated (${applied} changes)`,
  };
}

const pickSchema = z.union([
  z.literal("all"),
  z
    .object({
      materials: z.array(id()).max(1_000).optional(),
      items: z.array(id()).max(1_000).optional(),
    })
    .strict(),
]);

/** Runs only after the person confirmed the listed changes; `seenAt` is the series as that list showed it. */
export async function updateSeriesAction(
  projectId: string,
  pick: "all" | { materials?: string[]; items?: string[] },
  seenAt: string,
): Promise<ActionResult> {
  return act(
    { projectId, pick, seenAt },
    z.object({ projectId: id(), pick: pickSchema, seenAt: timestamp() }),
    (input, v) => sendToSeries(v, input.projectId, input.pick, input.seenAt),
  );
}

/** One row: a changed or added project line, or a series line missing here (which removes it from the series). */
export async function sendLineToSeriesAction(
  projectId: string,
  kind: "material" | "item",
  seenAt: string,
  rowId: string,
): Promise<ActionResult> {
  return act(
    { projectId, kind, seenAt, rowId },
    z.object({
      projectId: id(),
      kind: oneOf(["material", "item"]),
      seenAt: timestamp(),
      rowId: id(),
    }),
    (input, v) =>
      sendToSeries(
        v,
        input.projectId,
        input.kind === "material"
          ? { materials: [input.rowId] }
          : { items: [input.rowId] },
        input.seenAt,
      ),
  );
}

export async function copySeriesLineAction(
  projectId: string,
  kind: "material" | "item",
  seriesRowId: string,
): Promise<ActionResult> {
  return act(
    { projectId, kind, rowId: seriesRowId },
    z.object({
      projectId: id(),
      kind: oneOf(["material", "item"]),
      rowId: id(),
    }),
    async (input, { scope, actor }) => {
      await copySeriesLineToProject(
        db,
        scope,
        actor,
        input.projectId,
        input.kind === "material"
          ? { material: input.rowId }
          : { item: input.rowId },
      );
    },
  );
}

export async function addLessonToHowToAction(
  jobId: string,
  updateId: string | null,
  seenAt: string,
): Promise<ActionResult> {
  return act(
    { jobId, updateId: updateId ?? "", seenAt },
    z.object({ jobId: id(), updateId: optionalId(), seenAt: timestamp() }),
    async ({ seenAt, ...from }, { scope, actor }) => {
      await appendLessonToHowTo(db, scope, actor, from, seenAt);
    },
  );
}

export async function makeSeriesAction(
  projectId: string,
): Promise<ActionResult> {
  const r = await act(
    { id: projectId },
    byId,
    async (input, { scope, actor }) => ({
      id: (await createSeriesFromProject(db, scope, actor, input.id)).id,
    }),
  );
  if (r.error) return r;
  redirect(`/upkeep/${r.id}/edit`);
}

// ─── finishing ───────────────────────────────────────────────────────────────

export async function finishJobAction(
  jobId: string,
  _: ActionResult,
  fd: FormData,
): Promise<ActionResult> {
  const r = await act(
    withForm(fd, { id: jobId }),
    z.object({
      id: id(),
      doneOn: text(200),
      cost: text(200),
      nextTime: text(),
      remindAfter: sentText(200),
      facts: json(
        z
          .array(z.object({ materialId: id(), choice: z.string().max(200) }))
          .max(500),
      ),
      fixtureNotes: json(
        z.array(z.object({ fixtureId: id(), notes: z.string() })).max(500),
      ),
    }),
    async ({ id, ...input }, { scope, actor }) => {
      await finishJob(db, scope, actor, id, input);
    },
  );
  if (r.error) return r;
  redirect(`/work/${jobId}`);
}

/** "Set Amount Needed to 15 bags": carry a job's lesson onto the house. */
export async function applyJobNeedAction(jobId: string): Promise<ActionResult> {
  return act({ id: jobId }, byId, async (input, { scope, actor }) => {
    await db.transaction(async (tx) => {
      const job = await getProject(tx, scope, input.id);
      await applyJobNeed(tx, scope, actor, job);
    });
    return { message: "Amount needed saved" };
  });
}
