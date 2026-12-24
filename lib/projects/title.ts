/*
 * A name for a job nobody typed: "Replaced Bulbs", "Repair Dishwasher". Pure, so
 * the Add Job form fills it in as things are picked. Most small jobs never need
 * another name.
 */

export const KINDS = [
  { key: "replace", done: "Replaced", todo: "Replace" },
  { key: "repair", done: "Repaired", todo: "Repair" },
  { key: "install", done: "Installed", todo: "Install" },
  { key: "service", done: "Serviced", todo: "Service" },
  { key: "paint", done: "Painted", todo: "Paint" },
] as const;

export type Kind = (typeof KINDS)[number]["key"];

/* What a part is called in a title: the kind of thing, since the row under it says which. */
const NOUN: Record<string, [one: string, many: string]> = {
  bulb: ["Bulb", "Bulbs"],
  filter: ["Filter", "Filters"],
  battery: ["Battery", "Batteries"],
};

export function jobTitle(input: {
  kind: Kind | null;
  done: boolean;
  where: string;
  part?: { label: string; category: string } | null;
  quantity?: number;
}): string {
  const kind = KINDS.find((k) => k.key === input.kind);
  if (!kind) return "";
  const verb = input.done ? kind.done : kind.todo;
  if (kind.key === "paint") return `${verb} ${input.where}`.trim();
  if (input.part && kind.key !== "repair") {
    const noun = NOUN[input.part.category];
    return `${verb} ${noun ? noun[(input.quantity ?? 1) > 1 ? 1 : 0] : input.part.label}`;
  }
  return `${verb} ${input.where}`.trim();
}
