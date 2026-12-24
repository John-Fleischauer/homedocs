import { HouseHeader } from "@/components/HouseHeader";
import { UpkeepList } from "@/components/UpkeepList";
import { LinkButton } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/Card";
import { roleAtLeast } from "@/lib/core/types";
import { db } from "@/lib/db";
import { listUpkeep } from "@/lib/projects/upkeep";
import { viewer } from "@/lib/web/context";

export const metadata = { title: "Upkeep" };

/* What the house needs again and again, reminders or not. */
export default async function UpkeepPage() {
  const { scope, user } = await viewer();
  const rows = await listUpkeep(db, scope);
  const canEdit = roleAtLeast(user.role, "member");
  return (
    <>
      <HouseHeader current="upkeep" canEdit={canEdit && rows.length > 0} />
      {rows.length ? (
        <UpkeepList rows={rows} />
      ) : (
        <EmptyState
          action={
            canEdit ? (
              <LinkButton href="/upkeep/new" variant="primary">
                Add Upkeep
              </LinkButton>
            ) : null
          }
        >
          No upkeep yet
        </EmptyState>
      )}
    </>
  );
}
