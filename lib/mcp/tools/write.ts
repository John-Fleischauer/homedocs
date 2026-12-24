/*
 * Write tools (homedocs:write). Each calls the same domain function the web app
 * does, so the same validation, audit row (source: mcp) and search rebuild
 * happen. Nothing here deletes: removing fixtures is done in the app, where
 * "Recently deleted" is one tap away.
 */

import { z } from "zod";
import { createNote } from "../../notes/notes";
import { addUse, createPart } from "../../parts/parts";
import { HOW } from "../../parts/retailers";
import { choiceValue } from "../../core/choices";
import {
  CATEGORIES,
  TEMPLATES,
  type TemplateField,
} from "../../parts/templates";
import { createContact } from "../../contacts/contacts";
import { createSpace } from "../../places/places";
import { addMaterial } from "../../projects/materials";
import {
  addItem,
  createProject,
  getProject,
  setProjectStatus,
  STATUSES,
} from "../../projects/projects";
import { finishJob, houseFacts } from "../../projects/finish";
import { addJob } from "../../projects/jobs";
import { getSeries, nextTitle } from "../../projects/series";
import { createFixture } from "../../fixtures/fixtures";
import { factsView, scopeOf } from "./read";
import { optionalRef, resolveRef } from "./resolve";
import { defineTool, ToolRefusal } from "./types";

/* "dimmable (Yes/No)", "base (E26|E12|…)": a field and the answers the form offers. */
function fieldHint(f: TemplateField): string {
  if (f.yesNo) return `${f.key} (Yes/No)`;
  if (f.choices) return `${f.key} (${f.choices.map(choiceValue).join("|")})`;
  return f.key;
}

const ref = (what: string) =>
  z.string().min(1).describe(`The ${what}'s id, or its name`);
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "YYYY-MM-DD");

export const writeTools = [
  defineTool({
    name: "add_note",
    title: "Record something done",
    description:
      "Record something that happened — mulch put down, a filter changed, a repair. On its own it is saved as a finished " +
      "job about the fixture and place it names, with the part and amount it took. Give `project` instead to add it as " +
      'a dated update on that open job. Either way it can hold a cost, a "next time" lesson and a reminder date. For ' +
      "something still to do, use create_project.",
    scope: "homedocs:write",
    input: z.object({
      title: z.string().min(1).max(200),
      happened_on: day.optional().describe("Defaults to today"),
      place: ref("place").optional(),
      fixture: ref("fixture").optional(),
      part: ref("part").optional(),
      contact: ref("contact").optional().describe("Who did it, if not us"),
      project: ref("project").optional(),
      quantity: z.number().nonnegative().optional(),
      unit: z.string().max(30).optional(),
      cost: z.number().nonnegative().optional(),
      next_time: z
        .string()
        .max(2000)
        .optional()
        .describe('The lesson for next time, e.g. "needed 3 more bags"'),
      remind_after: day.optional().describe("When to bring the lesson back up"),
      details: z.string().max(20_000).optional(),
    }),
    handler: async (input, ctx) => {
      const scope = await scopeOf(ctx);
      const spaceId = await optionalRef(ctx.exec, scope, "place", input.place);
      const fixtureId = await optionalRef(
        ctx.exec,
        scope,
        "fixture",
        input.fixture,
      );
      const supplyId = await optionalRef(ctx.exec, scope, "part", input.part);
      const contactId = await optionalRef(
        ctx.exec,
        scope,
        "contact",
        input.contact,
      );
      const quantity = input.quantity?.toString();
      const cost = input.cost?.toString();
      const projectId = await optionalRef(
        ctx.exec,
        scope,
        "project",
        input.project,
      );
      if (projectId) {
        const note = await createNote(ctx.exec, scope, ctx.actor, {
          projectId,
          title: input.title,
          happenedOn: input.happened_on,
          spaceId,
          fixtureId,
          supplyId,
          contactId,
          quantity,
          unit: input.unit,
          cost,
          nextTime: input.next_time,
          remindAfter: input.remind_after,
          body: input.details,
        });
        return { id: note.id, title: note.title, date: note.happenedOn };
      }
      const job = await addJob(ctx.exec, scope, ctx.actor, {
        title: input.title,
        status: "done",
        doneOn: input.happened_on,
        summary: input.details,
        cost,
        nextTime: input.next_time,
        remindAfter: input.remind_after,
        contactId,
        spaceIds: spaceId ? [spaceId] : [],
        fixtureIds: fixtureId ? [fixtureId] : [],
        takes:
          supplyId || quantity
            ? [
                {
                  name: supplyId ? undefined : input.title,
                  supplyId,
                  quantity,
                  unit: input.unit,
                },
              ]
            : [],
      });
      return {
        id: job.id,
        title: job.title,
        date: job.doneOn,
        could_update_house: factsView(
          await houseFacts(
            ctx.exec,
            scope,
            await getProject(ctx.exec, scope, job.id),
          ),
        ),
      };
    },
  }),

  defineTool({
    name: "create_place",
    title: "Create a place",
    description:
      "Add a room, floor or outdoor area, optionally inside another place.",
    scope: "homedocs:write",
    input: z.object({
      name: z.string().min(1).max(200),
      inside: ref("parent place").optional(),
      kind: z.enum(["room", "floor", "outdoor", "area", "other"]).optional(),
      notes: z.string().max(20_000).optional(),
    }),
    handler: async (input, ctx) => {
      const scope = await scopeOf(ctx);
      const row = await createSpace(ctx.exec, scope, ctx.actor, {
        name: input.name,
        parentId: await optionalRef(ctx.exec, scope, "place", input.inside),
        kind: input.kind,
        notes: input.notes,
      });
      return { id: row.id, name: row.name };
    },
  }),

  defineTool({
    name: "create_fixture",
    title: "Create a fixture",
    description:
      "Add an installed fixture (light, fan, shutoff valve, appliance) in a place. Serial numbers and warranties belong in Homebox.",
    scope: "homedocs:write",
    input: z.object({
      name: z.string().min(1).max(200),
      place: ref("place")
        .optional()
        .describe("Leave out for whole-house fixtures like the main shutoff"),
      system: ref("system")
        .optional()
        .describe(
          "Water & plumbing, Electrical… (list_systems). Left out, it is guessed from the name and category",
        ),
      category: z.string().max(100).optional(),
      notes: z.string().max(20_000).optional(),
    }),
    handler: async (input, ctx) => {
      const scope = await scopeOf(ctx);
      const row = await createFixture(ctx.exec, scope, ctx.actor, {
        name: input.name,
        spaceId: await optionalRef(ctx.exec, scope, "place", input.place),
        systemId: input.system
          ? await optionalRef(ctx.exec, scope, "system", input.system)
          : undefined,
        category: input.category,
        notes: input.notes,
      });
      return { id: row.id, name: row.name, system_id: row.systemId };
    },
  }),

  defineTool({
    name: "create_part",
    title: "Create a part",
    description:
      `Define a reusable part once (then link it with link_part). Categories: ${CATEGORIES.join(", ")}. ` +
      `Fields by category — ${CATEGORIES.map((c) => `${c}: ${TEMPLATES[c].fields.map(fieldHint).join(", ")}`).join("; ")}. ` +
      "Where a field lists its usual answers, use one of them when it fits; another is kept as given. " +
      "Paint `sheen` is what the can says; the sheen on a wall goes as `finish` on link_part.",
    scope: "homedocs:write",
    input: z.object({
      category: z.enum(CATEGORIES as [string, ...string[]]),
      name: z
        .string()
        .max(200)
        .optional()
        .describe("Made from the fields when left out"),
      fields: z.record(z.string(), z.string()).optional(),
      units: z
        .array(z.string().min(1).max(30))
        .max(9)
        .optional()
        .describe('Units it is sold by, the usual one first: ["roll", "bale"]'),
      where_to_buy: z
        .array(
          z.object({
            retailer: z
              .string()
              .max(60)
              .optional()
              .describe(
                "Home Depot, Amazon… named from the link when left out",
              ),
            url: z.string().max(2000).optional(),
            how: z
              .enum(HOW)
              .optional()
              .describe("Bought in_store, online, or either (the default)"),
          }),
        )
        .max(10)
        .optional()
        .describe("The stores it is bought at, the usual one first"),
      notes: z.string().max(20_000).optional(),
    }),
    handler: async (input, ctx) => {
      const scope = await scopeOf(ctx);
      const row = await createPart(ctx.exec, scope, ctx.actor, {
        category: input.category,
        name: input.name ?? "",
        fields: input.fields,
        unit: input.units?.[0],
        extraUnits: input.units?.slice(1),
        stores: input.where_to_buy,
        notes: input.notes,
      });
      return { id: row.id, name: row.name, fields: row.fields };
    },
  }),

  defineTool({
    name: "link_part",
    title: "Link a part",
    description:
      "Say that a fixture or place uses a part: the overhead light takes 3 of this bulb; the bedroom walls are this " +
      "paint in eggshell; the front bed took 12 bags (actually needs 15).",
    scope: "homedocs:write",
    input: z.object({
      part: ref("part"),
      fixture: ref("fixture").optional(),
      place: ref("place").optional(),
      quantity: z.number().nonnegative().optional(),
      unit: z.string().max(30).optional(),
      really_needs: z.number().nonnegative().optional(),
      surface: z.string().max(100).optional().describe("walls, trim, ceiling…"),
      finish: z
        .string()
        .max(60)
        .optional()
        .describe("Paint sheen: eggshell, semi-gloss…"),
      notes: z.string().max(2000).optional(),
    }),
    handler: async (input, ctx) => {
      const scope = await scopeOf(ctx);
      if (Boolean(input.fixture) === Boolean(input.place))
        throw new ToolRefusal("Give exactly one of fixture or place.");
      const use = await addUse(ctx.exec, scope, ctx.actor, {
        supplyId: await resolveRef(ctx.exec, scope, "part", input.part),
        fixtureId: await optionalRef(ctx.exec, scope, "fixture", input.fixture),
        spaceId: await optionalRef(ctx.exec, scope, "place", input.place),
        quantity: input.quantity?.toString(),
        unit: input.unit,
        quantityNeeded: input.really_needs?.toString(),
        surface: input.surface,
        finish: input.finish,
        notes: input.notes,
      });
      return { id: use.id };
    },
  }),

  defineTool({
    name: "create_contact",
    title: "Create a contact",
    description:
      "Add a contractor, service or contact, with trades and which trades they are our go-to for.",
    scope: "homedocs:write",
    input: z.object({
      name: z.string().min(1).max(200),
      company: z.string().max(200).optional(),
      phone: z.string().max(60).optional(),
      email: z.string().max(200).optional(),
      website: z.string().max(2000).optional(),
      trades: z.array(z.string().max(60)).max(12).optional(),
      preferred_for: z
        .array(z.string().max(60))
        .max(12)
        .optional()
        .describe("Trades they are our go-to for"),
      notes: z.string().max(20_000).optional(),
    }),
    handler: async (input, ctx) => {
      const scope = await scopeOf(ctx);
      const row = await createContact(ctx.exec, scope, ctx.actor, {
        name: input.name,
        company: input.company,
        phones: input.phone ? [{ label: "", value: input.phone }] : [],
        emails: input.email ? [{ label: "", value: input.email }] : [],
        website: input.website,
        trades: [...(input.trades ?? []), ...(input.preferred_for ?? [])],
        preferred: input.preferred_for,
        notes: input.notes,
      });
      return { id: row.id, name: row.name };
    },
  }),

  defineTool({
    name: "create_project",
    title: "Create a job",
    description:
      "Add a job to do around the house (status defaults to planning, shown as To Do; idea is Someday). Give `series` " +
      "to start the next round of an upkeep: it copies the upkeep’s checklist and materials (and its fixture, places " +
      "and contact unless given), and the title defaults to the upkeep’s name. For something already done, use add_note.",
    scope: "homedocs:write",
    input: z.object({
      title: z
        .string()
        .min(1)
        .max(200)
        .optional()
        .describe("Required unless series is given"),
      series: ref("series").optional(),
      summary: z.string().max(20_000).optional(),
      status: z.enum(STATUSES as [string, ...string[]]).optional(),
      priority: z.enum(["low", "normal", "high"]).optional(),
      places: z.array(ref("place")).max(20).optional(),
      fixtures: z.array(ref("fixture")).max(20).optional(),
      target_date: day.optional(),
      budget: z.number().nonnegative().optional(),
    }),
    handler: async (input, ctx) => {
      const scope = await scopeOf(ctx);
      const spaceIds = [];
      for (const p of input.places ?? [])
        spaceIds.push(await resolveRef(ctx.exec, scope, "place", p));
      const fixtureIds = [];
      for (const f of input.fixtures ?? [])
        fixtureIds.push(await resolveRef(ctx.exec, scope, "fixture", f));
      const seriesId = await optionalRef(
        ctx.exec,
        scope,
        "series",
        input.series,
      );
      const title =
        input.title ??
        (seriesId
          ? await nextTitle(
              ctx.exec,
              scope,
              await getSeries(ctx.exec, scope, seriesId),
            )
          : "");
      const row = await createProject(ctx.exec, scope, ctx.actor, {
        title,
        summary: input.summary,
        status: input.status,
        priority: input.priority,
        targetDate: input.target_date,
        budget: input.budget?.toString(),
        spaceIds: input.places ? spaceIds : seriesId ? undefined : [],
        fixtureIds: input.fixtures ? fixtureIds : undefined,
        seriesId,
      });
      return {
        id: row.id,
        title: row.title,
        status: row.status,
        series_id: row.seriesId ?? undefined,
      };
    },
  }),

  defineTool({
    name: "add_project_item",
    title: "Add a step to a job",
    description:
      'Add a step to a job’s checklist — e.g. "2 outlets in the garage while the electrician is here".',
    scope: "homedocs:write",
    input: z.object({
      project: ref("project"),
      text: z.string().min(1).max(500),
      place: ref("place").optional(),
    }),
    handler: async (input, ctx) => {
      const scope = await scopeOf(ctx);
      const item = await addItem(
        ctx.exec,
        scope,
        ctx.actor,
        await resolveRef(ctx.exec, scope, "project", input.project),
        {
          text: input.text,
          spaceId: await optionalRef(ctx.exec, scope, "place", input.place),
        },
      );
      return { id: item.id, text: item.text };
    },
  }),

  defineTool({
    name: "add_project_material",
    title: "Add a material",
    description:
      'Add a line to what a job takes — "8 rolls of pine straw, around the stairs" — on a job or on an upkeep (series) ' +
      "(the default every new round starts with). Link a part to fill in its name and limit the unit to the units " +
      "it is sold by. Changing an upkeep from a job is done in the app, where a person confirms it.",
    scope: "homedocs:write",
    input: z.object({
      project: ref("project").optional(),
      series: ref("series").optional(),
      name: z
        .string()
        .max(200)
        .optional()
        .describe("Required unless part is given"),
      part: ref("part").optional(),
      quantity: z.number().nonnegative().optional(),
      unit: z.string().max(30).optional(),
      cost: z.number().nonnegative().optional().describe("Jobs only"),
      bought: z
        .boolean()
        .optional()
        .describe("Jobs only: already in the house"),
      place: ref("place").optional(),
      notes: z
        .string()
        .max(2000)
        .optional()
        .describe('Where or what for: "around the stairs"'),
      only_this_project: z
        .boolean()
        .optional()
        .describe("Jobs only: never offered back to the upkeep"),
    }),
    handler: async (input, ctx) => {
      const scope = await scopeOf(ctx);
      if (Boolean(input.project) === Boolean(input.series))
        throw new ToolRefusal("Give exactly one of project or series.");
      const owner = input.project
        ? {
            projectId: await resolveRef(
              ctx.exec,
              scope,
              "project",
              input.project,
            ),
          }
        : {
            seriesId: await resolveRef(
              ctx.exec,
              scope,
              "series",
              input.series!,
            ),
          };
      const row = await addMaterial(ctx.exec, scope, ctx.actor, owner, {
        name: input.name,
        supplyId: await optionalRef(ctx.exec, scope, "part", input.part),
        quantity: input.quantity?.toString(),
        unit: input.unit,
        spaceId: await optionalRef(ctx.exec, scope, "place", input.place),
        notes: input.notes,
        cost: input.cost?.toString(),
        bought: input.bought,
        oneOff: input.only_this_project,
      });
      return {
        id: row.id,
        name: row.name,
        quantity: row.quantity === null ? undefined : Number(row.quantity),
        unit: row.unit || undefined,
      };
    },
  }),

  defineTool({
    name: "set_project_status",
    title: "Set job status",
    description: `Move a job along: ${STATUSES.join(" → ")}. To finish one, finish_project also records the cost and what changed about the house.`,
    scope: "homedocs:write",
    input: z.object({
      project: ref("project"),
      status: z.enum(STATUSES as [string, ...string[]]),
    }),
    handler: async (input, ctx) => {
      const scope = await scopeOf(ctx);
      const row = await setProjectStatus(
        ctx.exec,
        scope,
        ctx.actor,
        await resolveRef(ctx.exec, scope, "project", input.project),
        input.status,
      );
      return { id: row.id, title: row.title, status: row.status };
    },
  }),

  defineTool({
    name: "finish_project",
    title: "Finish a job",
    description:
      "Mark a job done, with the day, what it came to and the lesson for next time. Its pages about the house change " +
      "only through update_house: call get_project first, ask the person which of could_update_house to record (a new " +
      "wall colour, a different filter), and pass only the ones they said yes to.",
    scope: "homedocs:write",
    input: z.object({
      project: ref("project"),
      done_on: day.optional().describe("Defaults to today"),
      cost: z.number().nonnegative().optional().describe("Total cost"),
      next_time: z.string().max(2000).optional(),
      remind_after: day.optional(),
      update_house: z
        .array(
          z.object({
            material_id: z.string().uuid(),
            choice: z
              .string()
              .max(200)
              .describe("`choice` exactly as could_update_house gave it"),
          }),
        )
        .max(50)
        .optional(),
    }),
    handler: async (input, ctx) => {
      const scope = await scopeOf(ctx);
      const row = await finishJob(
        ctx.exec,
        scope,
        ctx.actor,
        await resolveRef(ctx.exec, scope, "project", input.project),
        {
          doneOn: input.done_on,
          cost: input.cost?.toString(),
          nextTime: input.next_time,
          remindAfter: input.remind_after,
          facts: input.update_house?.map((f) => ({
            materialId: f.material_id,
            choice: f.choice,
          })),
        },
      );
      return {
        id: row.id,
        title: row.title,
        status: row.status,
        done_on: row.doneOn,
        changed_the_house: row.houseChanges,
      };
    },
  }),
];
