/*
 * Jobs and what they change: a bulb is one call, finishing asks only about what
 * the house doesn't already say, and nothing about the house changes unless it
 * was picked.
 */

import { sql } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { createFixture, getFixture } from "../lib/fixtures/fixtures";
import { listFixtureRows } from "../lib/fixtures/list";
import { listPartRows } from "../lib/parts/list";
import { addUse, createPart, listUses, updateUse } from "../lib/parts/parts";
import { createSpace } from "../lib/places/places";
import { finishJob, houseFacts } from "../lib/projects/finish";
import { addJob, doneRound, jobSummary, listJobs } from "../lib/projects/jobs";
import { applyJobNeed, jobNeed } from "../lib/projects/need";
import { addQuote, getProject, updateQuote } from "../lib/projects/projects";
import { addMaterial } from "../lib/projects/materials";
import { createSeries, getSeries } from "../lib/projects/series";
import { projectSpend } from "../lib/projects/spend";
import { createNote } from "../lib/notes/notes";
import { localDay } from "../lib/web/format";
import { db, resetBetweenTests } from "./helpers/db";
import { household, makeProperty } from "./helpers/fixtures";

resetBetweenTests();

async function kitchen() {
  const h = await household();
  const { scope, member } = h;
  const room = await createSpace(db, scope, member, { name: "Kitchen" });
  const light = async (name: string) =>
    createFixture(db, scope, member, {
      name,
      category: "Light",
      spaceId: room.id,
    });
  const bulb = async (name: string) =>
    createPart(db, scope, member, { category: "bulb", name });
  const cans = await light("Can lights");
  const old = await bulb("Old bulb");
  const led = await bulb("LED");
  await addUse(db, scope, member, {
    fixtureId: cans.id,
    supplyId: old.id,
    quantity: "6",
    quantityNeeded: "6",
  });
  return { ...h, room, cans, old, led, light, bulb };
}

describe("jobs", () => {
  it("keeps a bulb to one call: done today, bought, and nothing left to ask", async () => {
    const { scope, member, cans, old } = await kitchen();
    const { id } = await addJob(db, scope, member, {
      title: "Replaced Bulbs",
      status: "done",
      fixtureIds: [cans.id],
      takes: [{ supplyId: old.id, quantity: "2" }],
    });
    const job = await getProject(db, scope, id);
    expect(job.doneOn).toBe(localDay());
    expect(job.materials).toMatchObject([{ name: "Old bulb", bought: true }]);
    expect(await houseFacts(db, scope, job)).toEqual([]);

    const [row] = await listJobs(db, scope, {
      show: "done",
      spaceId: cans.spaceId!,
    });
    expect(row!.id).toBe(id);
    expect(jobSummary(row!).detail).toContain("2 bulbs Old bulb");
    expect(await listJobs(db, scope, { show: "open" })).toEqual([]);
  });

  it("takes a part nobody has listed, by name, and a checklist one line at a time", async () => {
    const { scope, member } = await household();
    const { id } = await addJob(db, scope, member, {
      title: "Fix gate",
      status: "in_progress",
      takes: [{ name: "Latch", quantity: "1" }],
      steps: ["Buy latch", " ", "Fit it"],
    });
    const job = await getProject(db, scope, id);
    expect(job.materials.map((m) => m.name)).toEqual(["Latch"]);
    expect(job.items.map((i) => i.item.text)).toEqual(["Buy latch", "Fit it"]);
  });

  it("writes only the facts that were picked, and keeps what they replaced", async () => {
    const { scope, member, cans, led } = await kitchen();
    const { id } = await addJob(db, scope, member, {
      title: "New bulbs",
      status: "in_progress",
      fixtureIds: [cans.id],
      takes: [
        { supplyId: led.id, quantity: "6" },
        { name: "Wire nuts", quantity: "4" },
      ],
    });
    const facts = await houseFacts(db, scope, await getProject(db, scope, id));
    expect(facts.map((f) => [f.name, f.suggested])).toEqual([
      ["LED", true],
      ["Wire nuts", false],
    ]);
    expect(facts[0]!.choices[0]).toMatchObject({
      label: "Can lights",
      was: "Old bulb",
    });

    await finishJob(db, scope, member, id, {
      doneOn: "2026-05-01",
      cost: "72",
      facts: [
        {
          materialId: facts[0]!.materialId,
          choice: facts[0]!.choices[0]!.value,
        },
      ],
      fixtureNotes: [{ fixtureId: cans.id, notes: "On two switches" }],
    });
    const uses = await listUses(db, scope, { fixtureId: cans.id });
    expect(uses.map((u) => u.part.name)).toEqual(["LED"]);
    // How many it holds came from the light, not from this job.
    expect(Number(uses[0]!.quantity)).toBe(6);
    expect((await getFixture(db, scope, cans.id)).notes).toBe(
      "On two switches",
    );
    const done = await getProject(db, scope, id);
    expect(done).toMatchObject({ status: "done", doneOn: "2026-05-01" });
    expect(done.houseChanges).toEqual([
      { what: "Can lights", was: "Old bulb", now: "LED" },
      { what: "Can lights", was: "", now: "On two switches" },
    ]);
  });

  it("changes nothing about the house when nothing is picked", async () => {
    const { scope, member, cans, led } = await kitchen();
    const { id } = await addJob(db, scope, member, {
      title: "Tried a bulb",
      status: "in_progress",
      fixtureIds: [cans.id],
      takes: [{ supplyId: led.id }],
    });
    await finishJob(db, scope, member, id, {});
    expect(
      (await listUses(db, scope, { fixtureId: cans.id })).map(
        (u) => u.part.name,
      ),
    ).toEqual(["Old bulb"]);
    expect((await getProject(db, scope, id)).houseChanges).toEqual([]);
  });

  it("asks which of a room’s lights got the bulb, and doesn’t guess", async () => {
    const { scope, member, room, led, light, bulb } = await kitchen();
    const { id } = await addJob(db, scope, member, {
      title: "Kitchen Remodel",
      status: "in_progress",
      spaceIds: [room.id],
      takes: [{ supplyId: led.id, quantity: "6" }],
    });
    // One light there: that is the one.
    let [fact] = await houseFacts(db, scope, await getProject(db, scope, id));
    expect(fact).toMatchObject({ suggested: true });
    expect(fact!.choices[0]).toMatchObject({ label: "Can lights" });

    const pendants = await light("A pendant");
    await addUse(db, scope, member, {
      fixtureId: pendants.id,
      supplyId: (await bulb("Globe")).id,
      quantityNeeded: "3",
    });
    [fact] = await houseFacts(db, scope, await getProject(db, scope, id));
    expect(fact!.suggested).toBe(false);
    // The one that takes six comes first.
    expect(fact!.choices.map((c) => c.label)).toEqual([
      "Can lights",
      "A pendant",
      "Kitchen",
    ]);
  });

  it("goes by how many a light holds when nobody wrote what it needs", async () => {
    const { scope, member, cans, led, light, bulb } = await kitchen();
    const pendants = await light("A pendant");
    await addUse(db, scope, member, {
      fixtureId: pendants.id,
      supplyId: (await bulb("Globe")).id,
      quantity: "3",
    });
    const { id } = await addJob(db, scope, member, {
      title: "New bulbs",
      status: "in_progress",
      fixtureIds: [pendants.id, cans.id],
      takes: [{ supplyId: led.id, quantity: "6" }],
    });
    const [fact] = await houseFacts(db, scope, await getProject(db, scope, id));
    expect(fact).toMatchObject({ suggested: true });
    expect(fact!.choices[0]).toMatchObject({ label: "Can lights" });
  });

  it("keeps the amount needed and the notes when a part is swapped", async () => {
    const { scope, member, cans, led } = await kitchen();
    const [before] = await listUses(db, scope, { fixtureId: cans.id });
    await updateUse(db, scope, member, before!.id, {
      quantity: "",
      quantityNeeded: "7",
      notes: "One is behind the fan",
    });
    const { id } = await addJob(db, scope, member, {
      title: "New bulbs",
      status: "in_progress",
      fixtureIds: [cans.id],
      takes: [{ supplyId: led.id, quantity: "10" }],
    });
    const [fact] = await houseFacts(db, scope, await getProject(db, scope, id));
    await finishJob(db, scope, member, id, {
      facts: [
        { materialId: fact!.materialId, choice: fact!.choices[0]!.value },
      ],
    });
    const [after] = await listUses(db, scope, { fixtureId: cans.id });
    expect(after!.part.name).toBe("LED");
    expect(Number(after!.quantityNeeded)).toBe(7);
    expect(after!.quantity).toBeNull();
    expect(after!.notes).toBe("One is behind the fan");
  });

  it("won’t let two parts replace the same one", async () => {
    const { scope, member, cans, led, bulb } = await kitchen();
    const other = await bulb("Smart bulb");
    const { id } = await addJob(db, scope, member, {
      title: "New bulbs",
      status: "in_progress",
      fixtureIds: [cans.id],
      takes: [{ supplyId: led.id }, { supplyId: other.id }],
    });
    const facts = await houseFacts(db, scope, await getProject(db, scope, id));
    expect(facts.map((f) => f.suggested)).toEqual([false, false]);
    expect(facts[1]!.choices[0]!.value).not.toBe(facts[0]!.choices[0]!.value);
    const same = facts[0]!.choices[0]!.value;
    await expect(
      finishJob(db, scope, member, id, {
        facts: facts.map((f) => ({ materialId: f.materialId, choice: same })),
      }),
    ).rejects.toThrow(/can’t both replace Old bulb/);
    expect((await getProject(db, scope, id)).status).toBe("in_progress");
  });

  it("refuses a choice the page never offered, and another home’s job", async () => {
    const { scope, member, admin, cans, led } = await kitchen();
    const { id } = await addJob(db, scope, member, {
      title: "New bulbs",
      status: "in_progress",
      fixtureIds: [cans.id],
      takes: [{ supplyId: led.id }],
    });
    const job = await getProject(db, scope, id);
    await expect(
      finishJob(db, scope, member, id, {
        facts: [
          {
            materialId: job.materials[0]!.id,
            choice: `fixture:${led.id}:-`,
          },
        ],
      }),
    ).rejects.toThrow("The house has changed");
    expect((await getProject(db, scope, id)).status).toBe("in_progress");
    const other = await makeProperty("Next door");
    await expect(finishJob(db, other, admin, id, {})).rejects.toThrow();
  });

  it("refuses a viewer", async () => {
    const { scope, viewer, member } = await household();
    await expect(
      addJob(db, scope, viewer, { title: "Paint" }),
    ).rejects.toThrow();
    const { id } = await addJob(db, scope, member, { title: "Paint" });
    await expect(finishJob(db, scope, viewer, id, {})).rejects.toThrow();
  });

  it("counts an accepted quote and the payments on it once", async () => {
    const { scope, member } = await household();
    const { id } = await addJob(db, scope, member, {
      title: "Cabinets",
      status: "in_progress",
      takes: [{ name: "Handles", cost: "100.10" }],
    });
    const quote = await addQuote(db, scope, member, id, { amount: "1000" });
    await addQuote(db, scope, member, id, { amount: "9000" });
    await updateQuote(db, scope, member, quote.id, { status: "accepted" });
    await createNote(db, scope, member, {
      projectId: id,
      title: "Deposit",
      cost: "400",
    });
    expect(await projectSpend(db, scope, id)).toEqual({
      spent: 500.1,
      total: 1100.1,
    });
  });

  it("turns “needed 3 more” into the amount the bed needs, once", async () => {
    const { scope, member } = await household();
    const bed = await createSpace(db, scope, member, { name: "Front bed" });
    const straw = await createPart(db, scope, member, {
      category: "landscaping",
      name: "Pine straw",
      unit: "bale",
    });
    await addUse(db, scope, member, {
      spaceId: bed.id,
      supplyId: straw.id,
      quantity: "12",
    });
    const { id } = await addJob(db, scope, member, {
      title: "Pine Straw",
      status: "done",
      spaceIds: [bed.id],
      takes: [{ supplyId: straw.id, quantity: "12" }],
      nextTime: "Needed 3 more",
    });
    const job = await getProject(db, scope, id);
    expect(await jobNeed(db, scope, job)).toMatchObject({
      owner: "Front bed",
      amount: 15,
      saved: false,
    });
    await applyJobNeed(db, scope, member, job);
    expect(await jobNeed(db, scope, job)).toMatchObject({ saved: true });
    const [use] = await listUses(db, scope, { spaceId: bed.id });
    expect(Number(use!.quantityNeeded)).toBe(15);
  });

  it("records a round of upkeep in one tap, with what it usually takes", async () => {
    const { scope, member, cans, old } = await kitchen();
    const upkeep = await createSeries(db, scope, member, {
      title: "Can Light Bulbs",
      fixtureId: cans.id,
    });
    await addMaterial(
      db,
      scope,
      member,
      { seriesId: upkeep.id },
      { supplyId: old.id, quantity: "6" },
    );
    const { id } = await doneRound(db, scope, member, upkeep.id);
    const job = await getProject(db, scope, id);
    expect(job).toMatchObject({ status: "done", doneOn: localDay() });
    expect(job.materials.map((m) => m.name)).toEqual(["Old bulb"]);
    expect(job.fixtures.map((f) => f.name)).toEqual(["Can lights"]);
    expect((await getSeries(db, scope, upkeep.id)).projects).toHaveLength(1);
  });
});

describe("the house’s lists", () => {
  it("says what each fixture takes and when it was last worked on", async () => {
    const { scope, member, cans, old } = await kitchen();
    await addJob(db, scope, member, {
      title: "Bulbs",
      status: "done",
      doneOn: "2026-03-01",
      fixtureIds: [cans.id],
    });
    const [row] = await listFixtureRows(db, scope);
    expect(row).toMatchObject({
      name: "Can lights",
      spaceName: "Kitchen",
      lastDone: "2026-03-01",
      takes: [{ name: "Old bulb", category: "bulb" }],
    });
    const parts = await listPartRows(db, scope);
    expect(parts.find((p) => p.id === old.id)).toBeTruthy();
    // Another home sees none of it.
    const other = await makeProperty("Next door");
    expect(await listFixtureRows(db, other)).toEqual([]);
    expect(await listPartRows(db, other)).toEqual([]);
    expect(await listJobs(db, other)).toEqual([]);
  });

  it("leaves a deleted job out of everything", async () => {
    const { scope, member, cans } = await kitchen();
    const { id } = await addJob(db, scope, member, {
      title: "Bulbs",
      status: "done",
      fixtureIds: [cans.id],
    });
    await db.execute(
      sql`update projects set deleted_at = now() where id = ${id}`,
    );
    expect(await listJobs(db, scope)).toEqual([]);
    expect((await listFixtureRows(db, scope))[0]!.lastDone).toBeNull();
  });
});
