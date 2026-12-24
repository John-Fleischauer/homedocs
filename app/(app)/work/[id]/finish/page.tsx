import { CloseLink, PageHeader } from "@/components/ui/PageHeader";
import { requireRole } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { houseFacts } from "@/lib/projects/finish";
import { getProject } from "@/lib/projects/projects";
import { projectSpend } from "@/lib/projects/spend";
import { viewer } from "@/lib/web/context";
import { finishJobAction } from "../../actions";
import { FinishForm } from "./finish-form";

export const metadata = { title: "Finish Job" };

/* What the job changed about the house, asked while it is fresh. */
export default async function FinishPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireRole("member");
  const { id } = await params;
  const { scope } = await viewer();
  const job = await getProject(db, scope, id);
  const [facts, spend] = await Promise.all([
    houseFacts(db, scope, job),
    projectSpend(db, scope, id),
  ]);
  const cost = job.cost ?? (spend.total > 0 ? String(spend.total) : "");
  return (
    <>
      <PageHeader
        title={job.status === "done" ? job.title : `Finish ${job.title}`}
        actions={<CloseLink href={`/work/${id}`} />}
      />
      <FinishForm
        action={finishJobAction.bind(null, id)}
        done={job.status === "done"}
        facts={facts}
        fixtures={job.fixtures.map((f) => ({
          id: f.id,
          name: f.name,
          notes: f.notes,
        }))}
        initial={{
          doneOn: job.doneOn,
          cost: cost === "" ? "" : String(Number(cost)),
          nextTime: job.nextTime,
          remindAfter: job.remindAfter,
        }}
      />
    </>
  );
}
