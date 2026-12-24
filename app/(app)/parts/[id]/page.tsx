import Link from "next/link";
import { Lessons } from "@/components/Lessons";
import { FormulaTable } from "@/components/FormulaTable";
import { History, HISTORY_SHOWN } from "@/components/JobList";
import { recordSections } from "@/components/record-sections";
import { Sections } from "@/components/Sections";
import { StoreList } from "@/components/StoreList";
import { Card, Facts, List, Row, Section } from "@/components/ui/Card";
import { EditLink, PageHeader } from "@/components/ui/PageHeader";
import { roleAtLeast } from "@/lib/core/types";
import { db } from "@/lib/db";
import { parseFormula } from "@/lib/parts/formula";
import { getPart, listUses, partUnits } from "@/lib/parts/parts";
import { fieldGroups, TEMPLATES } from "@/lib/parts/templates";
import { listJobs } from "@/lib/projects/jobs";
import { lessonsAbout } from "@/lib/projects/lessons";
import { editedBy } from "@/lib/web/attribution";
import { viewer } from "@/lib/web/context";
import { formatQty } from "@/lib/web/format";

export default async function PartPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { scope, user } = await viewer();
  const part = await getPart(db, scope, id);
  const canEdit = roleAtLeast(user.role, "member");
  const [uses, jobs, tips, edited, extra] = await Promise.all([
    listUses(db, scope, { supplyId: id }),
    listJobs(db, scope, {
      supplyId: id,
      show: "done",
      limit: HISTORY_SHOWN + 1,
    }),
    lessonsAbout(db, scope, { supplyId: id }),
    editedBy(part),
    recordSections({
      owner: { kind: "supply", id },
      canEdit,
      photoLabel: part.category === "paint" ? "Photo of Label" : "Photo",
    }),
  ]);
  const template = TEMPLATES[part.category];
  const formula =
    part.category === "paint" && part.fields.formula
      ? parseFormula(part.fields.formula)
      : null;
  const units = partUnits(part);
  /*
   * The groups as label/value rows. "Sold By" goes beside the container size
   * (paint's Can), or in the first group when there's no size; only groups with
   * something in them are shown, and a formula shown as a table isn't repeated.
   */
  const all = fieldGroups(part.category);
  const sizeAt = Math.max(
    0,
    all.findIndex((g) => g.fields.some((f) => f.key === "size")),
  );
  const groups = all
    .map((g, i) => ({
      title: g.title,
      facts: [
        ...g.fields
          .filter(
            (f) => part.fields[f.key] && !(formula && f.key === "formula"),
          )
          .map((f) => ({
            label: f.label,
            value: f.multiline ? (
              <span className="whitespace-pre-line">{part.fields[f.key]}</span>
            ) : (
              part.fields[f.key]
            ),
          })),
        ...(i === sizeAt && units.length > 1
          ? [{ label: "Sold By", value: units.join(", ") }]
          : []),
      ],
    }))
    .filter((g) => g.facts.length);

  return (
    <>
      <PageHeader
        title={part.name}
        subtitle={template.label}
        back={{ href: "/parts", label: "House" }}
        actions={canEdit ? <EditLink href={`/parts/${id}/edit`} /> : null}
      />

      <Lessons rows={tips} />

      {uses.length ? (
        <Section title="Used In">
          <List>
            {uses.map((u) => (
              <Row
                key={u.id}
                href={
                  canEdit
                    ? `/use/${u.id}`
                    : u.owner.kind === "fixture"
                      ? `/fixtures/${u.owner.id}`
                      : `/places/${u.owner.id}`
                }
                title={u.owner.name}
                detail={[
                  u.owner.path,
                  [u.surface, u.finish].filter(Boolean).join(", "),
                ]
                  .filter(Boolean)
                  .join(" · ")}
                value={formatQty(u.quantity, u.unit)}
                note={
                  u.quantityNeeded
                    ? `Needs ${formatQty(u.quantityNeeded, u.unit)}`
                    : ""
                }
              />
            ))}
          </List>
        </Section>
      ) : null}

      {groups.map((g) => (
        <Section key={g.title} title={g.title}>
          <Facts items={g.facts} />
        </Section>
      ))}

      {formula ? (
        <Section title="Tint Formula">
          <FormulaTable formula={formula} />
        </Section>
      ) : null}

      <Section
        id="where-to-buy"
        title="Where to Buy"
        action={
          canEdit && part.stores.length === 0 ? (
            <Link href={`/parts/${id}/edit#stores`}>Add Store</Link>
          ) : null
        }
      >
        {part.stores.length ? <StoreList stores={part.stores} /> : null}
      </Section>

      {part.notes ? (
        <Section title="Notes">
          <Card className="px-4 py-3">
            <p className="whitespace-pre-wrap text-[15px] text-ink-2">
              {part.notes}
            </p>
          </Card>
        </Section>
      ) : null}

      <History jobs={jobs} more={`/work?show=done&part=${id}`} />

      <Sections canEdit={canEdit} items={extra} />

      <p className="mt-8 px-1 text-xs text-ink-3">{edited}</p>
    </>
  );
}
