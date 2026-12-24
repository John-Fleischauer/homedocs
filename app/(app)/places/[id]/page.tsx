import Link from "next/link";
import { HomeboxHere } from "@/components/HomeboxHere";
import { History, HISTORY_SHOWN, OpenJobs } from "@/components/JobList";
import { Lessons } from "@/components/Lessons";
import { recordSections } from "@/components/record-sections";
import { Sections } from "@/components/Sections";
import { UpkeepList } from "@/components/UpkeepList";
import { UseList } from "@/components/UseList";
import { AddChip, List, Row, Section } from "@/components/ui/Card";
import { EditLink, PageHeader } from "@/components/ui/PageHeader";
import { roleAtLeast } from "@/lib/core/types";
import { db } from "@/lib/db";
import { listFixtureRows, takesOf } from "@/lib/fixtures/list";
import { listUses } from "@/lib/parts/parts";
import { getSpace } from "@/lib/places/places";
import { listJobs } from "@/lib/projects/jobs";
import { lessonsAbout } from "@/lib/projects/lessons";
import { listUpkeep } from "@/lib/projects/upkeep";
import { editedBy } from "@/lib/web/attribution";
import { viewer } from "@/lib/web/context";

/* A room: what is in it and what each thing takes, then what was done to it. */
export default async function PlacePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { scope, user } = await viewer();
  const place = await getSpace(db, scope, id);
  const canEdit = roleAtLeast(user.role, "member");
  const [fixtures, uses, upkeep, open, done, tips, edited, extra] =
    await Promise.all([
      listFixtureRows(db, scope, { spaceId: id }),
      listUses(db, scope, { spaceId: id }),
      listUpkeep(db, scope, { spaceId: id }),
      listJobs(db, scope, { spaceId: id, show: "open" }),
      listJobs(db, scope, {
        spaceId: id,
        show: "done",
        limit: HISTORY_SHOWN + 1,
      }),
      lessonsAbout(db, scope, { spaceId: id }),
      editedBy(place),
      recordSections({ owner: { kind: "space", id }, kind: "tag", canEdit }),
    ]);
  const parent = place.path.at(-1);
  const paintOnly = uses.every((u) => u.part.category === "paint");

  return (
    <>
      <PageHeader
        title={place.name}
        subtitle={
          place.path.length > 1
            ? place.path.map((p) => p.name).join(" › ")
            : undefined
        }
        back={
          parent
            ? { href: `/places/${parent.id}`, label: parent.name }
            : { href: "/places", label: "House" }
        }
        actions={canEdit ? <EditLink href={`/places/${id}/edit`} /> : null}
      />

      <OpenJobs jobs={open} />
      <Lessons rows={tips} />

      {place.notes ? (
        <p className="mt-3 whitespace-pre-wrap wrap-anywhere text-[15px] text-ink-2">
          {place.notes}
        </p>
      ) : null}

      {place.children.length ? (
        <Section
          title="Places Inside"
          action={
            canEdit ? <Link href={`/places/new?parent=${id}`}>Add</Link> : null
          }
        >
          <List>
            {place.children.map((c) => (
              <Row key={c.id} href={`/places/${c.id}`} title={c.name} />
            ))}
          </List>
        </Section>
      ) : null}

      {fixtures.length ? (
        <Section
          title="What’s Here"
          action={
            canEdit ? <Link href={`/fixtures/new?space=${id}`}>Add</Link> : null
          }
        >
          <List>
            {fixtures.map((f) => (
              <Row
                key={f.id}
                href={`/fixtures/${f.id}`}
                title={f.name}
                detail={f.category || undefined}
                {...takesOf(f)}
              />
            ))}
          </List>
        </Section>
      ) : null}

      {uses.length ? (
        <Section
          title={paintOnly ? "Paint" : "Parts"}
          action={canEdit ? <Link href={`/use?space=${id}`}>Add</Link> : null}
        >
          <UseList uses={uses} />
        </Section>
      ) : null}

      {upkeep.length ? (
        <Section
          title="Upkeep"
          action={
            canEdit ? <Link href={`/upkeep/new?space=${id}`}>Add</Link> : null
          }
        >
          <UpkeepList rows={upkeep} />
        </Section>
      ) : null}

      <History
        jobs={done}
        hide={{ place: place.name }}
        more={`/work?show=done&space=${id}`}
      />

      <HomeboxHere spaceId={id} placeName={place.name} canEdit={canEdit} />

      <Sections
        canEdit={canEdit}
        items={[
          ...[
            {
              key: "fixture",
              label: "Fixture",
              href: `/fixtures/new?space=${id}`,
              has: fixtures.length > 0,
            },
            {
              key: "part",
              label: "Paint or Part",
              href: `/use?space=${id}`,
              has: uses.length > 0,
            },
            {
              key: "upkeep",
              label: "Upkeep",
              href: `/upkeep/new?space=${id}`,
              has: upkeep.length > 0,
            },
            {
              key: "place",
              label: "Place Inside",
              href: `/places/new?parent=${id}`,
              has: place.children.length > 0,
            },
          ]
            .filter((x) => !x.has)
            .map((x) => ({
              key: x.key,
              label: x.label,
              empty: true,
              node: null,
              chip: <AddChip href={x.href}>{x.label}</AddChip>,
            })),
          ...extra,
        ]}
      />

      <p className="mt-8 text-xs text-ink-3">{edited}</p>
    </>
  );
}
