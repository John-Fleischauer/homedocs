import { redirect } from "next/navigation";
import { PageHeader } from "@/components/ui/PageHeader";
import { requireRole } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { getProject } from "@/lib/projects/projects";
import { viewer } from "@/lib/web/context";
import { jobOptions } from "@/lib/web/job-options";
import { createUpdateAction } from "../actions";
import { UpdateForm } from "../update-form";

export const metadata = { title: "New Update" };

export default async function NewUpdatePage({
  searchParams,
}: {
  searchParams: Promise<{ job?: string }>;
}) {
  await requireRole("member");
  const { scope } = await viewer();
  const { job: jobId } = await searchParams;
  // An update is always on a job.
  if (!jobId) redirect("/work");
  const [job, options] = await Promise.all([
    getProject(db, scope, jobId),
    jobOptions(scope),
  ]);
  return (
    <>
      <PageHeader
        title="New Update"
        back={{ href: `/work/${jobId}`, label: job.title }}
      />
      <UpdateForm
        action={createUpdateAction}
        options={options}
        jobId={jobId}
        submit="Save"
      />
    </>
  );
}
