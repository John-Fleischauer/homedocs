/*
 * When upkeep comes round. The rule the family asked for: nothing is mentioned
 * unless someone turned a reminder on, and never before its day.
 */

import { describe, expect, it } from "vitest";
import { addJob } from "../lib/projects/jobs";
import {
  createSeries,
  snoozeSeries,
  updateSeries,
} from "../lib/projects/series";
import {
  dueLabel,
  listUpkeep,
  nextDue,
  remindFrom,
  rhythmLabel,
  upkeepDue,
} from "../lib/projects/upkeep";
import { addJobHref, isFocused, sectionOf } from "../lib/web/nav";
import { jobTitle } from "../lib/projects/title";
import { db, resetBetweenTests } from "./helpers/db";
import { household } from "./helpers/fixtures";

resetBetweenTests();

const spring = { season: "spring", everyCount: null, everyUnit: null } as const;
const quarterly = { season: null, everyCount: 3, everyUnit: "month" } as const;
const none = { season: null, everyCount: null, everyUnit: null } as const;

describe("when upkeep is due", () => {
  it("counts from the last time for an interval", () => {
    expect(nextDue(quarterly, "2026-08-20", "2020-01-01")).toBe("2026-11-20");
    expect(nextDue(quarterly, null, "2026-01-05")).toBe("2026-04-05");
    // The end of a short month, not the start of the one after.
    expect(
      nextDue(
        { season: null, everyCount: 1, everyUnit: "month" },
        "2026-01-31",
        "",
      ),
    ).toBe("2026-02-28");
  });

  it("goes by the season, and early counts", () => {
    expect(nextDue(spring, "2026-04-10", "2020-01-01")).toBe("2027-03-01");
    expect(nextDue(spring, "2026-02-10", "2020-01-01")).toBe("2027-03-01");
    expect(nextDue(spring, "2025-04-10", "2020-01-01")).toBe("2026-03-01");
    // Never done: the season it was written down in, or the next.
    expect(nextDue(spring, null, "2026-04-10")).toBe("2026-03-01");
    expect(nextDue(spring, null, "2026-07-10")).toBe("2027-03-01");
  });

  it("counts anything done once its reminder had come", () => {
    const early = { ...spring, remind: "ahead", remindDays: 90 } as const;
    expect(nextDue(early, "2026-12-05", "2020-01-01")).toBe("2028-03-01");
    // Reminded only when due: December's is still last season's.
    expect(
      nextDue({ ...early, remind: "due" }, "2026-12-05", "2020-01-01"),
    ).toBe("2027-03-01");
  });

  it("is never due with no set time", () => {
    expect(nextDue(none, "2020-01-01", "2020-01-01")).toBeNull();
    expect(rhythmLabel(none)).toBe("");
  });

  it("lets a season nobody asked to be reminded of go by", () => {
    const label = (remind: "never" | "due", today: string) =>
      dueLabel({ ...spring, remind }, "2026-03-01", today);
    expect(label("never", "2026-02-01")).toBe("Spring 2026");
    expect(label("never", "2026-04-01")).toBe("Due");
    expect(label("never", "2026-12-24")).toBe("Spring 2027");
    expect(label("due", "2026-12-24")).toBe("Due");
  });

  it("reminds only when asked, no earlier than asked, and after a snooze", () => {
    const row = { remindDays: 14, snoozedUntil: null };
    expect(remindFrom({ ...row, remind: "never" }, "2026-03-01")).toBeNull();
    expect(remindFrom({ ...row, remind: "due" }, "2026-03-01")).toBe(
      "2026-03-01",
    );
    expect(remindFrom({ ...row, remind: "ahead" }, "2026-03-01")).toBe(
      "2026-02-15",
    );
    expect(
      remindFrom(
        { ...row, remind: "due", snoozedUntil: "2026-03-08" },
        "2026-03-01",
      ),
    ).toBe("2026-03-08");
  });
});

describe("what Home hears about", () => {
  it("is quiet by default, speaks up when due, and stops once done or under way", async () => {
    const { scope, member } = await household();
    const quiet = await createSeries(db, scope, member, {
      title: "Pine Straw",
      usually: "every",
      everyCount: "1",
      everyUnit: "week",
    });
    const loud = await createSeries(db, scope, member, {
      title: "Furnace Filter",
      usually: "every",
      everyCount: "1",
      everyUnit: "week",
      remind: "due",
    });
    const later = new Date(Date.now() + 10 * 24 * 60 * 60 * 1000);
    expect(await upkeepDue(db, scope)).toEqual([]);
    expect((await upkeepDue(db, scope, later)).map((u) => u.id)).toEqual([
      loud.id,
    ]);
    // Both are on the Upkeep page either way.
    expect(await listUpkeep(db, scope)).toHaveLength(2);
    expect(quiet.remind).toBe("never");

    await addJob(db, scope, member, {
      title: "Furnace Filter",
      status: "in_progress",
      seriesId: loud.id,
    });
    expect(await upkeepDue(db, scope, later)).toEqual([]);
  });

  it("waits after Later", async () => {
    const { scope, member } = await household();
    const row = await createSeries(db, scope, member, {
      title: "Furnace Filter",
      usually: "every",
      everyCount: "1",
      everyUnit: "week",
      remind: "ahead",
      remindDays: "30",
    });
    expect(await upkeepDue(db, scope)).toHaveLength(1);
    await snoozeSeries(db, scope, member, row.id);
    expect(await upkeepDue(db, scope)).toEqual([]);

    // The edit form sends the timing back as it was: still waiting.
    const same = {
      usually: "every",
      everyCount: "1",
      everyUnit: "week",
      remind: "ahead",
    };
    await updateSeries(db, scope, member, row.id, {
      ...same,
      howTo: "Arrow points at the blower.",
      remindDays: "30",
    });
    expect(await upkeepDue(db, scope)).toEqual([]);
    await updateSeries(db, scope, member, row.id, {
      ...same,
      remindDays: "20",
    });
    expect(await upkeepDue(db, scope)).toHaveLength(1);
  });
});

describe("the shell’s rules", () => {
  const id = "6f9619ff-8b86-4d01-b42d-00cf4fc964ff";
  it("lights the tab a page belongs to", () => {
    expect(sectionOf("/")).toBe("home");
    expect(sectionOf(`/upkeep/${id}`)).toBe("house");
    expect(sectionOf(`/work/${id}/finish`)).toBe("work");
    expect(sectionOf("/workshop")).toBeNull();
  });
  it("starts Add Job from the page it was pressed on", () => {
    expect(addJobHref(`/fixtures/${id}`)).toBe(`/work/new?fixture=${id}`);
    expect(addJobHref("/fixtures/kinds")).toBe("/work/new");
    expect(isFocused(`/work/${id}/finish`)).toBe(true);
    expect(isFocused(`/work/${id}`)).toBe(false);
  });
  it("names a job nobody named", () => {
    const part = { label: "BR30", category: "bulb" };
    expect(
      jobTitle({
        kind: "replace",
        done: true,
        where: "Lamp",
        part,
        quantity: 2,
      }),
    ).toBe("Replaced Bulbs");
    expect(jobTitle({ kind: "repair", done: false, where: "Dishwasher" })).toBe(
      "Repair Dishwasher",
    );
    expect(jobTitle({ kind: null, done: true, where: "Lamp" })).toBe("");
  });
});
