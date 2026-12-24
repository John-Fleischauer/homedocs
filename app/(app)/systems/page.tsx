import { HouseHeader } from "@/components/HouseHeader";
import { List, Row } from "@/components/ui/Card";
import { roleAtLeast } from "@/lib/core/types";
import { db } from "@/lib/db";
import { systemIcon } from "@/lib/systems/seeds";
import { listSystems } from "@/lib/systems/systems";
import { viewer } from "@/lib/web/context";

export const metadata = { title: "Systems" };

export default async function SystemsPage() {
  const { scope, user } = await viewer();
  const systems = await listSystems(db, scope);
  return (
    <>
      <HouseHeader
        current="systems"
        canEdit={roleAtLeast(user.role, "member")}
      />
      <List>
        {systems.map((s) => (
          <Row
            key={s.id}
            href={`/systems/${s.id}`}
            icon={systemIcon(s.icon)}
            title={s.name}
            note={
              s.fixtures
                ? `${s.fixtures} ${s.fixtures === 1 ? "fixture" : "fixtures"}`
                : undefined
            }
          />
        ))}
      </List>
    </>
  );
}
