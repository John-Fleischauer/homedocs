/*
 * "Needed 3 more": a job's next-time note with a number in it can become the
 * amount the place or fixture needs, so nobody has to do the sum again.
 */

import {
  ValidationError,
  type ActorContext,
  type Executor,
  type PropertyScope,
} from "../core/types";
import { suggestedNeed } from "../notes/notes";
import { listUses, updateUse } from "../parts/parts";
import { plural } from "../web/format";
import type { getProject } from "./projects";

type Job = Pick<
  Awaited<ReturnType<typeof getProject>>,
  "nextTime" | "materials" | "fixtures" | "places"
>;

export type Need = {
  useId: string;
  owner: string;
  amount: number;
  unit: string;
  /** Already what the house says. */
  saved: boolean;
};

/** Only when there is no doubt: one part, one place that uses it, and a number. */
export async function jobNeed(
  exec: Executor,
  scope: PropertyScope,
  job: Job,
): Promise<Need | null> {
  const lines = job.materials.filter((m) => m.supplyId);
  const line = lines[0];
  if (!job.nextTime || lines.length !== 1 || !line) return null;
  const amount = suggestedNeed({
    nextTime: job.nextTime,
    quantity: line.quantity,
  });
  if (amount === null) return null;
  const uses = (
    await Promise.all([
      ...job.fixtures.map((f) => listUses(exec, scope, { fixtureId: f.id })),
      ...job.places.map((p) => listUses(exec, scope, { spaceId: p.id })),
    ])
  )
    .flat()
    .filter((u) => u.supplyId === line.supplyId);
  const use = uses[0];
  if (!use || new Set(uses.map((u) => u.id)).size !== 1) return null;
  return {
    useId: use.id,
    owner: use.owner.name,
    amount,
    unit: plural(use.unit || line.unit),
    saved: Number(use.quantityNeeded ?? NaN) === amount,
  };
}

export async function applyJobNeed(
  exec: Executor,
  scope: PropertyScope,
  actor: ActorContext,
  job: Job,
) {
  const need = await jobNeed(exec, scope, job);
  if (!need) throw new ValidationError("This job has no amount to save.");
  await updateUse(exec, scope, actor, need.useId, {
    quantityNeeded: String(need.amount),
  });
  return need;
}
