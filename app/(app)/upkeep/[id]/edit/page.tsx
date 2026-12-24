import { DeleteButton } from "@/components/DeleteButton";
import { PageHeader } from "@/components/ui/PageHeader";
import { requireRole } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { getSeries } from "@/lib/projects/series";
import { viewer } from "@/lib/web/context";
import { jobOptions } from "@/lib/web/job-options";
import { deleteSeriesAction, saveSeriesAction } from "../../actions";
import { UpkeepForm } from "../../upkeep-form";

export const metadata = { title: "Edit Upkeep" };

export default async function EditUpkeepPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireRole("member");
  const { id } = await params;
  const { scope } = await viewer();
  const [upkeep, options] = await Promise.all([
    getSeries(db, scope, id),
    jobOptions(scope),
  ]);
  return (
    <>
      <PageHeader
        title="Edit Upkeep"
        back={{ href: `/upkeep/${id}`, label: upkeep.title }}
      />
      <UpkeepForm
        action={saveSeriesAction.bind(null, id)}
        options={options}
        initial={{
          title: upkeep.title,
          howTo: upkeep.howTo,
          contactId: upkeep.contactId,
          fixtureId: upkeep.fixture?.id ?? null,
          spaceIds: upkeep.places.map((p) => p.id),
          season: upkeep.season,
          everyCount: upkeep.everyCount,
          everyUnit: upkeep.everyUnit,
          remind: upkeep.remind,
          remindDays: upkeep.remindDays,
          updatedAt: upkeep.updatedAt.toISOString(),
        }}
        submit="Save"
      />
      <div className="mt-6 flex items-center justify-between gap-3 border-t border-line pt-3">
        <p className="text-sm text-ink-3">Its past jobs stay</p>
        <DeleteButton
          compact
          action={deleteSeriesAction.bind(null, id)}
          what={`“${upkeep.title}”`}
        />
      </div>
    </>
  );
}
