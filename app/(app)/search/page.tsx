import { SearchBox } from "@/components/SearchBox";
import { EmptyState, List, Row } from "@/components/ui/Card";
import { db } from "@/lib/db";
import { KIND_PATH, search, type SearchKind } from "@/lib/search/search";
import { isCategory, TEMPLATES } from "@/lib/parts/templates";
import { SPACE_KINDS } from "@/lib/places/places";
import { STATUS_LABEL } from "@/lib/projects/projects";
import { viewer } from "@/lib/web/context";

export const metadata = { title: "Search" };

const KIND_LABEL: Record<SearchKind, string> = {
  place: "Place",
  system: "System",
  fixture: "Fixture",
  part: "Part",
  note: "Job Update",
  contact: "Contact",
  project: "Job",
  series: "Upkeep",
};

/* Search answers in the database's words; the page says them as the rest of the app does. */
function detailOf(kind: SearchKind, detail: string): string {
  if (kind === "place")
    return SPACE_KINDS.find((k) => k.value === detail)?.label ?? detail;
  if (kind === "part")
    return isCategory(detail) ? TEMPLATES[detail].label : detail;
  if (kind === "project")
    return detail in STATUS_LABEL
      ? STATUS_LABEL[detail as keyof typeof STATUS_LABEL]
      : detail;
  return detail;
}

export default async function SearchPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const { scope } = await viewer();
  const q = ((await searchParams).q ?? "").slice(0, 200);
  const hits = q.trim() ? await search(db, scope, q) : [];

  return (
    <>
      <h1 className="sr-only">Search</h1>
      <SearchBox defaultValue={q} focus={!q} />
      <div className="mt-4">
        {q.trim() === "" ? null : hits.length === 0 ? (
          <EmptyState>Nothing matches “{q}”</EmptyState>
        ) : (
          <List>
            {hits.map((hit) => (
              <Row
                key={`${hit.kind}-${hit.id}`}
                href={`${KIND_PATH[hit.kind]}/${hit.id}`}
                title={hit.title}
                detail={detailOf(hit.kind, hit.detail) || undefined}
                note={KIND_LABEL[hit.kind]}
              />
            ))}
          </List>
        )}
      </div>
    </>
  );
}
