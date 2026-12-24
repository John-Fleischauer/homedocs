import Link from "next/link";
import { History, HISTORY_SHOWN, OpenJobs } from "@/components/JobList";
import { Lessons } from "@/components/Lessons";
import { Photos } from "@/components/Photos";
import { recordSections } from "@/components/record-sections";
import { Sections } from "@/components/Sections";
import { UpkeepList } from "@/components/UpkeepList";
import { buttonClass, LinkButton } from "@/components/ui/Button";
import { AddChip, Card, Facts, Section } from "@/components/ui/Card";
import { Icon } from "@/components/ui/icons";
import { EditLink, PageHeader } from "@/components/ui/PageHeader";
import { roleAtLeast } from "@/lib/core/types";
import { db } from "@/lib/db";
import { listAttachments } from "@/lib/files/attachments";
import { getFixture } from "@/lib/fixtures/fixtures";
import { getPart, listUses, type UseView } from "@/lib/parts/parts";
import { storeName } from "@/lib/parts/retailers";
import { summarize, TEMPLATES } from "@/lib/parts/templates";
import { listJobs, type JobRow } from "@/lib/projects/jobs";
import { lessonsAbout } from "@/lib/projects/lessons";
import { listUpkeep, type UpkeepRow } from "@/lib/projects/upkeep";
import { editedBy } from "@/lib/web/attribution";
import { viewer } from "@/lib/web/context";
import { formatDay, formatQty } from "@/lib/web/format";
import { removeAttachmentAction } from "@/lib/web/shared-actions";

/*
 * A fixture: the answer first (what it takes, where to buy it, when it was last
 * replaced), then its facts, then its history.
 */
export default async function FixturePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { scope, user } = await viewer();
  const fixture = await getFixture(db, scope, id);
  const canEdit = roleAtLeast(user.role, "member");
  const [uses, upkeep, open, done, photos, tips, edited, extra] =
    await Promise.all([
      listUses(db, scope, { fixtureId: id }),
      listUpkeep(db, scope, { fixtureId: id }),
      listJobs(db, scope, { fixtureId: id, show: "open" }),
      listJobs(db, scope, {
        fixtureId: id,
        show: "done",
        limit: HISTORY_SHOWN + 1,
      }),
      listAttachments(db, scope, { kind: "fixture", id }),
      lessonsAbout(db, scope, { fixtureId: id }),
      editedBy(fixture),
      recordSections({
        owner: { kind: "fixture", id },
        canEdit,
        photos: false,
      }),
    ]);
  const place = fixture.path.at(-1);

  return (
    <>
      <PageHeader
        title={fixture.name}
        subtitle={fixture.category || undefined}
        back={
          place
            ? { href: `/places/${place.id}`, label: place.name }
            : { href: "/fixtures", label: "House" }
        }
        actions={canEdit ? <EditLink href={`/fixtures/${id}/edit`} /> : null}
      />

      <OpenJobs jobs={open} />
      <Lessons rows={tips} />

      {uses.length ? (
        <div className="mt-2 flex flex-col gap-2">
          {uses.map((u) => (
            <TakesCard
              key={u.id}
              use={u}
              fixtureId={id}
              upkeep={upkeep}
              done={done}
              canEdit={canEdit}
            />
          ))}
        </div>
      ) : null}

      {photos.length ? (
        <div className="mt-3">
          <Photos
            items={photos}
            hero
            remove={canEdit ? removeAttachmentAction : undefined}
          />
        </div>
      ) : null}

      {upkeep.length ? (
        <Section
          title="Upkeep"
          action={
            canEdit ? <Link href={`/upkeep/new?fixture=${id}`}>Add</Link> : null
          }
        >
          <UpkeepList rows={upkeep} here />
        </Section>
      ) : null}

      <Section
        title="Details"
        action={
          canEdit && uses.length ? (
            <Link href={`/use?fixture=${id}`}>Add Part</Link>
          ) : null
        }
      >
        <Facts
          items={[
            {
              label: "Place",
              value: place ? (
                <Link
                  href={`/places/${place.id}`}
                  className="py-3 wrap-anywhere text-accent"
                >
                  {fixture.path.map((p) => p.name).join(" › ")}
                </Link>
              ) : (
                "Whole House"
              ),
            },
            {
              label: "System",
              value: fixture.system ? (
                <Link
                  href={`/systems/${fixture.system.id}`}
                  className="py-3 wrap-anywhere text-accent"
                >
                  {fixture.system.name}
                </Link>
              ) : null,
            },
            {
              label: "House Guide",
              value: fixture.inGuide
                ? (fixture.guideNote && (
                    <span className="whitespace-pre-wrap font-normal">
                      {fixture.guideNote}
                    </span>
                  )) ||
                  "Shown"
                : null,
            },
          ]}
        />
        {fixture.notes ? (
          <Card className="mt-2 px-3 py-2.5">
            <p className="whitespace-pre-wrap wrap-anywhere text-[15px] text-ink-2">
              {fixture.notes}
            </p>
          </Card>
        ) : null}
      </Section>

      <History
        jobs={done}
        hide={{ fixture: fixture.name, place: place?.name }}
        more={`/work?show=done&fixture=${id}`}
      />

      <Sections
        canEdit={canEdit}
        items={[
          ...(uses.length
            ? []
            : [
                {
                  key: "part",
                  label: "What It Takes",
                  empty: true,
                  node: null,
                  chip: (
                    <AddChip href={`/use?fixture=${id}`}>What It Takes</AddChip>
                  ),
                },
              ]),
          ...(upkeep.length
            ? []
            : [
                {
                  key: "upkeep",
                  label: "Upkeep",
                  empty: true,
                  node: null,
                  chip: (
                    <AddChip href={`/upkeep/new?fixture=${id}`}>Upkeep</AddChip>
                  ),
                },
              ]),
          ...extra,
        ]}
      />

      <p className="mt-8 text-xs text-ink-3">{edited}</p>
    </>
  );
}

async function TakesCard({
  use,
  fixtureId,
  upkeep,
  done,
  canEdit,
}: {
  use: UseView;
  fixtureId: string;
  upkeep: UpkeepRow[];
  done: JobRow[];
  canEdit: boolean;
}) {
  const { scope } = await viewer();
  const part = await getPart(db, scope, use.part.id);
  const store = part.stores.find((s) => s.url);
  const specs = summarize(use.part.category, use.part.fields)
    .split(" · ")
    .filter((x) => x && !use.part.name.toLowerCase().includes(x.toLowerCase()))
    .join(" · ");
  const amount = use.quantityNeeded
    ? `Needs ${formatQty(use.quantityNeeded, use.unit)}`
    : formatQty(use.quantity, use.unit);
  const last = done.find((j) =>
    j.takes.some((t) => t.supplyId === use.part.id),
  )?.doneOn;
  /* The upkeep that replaces it, when there is one: that round is what "Replaced It" is. */
  const round = upkeep.find((u) =>
    u.takes.some((t) => t.supplyId === use.part.id),
  );
  return (
    <Card className="px-3 py-3">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <span className="text-[13px] text-ink-3">
          Takes
          {use.part.category === "other"
            ? ""
            : `, ${TEMPLATES[use.part.category].label}`}
        </span>
        <Link
          href={canEdit ? `/use/${use.id}` : `/parts/${use.part.id}`}
          className="-my-3 inline-flex min-h-11 items-center text-[13px] font-medium text-accent"
        >
          {canEdit ? "Change" : "Details"}
        </Link>
      </div>
      <Link
        href={`/parts/${use.part.id}`}
        className="-my-2 block py-2 wrap-anywhere text-[22px] leading-tight font-semibold text-ink hover:underline"
      >
        {use.part.name}
      </Link>
      <p className="mt-1 wrap-anywhere text-sm text-ink-2">
        {[
          amount,
          [use.surface, use.finish].filter(Boolean).join(", "),
          specs,
          last
            ? `Last replaced ${formatDay(last).replaceAll(" ", "\u00a0")}`
            : "",
        ]
          .filter(Boolean)
          .join(" · ")}
      </p>
      {store || canEdit ? (
        <div className="mt-3 flex flex-wrap gap-2">
          {store ? (
            <a
              href={store.url}
              target="_blank"
              rel="noreferrer"
              className={buttonClass("secondary", "min-w-0 flex-1 basis-32")}
            >
              {storeName(store) || "Store"}
              <Icon name="external" className="h-4 w-4 shrink-0" />
            </a>
          ) : null}
          {canEdit ? (
            <LinkButton
              href={
                round?.openRoundId
                  ? `/work/${round.openRoundId}/finish`
                  : round
                    ? `/work/new?upkeep=${round.id}&did=done`
                    : `/work/new?fixture=${fixtureId}&part=${use.part.id}&did=done`
              }
              variant="primary"
              className="min-w-0 flex-1 basis-32"
            >
              Replaced It
            </LinkButton>
          ) : null}
        </div>
      ) : null}
    </Card>
  );
}
