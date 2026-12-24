import type { PropertyScope } from "../core/types";
import { listContacts } from "../contacts/contacts";
import { db } from "../db";
import { listFixtureRows } from "../fixtures/list";
import { listParts, partUnits } from "../parts/parts";
import { TEMPLATES } from "../parts/templates";
import { buildTree, flattenTree, listSpaces } from "../places/places";

export type Opt = { id: string; label: string };

export type FixtureOpt = {
  id: string;
  name: string;
  spaceId: string | null;
  /** Its place and every place that one is inside. */
  within: string[];
  /** "Kitchen", or "Whole House". */
  where: string;
  /** What it takes now, by name. */
  takes: { name: string; quantity: string | null; unit: string }[];
};

export type PartOpt = Opt & {
  /** Groups the list ("Light Bulb"). */
  kind: string;
  category: string;
  /** What it is sold by, usual one first. */
  units: string[];
};

export type JobOptions = {
  places: Opt[];
  fixtures: FixtureOpt[];
  parts: PartOpt[];
  contacts: Opt[];
};

/** What a job's forms pick from. */
export async function jobOptions(scope: PropertyScope): Promise<JobOptions> {
  const [spaces, fixtures, parts, contacts] = await Promise.all([
    listSpaces(db, scope),
    listFixtureRows(db, scope),
    listParts(db, scope),
    listContacts(db, scope),
  ]);
  const places = flattenTree(buildTree(spaces));
  const placeLabel = new Map(places.map((p) => [p.id, p.label]));
  const parentOf = new Map(spaces.map((s) => [s.id, s.parentId]));
  /* A place and every place it is inside, so a fixture in the living room is also offered for the main floor. */
  const within = (spaceId: string | null) => {
    const out: string[] = [];
    for (
      let at = spaceId;
      at && !out.includes(at);
      at = parentOf.get(at) ?? null
    )
      out.push(at);
    return out;
  };
  return {
    places,
    fixtures: fixtures.map((f) => ({
      id: f.id,
      name: f.name,
      spaceId: f.spaceId,
      within: within(f.spaceId),
      where: (f.spaceId && placeLabel.get(f.spaceId)) || "Whole House",
      takes: f.takes.map(({ name, quantity, unit }) => ({
        name,
        quantity,
        unit,
      })),
    })),
    parts: parts.map(({ part }) => ({
      id: part.id,
      label: part.name,
      kind: TEMPLATES[part.category].label,
      category: part.category,
      units: partUnits(part),
    })),
    contacts: contacts.map((c) => ({
      id: c.id,
      label: c.company ? `${c.name} (${c.company})` : c.name,
    })),
  };
}
