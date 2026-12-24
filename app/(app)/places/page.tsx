import Link from "next/link";
import { HouseHeader } from "@/components/HouseHeader";
import { LinkButton } from "@/components/ui/Button";
import { Card, EmptyState } from "@/components/ui/Card";
import { Icon } from "@/components/ui/icons";
import { roleAtLeast } from "@/lib/core/types";
import { db } from "@/lib/db";
import {
  buildTree,
  listSpaces,
  placeCounts,
  type SpaceNode,
} from "@/lib/places/places";
import { viewer } from "@/lib/web/context";

export const metadata = { title: "Places" };

type Counts = Awaited<ReturnType<typeof placeCounts>>;

function countLabel(n: { fixtures: number } | undefined) {
  if (!n?.fixtures) return "";
  return `${n.fixtures} ${n.fixtures === 1 ? "fixture" : "fixtures"}`;
}

function Branch({ nodes, counts }: { nodes: SpaceNode[]; counts: Counts }) {
  return (
    <ul className="divide-y divide-line">
      {nodes.map((n) => (
        <li key={n.id}>
          <Link
            href={`/places/${n.id}`}
            className="flex min-h-12 items-center gap-3 py-2 pr-3 hover:bg-sunk"
            // Stops at four levels in, so a deep name still has room on a phone.
            style={{ paddingLeft: `${0.75 + Math.min(n.depth, 4) * 1.25}rem` }}
          >
            <span
              className={`min-w-0 flex-1 wrap-anywhere text-[15px] ${n.depth === 0 ? "font-semibold" : ""}`}
            >
              {n.name}
            </span>
            <span className="shrink-0 text-[13px] text-ink-3">
              {countLabel(counts.get(n.id))}
            </span>
            <Icon name="chevron" className="h-4 w-4 shrink-0 text-ink-3" />
          </Link>
          {n.children.length ? (
            <div className="border-t border-line">
              <Branch nodes={n.children} counts={counts} />
            </div>
          ) : null}
        </li>
      ))}
    </ul>
  );
}

export default async function PlacesPage() {
  const { scope, user } = await viewer();
  const [spaces, counts] = await Promise.all([
    listSpaces(db, scope),
    placeCounts(db, scope),
  ]);
  const tree = buildTree(spaces);
  const canEdit = roleAtLeast(user.role, "member");
  return (
    <>
      <HouseHeader current="places" canEdit={canEdit && tree.length > 0} />
      {tree.length === 0 ? (
        <EmptyState
          action={
            canEdit ? (
              <LinkButton href="/places/new" variant="primary">
                Add Place
              </LinkButton>
            ) : null
          }
        >
          No places yet
        </EmptyState>
      ) : (
        <Card className="overflow-hidden">
          <Branch nodes={tree} counts={counts} />
        </Card>
      )}
    </>
  );
}
