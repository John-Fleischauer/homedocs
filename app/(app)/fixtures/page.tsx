import Link from "next/link";
import { FilterSelect } from "@/components/FilterSelect";
import { HouseHeader } from "@/components/HouseHeader";
import { buttonClass, LinkButton } from "@/components/ui/Button";
import { Card, EmptyState, List, Pill, Row } from "@/components/ui/Card";
import { roleAtLeast } from "@/lib/core/types";
import { db } from "@/lib/db";
import { getFixtureKinds } from "@/lib/fixtures/kinds";
import { kindKey } from "@/lib/fixtures/kind-labels";
import {
  isLook,
  listFixtureRows,
  takesOf,
  type FixtureLook,
  type FixtureRow,
} from "@/lib/fixtures/list";
import { listParts } from "@/lib/parts/parts";
import { buildTree, flattenTree, listSpaces } from "@/lib/places/places";
import { listSystemChoices } from "@/lib/systems/systems";
import { viewer } from "@/lib/web/context";
import { formatDay } from "@/lib/web/format";
import { QuickAddRow } from "./quick-add";

export const metadata = { title: "Fixtures" };

const LOOKS: { value: FixtureLook; label: string }[] = [
  { value: "shutoffs", label: "Shutoffs" },
  { value: "appliances", label: "Appliances" },
];

type Search = {
  space?: string;
  kind?: string;
  system?: string;
  look?: string;
  missing?: string;
};

/*
 * Every fixture: by place on a phone, a table at a desk, where filling in what
 * is missing goes fastest. Filters are in the URL; one that names nothing we
 * have is no filter.
 */
export default async function FixturesPage({
  searchParams,
}: {
  searchParams: Promise<Search>;
}) {
  const { scope, user } = await viewer();
  const [q, rows, spaceRows, kinds, systems, parts] = await Promise.all([
    searchParams,
    listFixtureRows(db, scope),
    listSpaces(db, scope),
    getFixtureKinds(db, scope),
    listSystemChoices(db, scope),
    listParts(db, scope),
  ]);
  const canEdit = roleAtLeast(user.role, "member");
  const places = flattenTree(buildTree(spaceRows));
  const space = places.find((p) => p.id === q.space);
  const look = LOOKS.find((l) => l.value === q.look);
  const kind = kinds.find((k) => k === q.kind);
  const system = systems.find((s) => s.id === q.system);
  const missing = q.missing === "1";
  const shown = rows.filter(
    (f) =>
      (!space || f.spaceId === space.id) &&
      (!look || isLook(look.value, f)) &&
      (!kind || kindKey(f.category) === kindKey(kind)) &&
      (!system || f.systemId === system.id) &&
      (!missing || f.takes.length === 0 || !f.category),
  );
  const filtered = Boolean(space || look || kind || system || missing);
  const groups = [
    { key: "", label: "Whole House" },
    ...places.map((p) => ({ key: p.id, label: p.label })),
  ]
    .map((g) => ({
      ...g,
      items: shown.filter((f) => (f.spaceId ?? "") === g.key),
    }))
    .filter((g) => g.items.length);
  const ordered = groups.flatMap((g) => g.items);
  const without = new URLSearchParams(
    Object.entries(q).filter(([k, v]) => k !== "missing" && Boolean(v)),
  );
  if (!missing) without.set("missing", "1");

  return (
    <>
      <HouseHeader current="fixtures" canEdit={canEdit && rows.length > 0} />
      {rows.length === 0 ? (
        <EmptyState
          action={
            canEdit ? (
              <LinkButton href="/fixtures/new" variant="primary">
                Add Fixture
              </LinkButton>
            ) : null
          }
        >
          No fixtures yet
        </EmptyState>
      ) : (
        <>
          <div className="mb-1 flex flex-wrap gap-2">
            <FilterSelect
              param="space"
              label="Place"
              all="All Places"
              value={space?.id ?? ""}
              options={places
                .filter((p) => rows.some((f) => f.spaceId === p.id))
                .map((p) => ({ value: p.id, label: p.label }))}
            />
            <FilterSelect
              param={look ? "look" : "kind"}
              label="Kind"
              all="All Kinds"
              value={look?.value ?? kind ?? ""}
              options={
                look ? LOOKS : kinds.map((k) => ({ value: k, label: k }))
              }
            />
            <FilterSelect
              param="system"
              label="System"
              all="All Systems"
              value={system?.id ?? ""}
              options={systems.map((s) => ({ value: s.id, label: s.name }))}
            />
            <Link
              href={`/fixtures${without.size ? `?${without}` : ""}`}
              aria-current={missing ? "true" : undefined}
              className={buttonClass(
                "secondary",
                missing ? "border-accent bg-accent-soft text-accent" : "",
              )}
            >
              Missing Details
            </Link>
          </div>

          {/* Phone: grouped by place. */}
          <div className="md:hidden">
            {groups.map((g) => (
              <section key={g.key} className="mt-3">
                <h2 className="mb-1.5 wrap-anywhere text-[15px] font-semibold text-ink">
                  {g.label}
                </h2>
                <List>
                  {g.items.map((f) => (
                    <Row
                      key={f.id}
                      href={`/fixtures/${f.id}`}
                      title={f.name}
                      detail={f.category || undefined}
                      {...takesOf(f)}
                    />
                  ))}
                </List>
              </section>
            ))}
          </div>

          <Card className="mt-3 hidden overflow-x-auto md:block">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-line text-[13px] text-ink-3">
                  {[
                    "Fixture",
                    "Place",
                    "Kind",
                    "System",
                    "Takes",
                    "Last Work",
                    "Guide",
                  ].map((h) => (
                    <th key={h} scope="col" className="px-3 py-2 font-medium">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {ordered.map((f) => (
                  <TableRow key={f.id} f={f} canEdit={canEdit} />
                ))}
                {canEdit ? (
                  <QuickAddRow
                    // A new filter starts the row on that place.
                    key={space?.id ?? ""}
                    places={places}
                    kinds={kinds}
                    systems={systems.map((s) => ({ id: s.id, label: s.name }))}
                    parts={parts.map(({ part }) => ({
                      id: part.id,
                      label: part.name,
                    }))}
                    spaceId={space?.id}
                  />
                ) : null}
              </tbody>
            </table>
          </Card>

          {shown.length === 0 ? (
            <p className="mt-4 text-sm text-ink-3">
              {missing && !space && !look && !kind && !system
                ? "Every fixture has its details"
                : "No fixtures match"}
              {filtered ? (
                <>
                  {" · "}
                  <Link
                    href="/fixtures"
                    className="inline-flex min-h-11 items-center font-medium text-accent"
                  >
                    Show All
                  </Link>
                </>
              ) : null}
            </p>
          ) : null}
        </>
      )}
    </>
  );
}

function TableRow({ f, canEdit }: { f: FixtureRow; canEdit: boolean }) {
  const { value, note } = takesOf(f);
  const cell = "px-3 py-2 align-middle wrap-anywhere text-ink-2";
  return (
    <tr className="hover:bg-sunk">
      <th scope="row" className="min-w-36 px-3 py-0 align-middle font-medium">
        <Link
          href={`/fixtures/${f.id}`}
          className="flex min-h-11 items-center wrap-anywhere text-ink hover:underline"
        >
          {f.name}
        </Link>
      </th>
      <td className={`${cell} min-w-28`}>{f.spaceName ?? "Whole House"}</td>
      <td className={`${cell} min-w-24`}>
        {f.category || <span className="text-ink-3">—</span>}
      </td>
      <td className={`${cell} min-w-24`}>
        {f.systemName ?? <span className="text-ink-3">—</span>}
      </td>
      <td className={`${cell} min-w-32`}>
        {value ? (
          [value, note].filter(Boolean).join(" · ")
        ) : canEdit ? (
          <Link
            href={`/use?fixture=${f.id}`}
            className="inline-flex min-h-11 items-center font-medium text-accent"
          >
            Add Part
          </Link>
        ) : (
          <span className="text-ink-3">—</span>
        )}
      </td>
      <td className="px-3 py-2 align-middle whitespace-nowrap text-ink-2">
        {f.lastDone ? (
          formatDay(f.lastDone)
        ) : (
          <span className="text-ink-3">—</span>
        )}
      </td>
      <td className="px-3 py-2 align-middle">
        {f.inGuide ? <Pill tone="ok">Shown</Pill> : null}
      </td>
    </tr>
  );
}
