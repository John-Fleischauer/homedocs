/*
 * The words an upkeep's timing is picked from. Apart from upkeep.ts so the form
 * can import them without bringing the database into the browser.
 */

import type { projectSeries } from "../db/schema";

type Row = typeof projectSeries.$inferSelect;
export type Season = NonNullable<Row["season"]>;
export type RepeatUnit = NonNullable<Row["everyUnit"]>;
export type Remind = Row["remind"];
export type Rhythm = Pick<Row, "season" | "everyCount" | "everyUnit">;

export const SEASONS: { value: Season; label: string; month: number }[] = [
  { value: "spring", label: "Spring", month: 3 },
  { value: "summer", label: "Summer", month: 6 },
  { value: "fall", label: "Fall", month: 9 },
  { value: "winter", label: "Winter", month: 12 },
];
export const REPEAT_UNITS: { value: RepeatUnit; label: string }[] = [
  { value: "week", label: "Weeks" },
  { value: "month", label: "Months" },
  { value: "year", label: "Years" },
];
export const REMINDS: { value: Remind; label: string }[] = [
  { value: "never", label: "Never" },
  { value: "due", label: "When Due" },
  { value: "ahead", label: "Ahead" },
];
