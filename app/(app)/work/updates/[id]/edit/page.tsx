import { DeleteButton } from "@/components/DeleteButton";
import { PageHeader } from "@/components/ui/PageHeader";
import { requireRole } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { getNote } from "@/lib/notes/notes";
import { viewer } from "@/lib/web/context";
import { jobOptions } from "@/lib/web/job-options";
import { deleteUpdateAction, saveUpdateAction } from "../../actions";
import { UpdateForm } from "../../update-form";

export const metadata = { title: "Edit Update" };

export default async function EditUpdatePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireRole("member");
  const { id } = await params;
  const { scope } = await viewer();
  const [note, options] = await Promise.all([
    getNote(db, scope, id),
    jobOptions(scope),
  ]);
  return (
    <>
      <PageHeader
        title="Edit Update"
        back={{ href: `/work/updates/${id}`, label: note.title }}
      />
      <UpdateForm
        action={saveUpdateAction.bind(null, id)}
        options={options}
        initial={{ ...note, updatedAt: note.updatedAt.toISOString() }}
        submit="Save"
      />
      <div className="mt-6 flex justify-end border-t border-line pt-3">
        <DeleteButton
          compact
          action={deleteUpdateAction.bind(null, id)}
          what="this update"
        />
      </div>
    </>
  );
}
