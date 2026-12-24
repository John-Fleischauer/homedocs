import { List, Row } from "./ui/Card";
import type { UseView } from "@/lib/parts/parts";
import { summarize, TEMPLATES } from "@/lib/parts/templates";
import { formatQty } from "@/lib/web/format";

/** What a part is used for on the left ("Walls, Eggshell"), which part on the right. */
export function UseList({ uses }: { uses: UseView[] }) {
  return (
    <List>
      {uses.map((u) => {
        const amount = u.quantityNeeded
          ? `Needs ${formatQty(u.quantityNeeded, u.unit)}`
          : formatQty(u.quantity, u.unit);
        const kind = TEMPLATES[u.part.category].label;
        const spec =
          u.part.category === "paint"
            ? u.part.fields.color_code
            : summarize(u.part.category, u.part.fields);
        return (
          <Row
            key={u.id}
            href={`/parts/${u.part.id}`}
            title={u.surface || kind}
            detail={[u.surface ? kind : "", u.finish, amount]
              .filter(Boolean)
              .join(" · ")}
            value={u.part.name}
            // A name made from its details already says them.
            note={spec && !u.part.name.includes(spec) ? spec : undefined}
          />
        );
      })}
    </List>
  );
}
