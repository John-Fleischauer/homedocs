import { DeleteButton } from "@/components/DeleteButton";
import { PageHeader } from "@/components/ui/PageHeader";
import { requireRole } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { getProject } from "@/lib/projects/projects";
import { viewer } from "@/lib/web/context";
import { jobOptions } from "@/lib/web/job-options";
import { deleteProjectAction, updateProjectAction } from "../../actions";
import { JobForm } from "../../job-form";

export const metadata = { title: "Edit Job" };

export default async function EditJobPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireRole("member");
  const { id } = await params;
  const { scope } = await viewer();
  const [job, options] = await Promise.all([
    getProject(db, scope, id),
    jobOptions(scope),
  ]);
  return (
    <>
      <PageHeader
        title="Edit Job"
        back={{ href: `/work/${id}`, label: job.title }}
      />
      <JobForm
        action={updateProjectAction.bind(null, id)}
        options={options}
        initial={{
          title: job.title,
          status: job.status,
          priority: job.priority,
          targetDate: job.targetDate,
          doneOn: job.doneOn,
          cost: job.cost,
          budget: job.budget,
          summary: job.summary,
          nextTime: job.nextTime,
          remindAfter: job.remindAfter,
          contactId: job.contactId,
          spaceIds: job.places.map((p) => p.id),
          fixtureIds: job.fixtures.map((f) => f.id),
          updatedAt: job.updatedAt.toISOString(),
        }}
      />
      <div className="mt-6 flex justify-end border-t border-line pt-3">
        <DeleteButton
          compact
          action={deleteProjectAction.bind(null, id)}
          what={`“${job.title}”`}
        />
      </div>
    </>
  );
}
