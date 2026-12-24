import { LinkButton } from "./ui/Button";
import { PageHeader, SearchLink } from "./ui/PageHeader";
import { Tabs } from "./ui/Tabs";

const TABS = [
  { key: "places", href: "/places", label: "Places" },
  { key: "systems", href: "/systems", label: "Systems" },
  { key: "fixtures", href: "/fixtures", label: "Fixtures" },
  { key: "parts", href: "/parts", label: "Parts" },
  { key: "upkeep", href: "/upkeep", label: "Upkeep" },
];

const ADD: Record<string, [href: string, label: string]> = {
  places: ["/places/new", "Add Place"],
  systems: ["/systems/new", "Add System"],
  fixtures: ["/fixtures/new", "Add Fixture"],
  parts: ["/parts/new", "Add Part"],
  upkeep: ["/upkeep/new", "Add Upkeep"],
};

/** The top of every House list: what is true of the house, five ways in. */
export function HouseHeader({
  current,
  canEdit,
}: {
  current: keyof typeof ADD;
  canEdit: boolean;
}) {
  const [href, label] = ADD[current]!;
  return (
    <>
      <PageHeader
        title="House"
        actions={
          <>
            <SearchLink />
            {canEdit ? <LinkButton href={href}>{label}</LinkButton> : null}
          </>
        }
      />
      <Tabs label="House" tabs={TABS} current={current} />
    </>
  );
}
