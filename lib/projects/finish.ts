/*
 * Finishing a job: what it changed about the house.
 *
 * A job is what happened; the house's pages are what is true now. When a job is
 * finished, the parts it used that the house doesn't list yet are offered, each
 * with what it would replace ("Walls: was Oat Linen"), and only the ones the
 * person ticks are written. The old fact stays on the job (`house_changes`), so
 * the history of a room still says what the walls used to be.
 */

import { and, asc, eq, inArray, isNull } from "drizzle-orm";
import { recordAudit } from "../core/audit";
import { inTransaction, liveIn } from "../core/internal";
import {
  assertCanEdit,
  NotFoundError,
  ValidationError,
  type ActorContext,
  type Executor,
  type PropertyScope,
} from "../core/types";
import {
  fixtures,
  materials,
  projects,
  supplies,
  type HouseChange,
} from "../db/schema";
import { updateFixture } from "../fixtures/fixtures";
import {
  addUse,
  createPart,
  getPart,
  listUses,
  removeUse,
  type UseView,
} from "../parts/parts";
import { isCategory, TEMPLATES, type Category } from "../parts/templates";
import { rebuildProject } from "../search/rebuild";
import { formatQty } from "../web/format";
import { getProject, updateProject } from "./projects";

/** Somewhere the part could go: `fixture:<id>:<use it replaces, or ->`. */
export type FactChoice = {
  value: string;
  label: string;
  /** What it would replace there; empty when it would be added. */
  was: string;
};

export type Fact = {
  materialId: string;
  name: string;
  detail: string;
  choices: FactChoice[];
  /** Offered ticked. A line typed by hand isn't a part yet, so it is offered but not assumed. */
  suggested: boolean;
};

type Job = Awaited<ReturnType<typeof getProject>>;
type Spot = {
  kind: "fixture" | "space";
  id: string;
  name: string;
  /** Not on the job itself: a fixture in one of its rooms. */
  inside?: boolean;
};

/* Paint and mulch belong to a room or a bed; a bulb or a filter to what holds it. */
const ON_PLACES: Category[] = ["paint", "landscaping"];

function spots(job: Job, spaceId: string | null, spaceName: string | null) {
  const out: Spot[] = [
    ...job.fixtures.map((f) => ({
      kind: "fixture" as const,
      id: f.id,
      name: f.name,
    })),
    ...job.places.map((p) => ({
      kind: "space" as const,
      id: p.id,
      name: p.name,
    })),
  ];
  if (spaceId && !out.some((s) => s.id === spaceId))
    out.push({ kind: "space", id: spaceId, name: spaceName ?? "" });
  return out;
}

const labelOf = (u: Pick<UseView, "surface" | "finish">) =>
  [u.surface, u.finish].filter(Boolean).join(", ");

/** What finishing this job could change about the house. Empty for a like-for-like swap. */
export async function houseFacts(
  exec: Executor,
  scope: PropertyScope,
  job: Job,
): Promise<Fact[]> {
  const uses = new Map<string, UseView[]>();
  const usesOf = async (s: Spot) => {
    const known = uses.get(s.id);
    if (known) return known;
    const rows = await listUses(
      exec,
      scope,
      s.kind === "fixture" ? { fixtureId: s.id } : { spaceId: s.id },
    );
    uses.set(s.id, rows);
    return rows;
  };

  // A job on a room changes what is in it: the kitchen's new bulbs go in its lights.
  const rooms = [
    ...new Set([
      ...job.places.map((p) => p.id),
      ...job.materials.flatMap((m) => (m.spaceId ? [m.spaceId] : [])),
    ]),
  ];
  const within = rooms.length
    ? await exec
        .select({
          id: fixtures.id,
          name: fixtures.name,
          spaceId: fixtures.spaceId,
        })
        .from(fixtures)
        .where(
          and(
            eq(fixtures.propertyId, scope.propertyId),
            isNull(fixtures.deletedAt),
            inArray(fixtures.spaceId, rooms),
          ),
        )
        .orderBy(asc(fixtures.name))
    : [];

  const out: Fact[] = [];
  for (const m of job.materials) {
    const [part] = m.supplyId
      ? await exec
          .select({ category: supplies.category })
          .from(supplies)
          .where(liveIn(supplies, scope.propertyId, m.supplyId))
      : [];
    if (m.supplyId && !part) continue;
    const category = part?.category ?? null;
    const onPlace = category !== null && ON_PLACES.includes(category);
    const own = spots(job, m.spaceId, m.spaceName).sort((a, b) => {
      // The line's own place first, then where this kind of part belongs.
      const score = (s: Spot) =>
        (s.id === m.spaceId ? 0 : 2) +
        ((s.kind === "space") === onPlace ? 0 : 1);
      return score(a) - score(b);
    });
    const candidates: Spot[] = [
      ...own,
      ...within
        .filter((f) => !onPlace && !own.some((s) => s.id === f.id))
        // A line that says its room means that room's fixtures.
        .filter((f) => !m.spaceId || f.spaceId === m.spaceId)
        .map((f) => ({
          kind: "fixture" as const,
          id: f.id,
          name: f.name,
          inside: true,
        })),
    ];

    let known = false;
    const replace: FactChoice[] = [];
    const add: FactChoice[] = [];
    /* Six new bulbs: the light that takes six comes first. */
    const same = new Set<string>();
    let direct = 0;
    for (const s of candidates) {
      const here = await usesOf(s);
      if (m.supplyId && here.some((u) => u.supplyId === m.supplyId))
        known = true;
      // "Other" parts have nothing in common, so one never replaces another.
      if (category && category !== "other")
        for (const u of here.filter((u) => u.part.category === category)) {
          if (!s.inside) direct++;
          const value = `${s.kind}:${s.id}:${u.id}`;
          if (
            m.quantity &&
            Number(u.quantityNeeded ?? u.quantity) === Number(m.quantity)
          )
            same.add(value);
          replace.push({
            value,
            label: [s.name, labelOf(u)].filter(Boolean).join(", "),
            was: u.part.name,
          });
        }
      if (!s.inside)
        add.push({ value: `${s.kind}:${s.id}:-`, label: s.name, was: "" });
    }
    replace.sort(
      (a, b) => Number(same.has(b.value)) - Number(same.has(a.value)),
    );
    if (known || add.length === 0) continue;
    out.push({
      materialId: m.id,
      name: m.name,
      detail: [
        formatQty(m.quantity, m.unit),
        category && isCategory(category) ? TEMPLATES[category].label : m.notes,
      ]
        .filter(Boolean)
        .join(" · "),
      choices: [...replace, ...add],
      /* Which of a room's lights got the new bulb, or which of its paints this
         one is, is for the person to say. */
      suggested:
        m.supplyId !== null &&
        (replace.length < 2 || (direct > 0 && same.size === 1)),
    });
  }

  /* Two parts can't both replace the same one: the second is offered the next,
     and neither is ticked for them. */
  const claimed = new Map<string, Fact>();
  for (const fact of out) {
    const other = claimed.get(fact.choices[0]!.value);
    if (other && fact.choices[0]!.was) {
      other.suggested = fact.suggested = false;
      const free = fact.choices.findIndex((c) => !claimed.has(c.value));
      if (free > 0) fact.choices.unshift(...fact.choices.splice(free, 1));
    }
    claimed.set(fact.choices[0]!.value, fact);
  }
  return out;
}

export type FinishInput = {
  doneOn?: string;
  cost?: string;
  nextTime?: string;
  remindAfter?: string;
  /** The ticked facts, each with the choice made for it. */
  facts?: { materialId: string; choice: string }[];
  /** New details for a fixture the job was about. */
  fixtureNotes?: { fixtureId: string; notes: string }[];
};

/** Everything at once: the job is done, and the ticked facts are on the house. */
export async function finishJob(
  exec: Executor,
  scope: PropertyScope,
  actor: ActorContext,
  id: string,
  input: FinishInput,
) {
  assertCanEdit(actor);
  return inTransaction(exec, async (tx) => {
    const [current] = await tx
      .select({ id: projects.id })
      .from(projects)
      .where(liveIn(projects, scope.propertyId, id))
      .for("update");
    if (!current) throw new NotFoundError("job");
    const job = await getProject(tx, scope, id);
    const facts = await houseFacts(tx, scope, job);
    const changes: HouseChange[] = [];
    const replaced = new Set<string>();

    for (const picked of input.facts ?? []) {
      // Only what was offered can be written: the choices are the check.
      const fact = facts.find((f) => f.materialId === picked.materialId);
      const choice = fact?.choices.find((c) => c.value === picked.choice);
      if (!fact || !choice)
        throw new ValidationError(
          "The house has changed since this page opened. Reload and try again.",
        );
      if (choice.was && replaced.has(choice.value))
        throw new ValidationError(
          `Two parts can’t both replace ${choice.was} (${choice.label}). Pick another for one of them.`,
        );
      replaced.add(choice.value);
      changes.push(await writeFact(tx, scope, actor, job, fact, choice));
    }
    for (const { fixtureId, notes } of input.fixtureNotes ?? []) {
      const fixture = job.fixtures.find((f) => f.id === fixtureId);
      if (!fixture)
        throw new ValidationError("That fixture isn’t on this job.");
      if (notes.trim() === fixture.notes.trim()) continue;
      await updateFixture(tx, scope, actor, fixtureId, { notes });
      changes.push({
        what: fixture.name,
        was: fixture.notes.slice(0, 500),
        now: notes.trim().slice(0, 500),
      });
    }

    const row = await updateProject(tx, scope, actor, id, {
      status: "done",
      doneOn: input.doneOn,
      cost: input.cost,
      nextTime: input.nextTime,
      remindAfter: input.remindAfter,
    });
    if (changes.length) {
      await tx
        .update(projects)
        .set({ houseChanges: [...job.houseChanges, ...changes] })
        .where(eq(projects.id, id));
      await rebuildProject(tx, id);
      await recordAudit(tx, actor, {
        action: "update",
        entityType: "project",
        entityId: id,
        after: { houseChanges: changes },
      });
    }
    return { ...row, houseChanges: [...job.houseChanges, ...changes] };
  });
}

async function writeFact(
  tx: Executor,
  scope: PropertyScope,
  actor: ActorContext,
  job: Job,
  fact: Fact,
  choice: FactChoice,
): Promise<HouseChange> {
  const line = job.materials.find((m) => m.id === fact.materialId)!;
  const [kind, ownerId, useId] = choice.value.split(":") as [
    "fixture" | "space",
    string,
    string,
  ];
  let supplyId = line.supplyId;
  if (!supplyId) {
    // A line typed by hand becomes a part, so the house has something to point at.
    const part = await createPart(tx, scope, actor, {
      category: "other",
      name: line.name,
      unit: line.unit,
      notes: line.notes,
    });
    supplyId = part.id;
    await tx
      .update(materials)
      .set({ supplyId })
      .where(eq(materials.id, line.id));
  }
  const part = await getPart(tx, scope, supplyId);
  const here = await listUses(
    tx,
    scope,
    kind === "fixture" ? { fixtureId: ownerId } : { spaceId: ownerId },
  );
  const old = here.find((u) => u.id === useId);
  // How many it holds is a fact about the fixture; a spare or two in this job isn't.
  const counted = old && (old.quantity || old.quantityNeeded) ? old : null;
  // Two lines of the same part (one for the stairs, one for the deck) list it once.
  const listed = here.some(
    (u) => u.supplyId === supplyId && u.surface === (old?.surface ?? ""),
  );
  if (!listed)
    await addUse(tx, scope, actor, {
      supplyId,
      fixtureId: kind === "fixture" ? ownerId : null,
      spaceId: kind === "space" ? ownerId : null,
      surface: old?.surface,
      finish: old?.finish,
      notes: old?.notes,
      quantity: (counted ? counted.quantity : line.quantity) ?? undefined,
      quantityNeeded: counted?.quantityNeeded ?? undefined,
      unit: (counted ? counted.unit : line.unit) || undefined,
    });
  if (old) await removeUse(tx, scope, actor, old.id);
  return { what: choice.label, was: old?.part.name ?? "", now: part.name };
}
