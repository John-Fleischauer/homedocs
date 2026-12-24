import { PageHeader } from "@/components/ui/PageHeader";
import { requireRole } from "@/lib/auth/guards";
import { viewer } from "@/lib/web/context";
import { jobOptions } from "@/lib/web/job-options";
import { ownerFromParams } from "@/lib/web/owner";
import { createSeriesAction } from "../actions";
import { UpkeepForm } from "../upkeep-form";

export const metadata = { title: "New Upkeep" };

export default async function NewUpkeepPage({
  searchParams,
}: {
  searchParams: Promise<{ fixture?: string; space?: string }>;
}) {
  await requireRole("member");
  const { scope } = await viewer();
  const params = await searchParams;
  const [options, owner] = await Promise.all([
    jobOptions(scope),
    ownerFromParams(scope, params),
  ]);
  return (
    <>
      <PageHeader
        title="New Upkeep"
        back={
          owner
            ? { href: owner.href, label: owner.name }
            : { href: "/upkeep", label: "House" }
        }
      />
      <UpkeepForm
        action={createSeriesAction}
        options={options}
        initial={{
          fixtureId: owner?.kind === "fixture" ? owner.id : null,
          spaceIds: owner?.kind === "place" ? [owner.id] : [],
        }}
        submit="Add Upkeep"
      />
    </>
  );
}
