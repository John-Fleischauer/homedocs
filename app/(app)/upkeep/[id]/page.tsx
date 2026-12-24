import Link from "next/link";
import { Lessons } from "@/components/Lessons";
import { Sections } from "@/components/Sections";
import { LinkButton } from "@/components/ui/Button";
import { Card, Facts, List, Row, Section } from "@/components/ui/Card";
import { EditLink, PageHeader } from "@/components/ui/PageHeader";
import { roleAtLeast } from "@/lib/core/types";
import { db } from "@/lib/db";
import { listParts, partUnits } from "@/lib/parts/parts";
import { buildTree, flattenTree, listSpaces } from "@/lib/places/places";
import { STATUS_LABEL } from "@/lib/projects/projects";
import { getSeries, seriesLessons } from "@/lib/projects/series";
import {
  dueLabel,
  nextDue,
  remindLabel,
  rhythmLabel,
} from "@/lib/projects/upkeep";
import { editedBy } from "@/lib/web/attribution";
import { viewer } from "@/lib/web/context";
import { formatDay, formatMoney, localDay } from "@/lib/web/format";
import {
  addMaterialAction,
  removeMaterialAction,
  updateMaterialAction,
} from "../../work/actions";
import { Checklist } from "../../work/[id]/parts";
import { Materials } from "../../work/materials";
import { amountOf, materialViews } from "../../work/series-view";
import { addSeriesItemAction, removeSeriesItemAction } from "../actions";

const LINK = "py-3 wrap-anywhere text-accent";

export default async function UpkeepItemPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { scope, user } = await viewer();
  const upkeep = await getSeries(db, scope, id);
  const [lessons, spaces, parts, edited] = await Promise.all([
    seriesLessons(db, scope, id),
    listSpaces(db, scope),
    listParts(db, scope),
    editedBy(upkeep),
  ]);
  const canEdit = roleAtLeast(user.role, "member");
  const places = flattenTree(buildTree(spaces));
  const lastDone =
    upkeep.projects
      .map((p) => p.doneOn)
      .filter((d) => d !== null)
      .sort()
      .at(-1) ?? null;
  const due = nextDue(upkeep, lastDone, localDay(upkeep.createdAt));
  const open = upkeep.projects.find(
    (p) => p.status !== "done" && p.status !== "dropped",
  );
  // A round that was dropped has no day it was done, so it goes by when it was added.
  const day = (p: (typeof upkeep.projects)[number]) =>
    p.doneOn ?? localDay(p.createdAt);
  const past = upkeep.projects
    .filter((p) => p !== open)
    .sort((a, b) => day(b).localeCompare(day(a)));
  const newest = past.find((p) => p.status === "done");
  // Only the newest round's: older ones either made it into How We Do It or didn't matter.
  const tips = lessons
    .filter((l) => l.jobId === newest?.id && !upkeep.howTo.includes(l.text))
    .slice(0, 3);

  return (
    <>
      <PageHeader
        title={upkeep.title}
        back={{ href: "/upkeep", label: "House" }}
        actions={canEdit ? <EditLink href={`/upkeep/${id}/edit`} /> : null}
      />

      {open ? (
        <OpenRound id={open.id} title={open.title} />
      ) : canEdit ? (
        <div className="mb-3 flex flex-wrap gap-2">
          <LinkButton
            href={`/work/new?upkeep=${id}&did=done`}
            variant="primary"
            className="min-w-0 flex-1 basis-32"
          >
            Did It
          </LinkButton>
          <LinkButton
            href={`/work/new?upkeep=${id}`}
            className="min-w-0 flex-1 basis-32"
          >
            Start Job
          </LinkButton>
        </div>
      ) : null}

      <Facts
        items={[
          {
            label: "Where",
            value:
              upkeep.fixture || upkeep.places.length ? (
                <span className="flex flex-col items-end gap-1">
                  {upkeep.fixture ? (
                    <span>
                      <Link
                        href={`/fixtures/${upkeep.fixture.id}`}
                        className={LINK}
                      >
                        {[upkeep.fixture.name, upkeep.fixture.spaceName]
                          .filter(Boolean)
                          .join(", ")}
                      </Link>
                    </span>
                  ) : null}
                  {upkeep.places.map((p) => (
                    <span key={p.id}>
                      <Link href={`/places/${p.id}`} className={LINK}>
                        {p.name}
                      </Link>
                    </span>
                  ))}
                </span>
              ) : (
                "Whole House"
              ),
          },
          { label: "Usually", value: rhythmLabel(upkeep) || "No Set Time" },
          { label: "Next", value: dueLabel(upkeep, due, localDay()) },
          {
            label: "Reminder",
            value: upkeep.remind === "never" ? null : remindLabel(upkeep),
          },
          { label: "Last Done", value: formatDay(lastDone) },
          {
            label: "Who",
            value: upkeep.contact ? (
              <Link href={`/contacts/${upkeep.contact.id}`} className={LINK}>
                {upkeep.contact.name}
              </Link>
            ) : null,
          },
        ]}
      />

      <Lessons rows={tips} />

      {upkeep.howTo ? (
        <Section title="How We Do It">
          <Card className="px-3 py-2.5">
            <p className="whitespace-pre-wrap wrap-anywhere text-[15px] text-ink-2">
              {upkeep.howTo}
            </p>
          </Card>
        </Section>
      ) : null}

      <Sections
        canEdit={canEdit}
        items={[
          {
            key: "materials",
            label: "What It Takes",
            empty: upkeep.materials.length === 0,
            node: (
              <Section title="What It Takes">
                <Materials
                  rows={materialViews(upkeep.materials)}
                  parts={parts.map(({ part }) => ({
                    id: part.id,
                    name: part.name,
                    units: partUnits(part),
                  }))}
                  places={places}
                  canEdit={canEdit}
                  onJob={false}
                  round={false}
                  startOpen={upkeep.materials.length === 0}
                  add={addMaterialAction.bind(null, "series", id)}
                  update={updateMaterialAction}
                  remove={removeMaterialAction}
                />
              </Section>
            ),
          },
          {
            key: "steps",
            label: "Checklist",
            empty: upkeep.items.length === 0,
            node: (
              <Section title="Steps">
                <Checklist
                  items={upkeep.items.map(({ item, spaceName }) => ({
                    id: item.id,
                    text: item.text,
                    done: false,
                    spaceName,
                    quoteLabel: null,
                    oneOff: false,
                  }))}
                  remove={removeSeriesItemAction}
                  add={addSeriesItemAction.bind(null, id)}
                  places={places}
                  quotes={[]}
                  canEdit={canEdit}
                />
              </Section>
            ),
          },
        ]}
      />

      {past.length ? (
        <Section title="History">
          <List>
            {past.map((p) => (
              <Row
                key={p.id}
                href={`/work/${p.id}`}
                title={p.title}
                detail={p.materials
                  .map((m) =>
                    [amountOf(m.quantity, m.unit), m.notes || m.name]
                      .filter(Boolean)
                      .join(" "),
                  )
                  .join(", ")}
                value={
                  p.cost
                    ? formatMoney(p.cost)
                    : p.doneOn
                      ? formatDay(p.doneOn)
                      : STATUS_LABEL[p.status]
                }
                note={p.cost ? formatDay(p.doneOn) : ""}
              />
            ))}
          </List>
        </Section>
      ) : null}

      <p className="mt-8 text-xs text-ink-3">{edited}</p>
    </>
  );
}

/* The round under way: carry on with it rather than start another. */
function OpenRound({ id, title }: { id: string; title: string }) {
  return (
    <LinkButton
      href={`/work/${id}`}
      variant="primary"
      className="mb-3 w-full wrap-anywhere"
    >
      Open {title}
    </LinkButton>
  );
}
