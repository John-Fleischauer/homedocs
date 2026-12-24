import { FilterSelect } from "@/components/FilterSelect";
import { HouseHeader } from "@/components/HouseHeader";
import { LinkButton } from "@/components/ui/Button";
import { EmptyState, List, Row, Section } from "@/components/ui/Card";
import { roleAtLeast } from "@/lib/core/types";
import { db } from "@/lib/db";
import { listPartRows } from "@/lib/parts/list";
import {
  CATEGORIES,
  isCategory,
  summarize,
  TEMPLATES,
  type Category,
} from "@/lib/parts/templates";
import { viewer } from "@/lib/web/context";

export const metadata = { title: "Parts" };

/* A part's details for its row, less whatever its name already says ("A19 E26 2700K bulb"). */
function beyondName(
  name: string,
  category: Category,
  fields: Record<string, string>,
): string {
  // Whole words, so a count of "2" isn't hidden by the 2 in "CR2032".
  const said = ` ${name.toLowerCase().replace(/\s+/g, " ")} `;
  return summarize(category, fields)
    .split(" · ")
    .filter((piece) => piece && !said.includes(` ${piece.toLowerCase()} `))
    .join(" · ");
}

export default async function PartsPage({
  searchParams,
}: {
  searchParams: Promise<{ kind?: string }>;
}) {
  const { scope, user } = await viewer();
  const { kind: asked = "" } = await searchParams;
  const kind = isCategory(asked) ? asked : null;
  const rows = await listPartRows(db, scope);
  const canEdit = roleAtLeast(user.role, "member");
  const groups = CATEGORIES.map((c) => ({
    category: c,
    rows: rows.filter((r) => r.category === c),
  })).filter((g) => g.rows.length && (!kind || g.category === kind));
  return (
    <>
      <HouseHeader current="parts" canEdit={canEdit && rows.length > 0} />
      {rows.length ? (
        <div className="flex">
          {" "}
          <FilterSelect
            param="kind"
            label="Kind"
            all="All Kinds"
            value={kind ?? ""}
            options={CATEGORIES.map((c) => ({
              value: c,
              label: TEMPLATES[c].label,
            }))}
          />
        </div>
      ) : null}
      {groups.length === 0 ? (
        <div className="mt-3">
          <EmptyState
            action={
              canEdit ? (
                <LinkButton
                  href={kind ? `/parts/new?category=${kind}` : "/parts/new"}
                  variant="primary"
                >
                  Add Part
                </LinkButton>
              ) : null
            }
          >
            {kind
              ? `No ${TEMPLATES[kind].label.toLowerCase()} yet`
              : "No parts yet"}
          </EmptyState>
        </div>
      ) : (
        groups.map((g) => (
          <Section key={g.category} title={TEMPLATES[g.category].label}>
            <List>
              {g.rows.map((p) => (
                <Row
                  key={p.id}
                  href={`/parts/${p.id}`}
                  title={p.name}
                  detail={beyondName(p.name, g.category, p.fields) || undefined}
                  note={
                    p.usedIn.length === 0
                      ? "Not Used"
                      : p.usedIn.length === 1
                        ? p.usedIn[0]
                        : `${p.usedIn[0]} and ${p.usedIn.length - 1} more`
                  }
                />
              ))}
            </List>
          </Section>
        ))
      )}
    </>
  );
}
