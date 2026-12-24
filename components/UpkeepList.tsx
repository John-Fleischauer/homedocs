import { localDay, formatDay } from "@/lib/web/format";
import { dueLabel, rhythmLabel, type UpkeepRow } from "@/lib/projects/upkeep";
import { takesLabel } from "@/lib/projects/jobs";
import { List, Row } from "./ui/Card";

const where = (u: UpkeepRow) =>
  u.fixtureName ? [u.fixtureName] : u.places.slice(0, 3);

/*
 * Upkeep as rows. The right side is when: due, or when it was last done. A row
 * with no reminder still says it is due, because the person came to look.
 */
export function UpkeepList({
  rows,
  here = false,
}: {
  rows: UpkeepRow[];
  /** On its own fixture's or place's page, where it is goes without saying. */
  here?: boolean;
}) {
  const today = localDay();
  return (
    <List>
      {rows.map((u) => {
        const last = u.lastDone ? `Last ${formatDay(u.lastDone)}` : "";
        return (
          <Row
            key={u.id}
            href={`/upkeep/${u.id}`}
            title={u.title}
            detail={[
              here ? "" : where(u).join(", "),
              rhythmLabel(u),
              takesLabel(u.takes.slice(0, 2)),
            ]
              .filter(Boolean)
              .join(" · ")}
            value={
              u.openRoundId
                ? "In Progress"
                : dueLabel(u, u.due, today) || last || "Not Done Yet"
            }
            note={u.due || u.openRoundId ? last : ""}
          />
        );
      })}
    </List>
  );
}
