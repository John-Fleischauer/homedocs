import Link from "next/link";
import { PhotoUpload } from "@/components/PhotoUpload";
import { Photos } from "@/components/Photos";
import { recordSections } from "@/components/record-sections";
import { Sections, type SectionItem } from "@/components/Sections";
import { LinkButton } from "@/components/ui/Button";
import { AddChip, Card, Facts, List, Row, Section } from "@/components/ui/Card";
import { Icon } from "@/components/ui/icons";
import { EditLink, PageHeader } from "@/components/ui/PageHeader";
import { listContacts } from "@/lib/contacts/contacts";
import { roleAtLeast } from "@/lib/core/types";
import { db } from "@/lib/db";
import { listAttachments } from "@/lib/files/attachments";
import { listNotes } from "@/lib/notes/notes";
import { listParts, partUnits } from "@/lib/parts/parts";
import { buildTree, flattenTree, listSpaces } from "@/lib/places/places";
import { jobNeed } from "@/lib/projects/need";
import {
  getProject,
  PRIORITY_LABEL,
  STATUS_LABEL,
} from "@/lib/projects/projects";
import { getSeries } from "@/lib/projects/series";
import { projectSpend } from "@/lib/projects/spend";
import { editedBy } from "@/lib/web/attribution";
import { viewer } from "@/lib/web/context";
import { formatDay, formatDollars, formatMoney } from "@/lib/web/format";
import { removeAttachmentAction } from "@/lib/web/shared-actions";
import {
  addItemAction,
  addMaterialAction,
  addQuoteAction,
  applyJobNeedAction,
  copySeriesLineAction,
  makeSeriesAction,
  removeItemAction,
  removeMaterialAction,
  removeQuoteAction,
  sendLineToSeriesAction,
  setItemOneOffAction,
  setMaterialBoughtAction,
  setMaterialOneOffAction,
  setQuoteStatusAction,
  setStatusAction,
  toggleItemAction,
  updateMaterialAction,
  updateSeriesAction,
} from "../actions";
import { ApplyNeed } from "../apply-need";
import { Materials, SeriesBanner } from "../materials";
import {
  allChanges,
  itemChange,
  materialViews,
  missingMaterials,
  type ItemView,
  type MissingView,
} from "../series-view";
import { Checklist, QuoteButtons, QuoteForm, StatusSelect } from "./parts";
import { HowTo, LastTime, MakeUpkeep } from "./series-parts";

type Job = Awaited<ReturnType<typeof getProject>>;

const LINK = "py-3 wrap-anywhere text-accent";

/*
 * One page for every job. What it has is on it; what it could have is a row of
 * "+" chips at the end, so a bulb stays a few lines and a remodel has room for
 * its steps, quotes, materials and updates.
 */
export default async function JobPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { scope, user } = await viewer();
  const job = await getProject(db, scope, id);
  const canEdit = roleAtLeast(user.role, "member");
  const [updates, contacts, spaces, parts, series, spend, need, edited, extra] =
    await Promise.all([
      listNotes(db, scope, { projectId: id }),
      listContacts(db, scope),
      listSpaces(db, scope),
      listParts(db, scope),
      job.diff ? getSeries(db, scope, job.diff.seriesId) : null,
      projectSpend(db, scope, id),
      jobNeed(db, scope, job),
      editedBy(job),
      recordSections({ owner: { kind: "project", id }, kind: "tag", canEdit }),
    ]);
  const places = flattenTree(buildTree(spaces));
  const closed = job.status === "done" || job.status === "dropped";
  const quoteLabel = new Map(
    job.quotes.map(({ quote, contactName }) => [
      quote.id,
      contactName ?? (quote.amount ? formatMoney(quote.amount) : "a quote"),
    ]),
  );

  // How this round compares with the usual (open jobs only).
  const diff = job.diff;
  const seenAt = diff?.seriesUpdatedAt.toISOString() ?? "";
  const materials = materialViews(
    job.materials,
    diff?.materials,
    series?.materials,
  );
  const missing = missingMaterials(diff?.materials, series?.materials ?? []);
  const seriesItems = new Map(
    (series?.items ?? []).map(({ item }) => [item.id, item]),
  );
  const items: ItemView[] = job.items.map(({ item, spaceName }) => {
    const r = diff?.checklist.rows[item.id];
    return {
      id: item.id,
      text: item.text,
      done: item.done,
      spaceName,
      quoteLabel: item.quoteId ? (quoteLabel.get(item.quoteId) ?? null) : null,
      oneOff: item.oneOff,
      status: r?.status,
      change: itemChange(
        item.text,
        r?.status,
        r?.seriesRowId ? seriesItems.get(r.seriesRowId)?.text : undefined,
      ),
    };
  });
  const missingItems: MissingView[] = (diff?.checklist.missing ?? []).flatMap(
    (sid) => {
      const item = seriesItems.get(sid);
      return item
        ? [
            {
              id: sid,
              label: item.text,
              change: `Remove the step “${item.text}” from the usual`,
            },
          ]
        : [];
    },
  );
  const changes = allChanges(materials, missing, items, missingItems);
  const stats = closed
    ? []
    : [
        items.length
          ? {
              value: `${items.filter((i) => i.done).length} of ${items.length}`,
              label: "Steps",
            }
          : null,
        spend.spent
          ? { value: formatDollars(String(spend.spent)), label: "Spent" }
          : null,
        job.budget
          ? { value: formatDollars(job.budget), label: "Budget" }
          : null,
      ].filter((s) => s !== null);

  const sections: SectionItem[] = [
    {
      key: "steps",
      label: "Checklist",
      empty: items.length + missingItems.length === 0,
      node: (
        <Section title={closed ? "Steps" : "Next Steps"}>
          <Checklist
            items={items}
            missing={missingItems}
            toggle={toggleItemAction}
            remove={removeItemAction}
            add={addItemAction.bind(null, id)}
            places={places}
            quotes={[...quoteLabel].map(([qid, label]) => ({ id: qid, label }))}
            canEdit={canEdit}
            closed={closed}
            inSeries={Boolean(job.series)}
            setOneOff={setItemOneOffAction}
            {...(diff
              ? {
                  sendToSeries: sendLineToSeriesAction.bind(
                    null,
                    id,
                    "item",
                    seenAt,
                  ),
                  copyHere: copySeriesLineAction.bind(null, id, "item"),
                  dropFromSeries: sendLineToSeriesAction.bind(
                    null,
                    id,
                    "item",
                    seenAt,
                  ),
                }
              : {})}
          />
        </Section>
      ),
    },
    {
      key: "quotes",
      label: "Quote",
      empty: job.quotes.length === 0,
      node: (
        <Section title="Quotes">
          <div className="flex flex-col gap-3">
            {job.quotes.length ? (
              <Card className="overflow-hidden">
                <ul className="divide-y divide-line">
                  {job.quotes.map((q) => (
                    <QuoteRow key={q.quote.id} row={q} canEdit={canEdit} />
                  ))}
                </ul>
              </Card>
            ) : null}
            {canEdit ? (
              <QuoteForm
                add={addQuoteAction.bind(null, id)}
                startOpen={job.quotes.length === 0}
                contacts={contacts.map((p) => ({
                  id: p.id,
                  label: p.company ? `${p.name} (${p.company})` : p.name,
                }))}
              />
            ) : null}
          </div>
        </Section>
      ),
    },
    {
      key: "materials",
      label: "Part or Material",
      empty: materials.length + missing.length === 0,
      node: (
        <Section title="Materials">
          <Materials
            rows={materials}
            missing={missing}
            parts={parts.map(({ part }) => ({
              id: part.id,
              name: part.name,
              units: partUnits(part),
            }))}
            places={places}
            canEdit={canEdit}
            onJob
            round={Boolean(job.series)}
            startOpen={materials.length + missing.length === 0}
            add={addMaterialAction.bind(null, "project", id)}
            update={updateMaterialAction}
            remove={removeMaterialAction}
            closed={closed}
            setBought={setMaterialBoughtAction}
            setOneOff={setMaterialOneOffAction}
            {...(diff
              ? {
                  sendToSeries: sendLineToSeriesAction.bind(
                    null,
                    id,
                    "material",
                    seenAt,
                  ),
                  copyHere: copySeriesLineAction.bind(null, id, "material"),
                  dropFromSeries: sendLineToSeriesAction.bind(
                    null,
                    id,
                    "material",
                    seenAt,
                  ),
                }
              : {})}
          />
        </Section>
      ),
    },
    {
      key: "updates",
      label: "Update",
      empty: updates.length === 0,
      chip: <AddChip href={`/work/updates/new?job=${id}`}>Update</AddChip>,
      node: (
        <Section
          title="Updates"
          action={
            canEdit ? (
              <Link href={`/work/updates/new?job=${id}`}>Add</Link>
            ) : null
          }
        >
          <List>
            {updates.map(({ note, contactName }) => (
              <Row
                key={note.id}
                href={`/work/updates/${note.id}`}
                title={note.title}
                detail={[contactName, note.nextTime || note.body.slice(0, 160)]
                  .filter(Boolean)
                  .join(" · ")}
                value={formatDay(note.happenedOn)}
                note={formatMoney(note.cost)}
              />
            ))}
          </List>
        </Section>
      ),
    },
    ...extra,
  ];
  if (canEdit && !job.series)
    sections.push({
      key: "again",
      label: "Do This Again",
      empty: true,
      node: null,
      chip: <MakeUpkeep make={makeSeriesAction.bind(null, id)} />,
    });
  // A finished bulb doesn't need asking about quotes and steps.
  const offered = closed
    ? sections.filter((s) => !s.empty || !["steps", "quotes"].includes(s.key))
    : sections;

  return (
    <>
      <PageHeader
        title={job.title}
        back={
          job.status === "done"
            ? { href: "/work?show=done", label: "Work" }
            : { href: "/work", label: "Work" }
        }
        actions={
          canEdit ? (
            <>
              <EditLink href={`/work/${id}/edit`} />
              {closed ? null : (
                <LinkButton href={`/work/${id}/finish`} variant="primary">
                  <Icon name="check" className="h-4 w-4 shrink-0" />
                  Finish
                </LinkButton>
              )}
            </>
          ) : null
        }
      />

      {stats.length ? (
        <Card className="mb-3 px-3 py-2.5">
          <dl className="flex flex-wrap gap-x-6 gap-y-2">
            {stats.map((s) => (
              <div
                key={s.label}
                className="flex min-w-20 flex-1 flex-col-reverse"
              >
                <dt className="text-[13px] text-ink-3">{s.label}</dt>
                <dd className="wrap-anywhere text-xl font-semibold text-ink tabular-nums">
                  {s.value}
                </dd>
              </div>
            ))}
          </dl>
        </Card>
      ) : null}

      <JobFacts job={job} canEdit={canEdit} closed={closed} />

      <LastTime
        lessons={closed ? [] : job.lessons}
        seenAt={job.series?.updatedAt.toISOString() ?? ""}
        canEdit={canEdit}
        howTo={job.series?.howTo ?? ""}
      />

      {job.nextTime ? (
        <div className="mt-3 rounded-card bg-warn-soft px-3 py-2.5 text-warn">
          <p className="whitespace-pre-wrap wrap-anywhere text-sm">
            <span className="font-semibold">Next Time:</span> {job.nextTime}
          </p>
          {need ? (
            need.saved ? (
              <p className="mt-1 text-[13px]">
                Saved: {need.owner} needs {need.amount} {need.unit}
              </p>
            ) : canEdit ? (
              <ApplyNeed
                action={applyJobNeedAction.bind(null, id)}
                need={need.amount}
                unit={need.unit}
              />
            ) : null
          ) : null}
        </div>
      ) : null}

      {job.summary ? (
        <p className="mt-3 whitespace-pre-wrap wrap-anywhere text-[15px] text-ink-2">
          {job.summary}
        </p>
      ) : null}

      {job.houseChanges.length ? (
        <Section title="Changed in the House">
          <List>
            {job.houseChanges.map((c, i) => (
              <Row
                key={i}
                title={c.what}
                detail={c.was ? `Was ${c.was}` : "New"}
                value={c.now}
              />
            ))}
          </List>
        </Section>
      ) : null}

      {job.series ? (
        <>
          <SeriesBanner
            changes={changes}
            canEdit={canEdit}
            sendAll={updateSeriesAction.bind(null, id, "all", seenAt)}
          />
          <HowTo
            seriesId={job.series.id}
            text={job.series.howTo}
            canEdit={canEdit}
          />
        </>
      ) : null}

      <Sections items={offered} canEdit={canEdit} />

      <p className="mt-8 text-xs text-ink-3">{edited}</p>
    </>
  );
}

function JobFacts({
  job,
  canEdit,
  closed,
}: {
  job: Job;
  canEdit: boolean;
  closed: boolean;
}) {
  // A fixture says its place, so the place alone would be the same thing twice.
  const covered = new Set(job.fixtures.map((f) => f.spaceId));
  const where = [
    ...job.fixtures.map((f) => ({
      href: `/fixtures/${f.id}`,
      label: f.spaceName ? `${f.name}, ${f.spaceName}` : f.name,
    })),
    ...job.places
      .filter((p) => !covered.has(p.id))
      .map((p) => ({ href: `/places/${p.id}`, label: p.name })),
  ];
  return (
    <Facts
      items={[
        {
          label: "Status",
          value: closed ? (
            job.status === "dropped" ? (
              "Dropped"
            ) : null
          ) : canEdit ? (
            <StatusSelect
              status={job.status}
              setStatus={setStatusAction.bind(null, job.id)}
            />
          ) : (
            STATUS_LABEL[job.status]
          ),
        },
        { label: "Finished", value: formatDay(job.doneOn) },
        {
          label: "Target",
          value: closed ? null : formatDay(job.targetDate),
        },
        {
          label: "Priority",
          value:
            closed || job.priority === "normal"
              ? null
              : PRIORITY_LABEL[job.priority],
        },
        {
          label: "Where",
          value: where.length ? (
            <span className="flex flex-col items-end gap-1">
              {where.map((w) => (
                <span key={w.href}>
                  <Link href={w.href} className={LINK}>
                    {w.label}
                  </Link>
                </span>
              ))}
            </span>
          ) : null,
        },
        {
          label: "Who",
          value: job.contact ? (
            <Link href={`/contacts/${job.contact.id}`} className={LINK}>
              {job.contact.name}
              {job.contact.company ? ` (${job.contact.company})` : ""}
            </Link>
          ) : job.status === "done" ? (
            "Us"
          ) : null,
        },
        { label: "Cost", value: formatMoney(job.cost) },
        {
          label: "Budget",
          value: closed && job.budget ? formatMoney(job.budget) : null,
        },
        {
          label: "Upkeep",
          value: job.series ? (
            <Link href={`/upkeep/${job.series.id}`} className={LINK}>
              {job.series.title}
            </Link>
          ) : null,
        },
        { label: "Reminder", value: formatDay(job.remindAfter) },
      ]}
    />
  );
}

const QUOTE = {
  pending: { label: "Waiting", tone: "text-ink-3" },
  accepted: { label: "Accepted", tone: "text-ok" },
  declined: { label: "Declined", tone: "text-ink-3" },
} as const;

/* One line until it is opened: who, how much, and whether it was taken. */
async function QuoteRow({
  row: { quote, contactName, contactCompany },
  canEdit,
}: {
  row: Job["quotes"][number];
  canEdit: boolean;
}) {
  const { scope } = await viewer();
  const files = await listAttachments(db, scope, {
    kind: "quote",
    id: quote.id,
  });
  const { label, tone } = QUOTE[quote.status];
  const name = contactName ?? "No Contact";
  return (
    <li>
      <details className="group">
        <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 px-3 py-2 hover:bg-sunk [&::-webkit-details-marker]:hidden">
          <span className="min-w-0 flex-1">
            <span className="block wrap-anywhere text-[15px] font-medium text-ink">
              {contactCompany || name}
            </span>
            <span className="block wrap-anywhere text-[13px] text-ink-3">
              {[
                contactCompany ? name : "",
                formatDay(quote.receivedOn),
                files.length
                  ? `${files.length} ${files.length === 1 ? "file" : "files"}`
                  : "",
              ]
                .filter(Boolean)
                .join(" · ")}
            </span>
          </span>
          <span className="max-w-[45%] shrink-0 text-right">
            <span className="block text-sm font-medium text-ink">
              {formatMoney(quote.amount) || "No Amount"}
            </span>
            <span className={`block text-[13px] ${tone}`}>{label}</span>
          </span>
          <Icon
            name="chevron"
            className="h-4 w-4 shrink-0 text-ink-3 transition-transform group-open:rotate-90"
          />
        </summary>
        <div className="flex flex-col gap-3 px-3 pt-1 pb-3">
          {quote.notes ? (
            <p className="whitespace-pre-wrap wrap-anywhere text-sm text-ink-2">
              {quote.notes}
            </p>
          ) : null}
          {quote.contactId ? (
            <Link
              href={`/contacts/${quote.contactId}`}
              className="inline-flex min-h-11 items-center self-start text-sm font-medium text-accent"
            >
              {name}
            </Link>
          ) : null}
          {files.length ? (
            <Photos
              items={files}
              remove={canEdit ? removeAttachmentAction : undefined}
            />
          ) : null}
          {canEdit ? (
            <>
              <PhotoUpload owner={`quote:${quote.id}`} label="Attach Quote" />
              <QuoteButtons
                status={quote.status}
                setStatus={setQuoteStatusAction.bind(null, quote.id)}
                remove={removeQuoteAction.bind(null, quote.id)}
              />
            </>
          ) : null}
        </div>
      </details>
    </li>
  );
}
