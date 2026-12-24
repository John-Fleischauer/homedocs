import { notFound } from "next/navigation";
import Link from "next/link";
import { recordSections } from "@/components/record-sections";
import { Sections } from "@/components/Sections";
import { Facts } from "@/components/ui/Card";
import { EditLink, PageHeader } from "@/components/ui/PageHeader";
import { roleAtLeast } from "@/lib/core/types";
import { db } from "@/lib/db";
import { listNotes, suggestedNeed } from "@/lib/notes/notes";
import { listUses } from "@/lib/parts/parts";
import { editedBy } from "@/lib/web/attribution";
import { viewer } from "@/lib/web/context";
import { formatDay, formatMoney, formatQty, plural } from "@/lib/web/format";
import { applyNeedAction } from "../actions";
import { ApplyNeed } from "../../apply-need";

export default async function UpdatePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { scope, user } = await viewer();
  const [row] = await listNotes(db, scope, { id });
  if (!row) notFound();
  const { note } = row;
  const canEdit = roleAtLeast(user.role, "member");
  const [edited, extra] = await Promise.all([
    editedBy(note),
    recordSections({ owner: { kind: "log", id }, canEdit }),
  ]);

  // The one-tap "amount needed" update, when this update's lesson has a number in it.
  const need = suggestedNeed(note);
  let applicable: { unit: string } | null = null;
  let remembered: string | null = null;
  if (need !== null && note.supplyId && (note.spaceId || note.fixtureId)) {
    const uses = await listUses(
      db,
      scope,
      note.fixtureId
        ? { fixtureId: note.fixtureId }
        : { spaceId: note.spaceId! },
    );
    const use = uses.find((u) => u.part.id === note.supplyId);
    const unit = plural(use?.unit || note.unit || "");
    if (use && Number(use.quantityNeeded ?? NaN) === need)
      remembered = `${use.owner.name} needs ${need} ${unit}`;
    else if (use && canEdit) applicable = { unit };
  }

  const link = (href: string, label: string) => (
    <Link href={href} className="py-3 wrap-anywhere text-accent">
      {label}
    </Link>
  );

  return (
    <>
      <PageHeader
        title={note.title}
        subtitle={formatDay(note.happenedOn)}
        back={{
          href: `/work/${note.projectId}`,
          label: row.projectTitle,
        }}
        actions={
          canEdit ? <EditLink href={`/work/updates/${id}/edit`} /> : null
        }
      />

      <Facts
        items={[
          { label: "Cost", value: formatMoney(note.cost) },
          {
            label: "Who",
            value:
              row.contactName && note.contactId
                ? link(`/contacts/${note.contactId}`, row.contactName)
                : null,
          },
          {
            label: "Place",
            value:
              row.spaceName && note.spaceId
                ? link(`/places/${note.spaceId}`, row.spaceName)
                : null,
          },
          {
            label: "Fixture",
            value:
              row.fixtureName && note.fixtureId
                ? link(`/fixtures/${note.fixtureId}`, row.fixtureName)
                : null,
          },
          {
            label: "Part",
            value:
              row.supplyName && note.supplyId
                ? link(`/parts/${note.supplyId}`, row.supplyName)
                : null,
          },
          { label: "Amount", value: formatQty(note.quantity, note.unit) },
          { label: "Reminder", value: formatDay(note.remindAfter) },
        ]}
      />

      {note.nextTime ? (
        <div className="mt-3 rounded-card bg-warn-soft px-3 py-2.5 text-warn">
          <p className="whitespace-pre-wrap wrap-anywhere text-sm">
            <span className="font-semibold">Next Time:</span> {note.nextTime}
          </p>
          {applicable && need !== null ? (
            <ApplyNeed
              action={applyNeedAction.bind(null, id)}
              need={need}
              unit={applicable.unit}
            />
          ) : null}
          {remembered ? (
            <p className="mt-1 text-[13px]">Saved: {remembered}</p>
          ) : null}
        </div>
      ) : null}

      {note.body ? (
        <p className="mt-3 whitespace-pre-wrap wrap-anywhere text-[15px] text-ink-2">
          {note.body}
        </p>
      ) : null}

      <Sections items={extra} canEdit={canEdit} />

      <p className="mt-8 text-xs text-ink-3">{edited}</p>
    </>
  );
}
