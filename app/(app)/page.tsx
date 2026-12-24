import Link from "next/link";
import { JobList } from "@/components/JobList";
import { SearchBox } from "@/components/SearchBox";
import { LinkButton } from "@/components/ui/Button";
import { Card, EmptyState, Section } from "@/components/ui/Card";
import { Icon, type IconName } from "@/components/ui/icons";
import { PageHeader } from "@/components/ui/PageHeader";
import { roleAtLeast } from "@/lib/core/types";
import { db } from "@/lib/db";
import { lookUpCounts } from "@/lib/fixtures/list";
import { listSpaces } from "@/lib/places/places";
import { listJobs, openGroup } from "@/lib/projects/jobs";
import { remindersDue } from "@/lib/projects/lessons";
import { upkeepDue } from "@/lib/projects/upkeep";
import { viewer } from "@/lib/web/context";
import { formatDay } from "@/lib/web/format";
import { DueList, type DueRow } from "./due-list";

/*
 * Home answers the three questions people open it with: what does this take
 * (Look Up), what needs doing now, and what are we in the middle of. Due Now
 * shows only what someone asked to be reminded of, on the day they asked for.
 */

type Tile = { href: string; icon: IconName; label: string; count: number };

function LookUp({ tiles }: { tiles: Tile[] }) {
  return (
    <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
      {tiles.map((t) => (
        <li key={t.label} className="min-w-0">
          <Link
            href={t.href}
            className="flex min-h-13 items-center gap-2.5 rounded-card border border-line bg-card px-3 py-2 hover:bg-sunk"
          >
            <Icon name={t.icon} className="h-5 w-5 shrink-0 text-accent" />
            <span className="min-w-0 flex-1 text-[15px] font-medium text-ink">
              {t.label}
            </span>
            <span className="shrink-0 text-[13px] text-ink-3">{t.count}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

export default async function HomePage() {
  const { scope, user, property } = await viewer();
  const [counts, upkeep, reminders, open, lately, spaces] = await Promise.all([
    lookUpCounts(db, scope),
    upkeepDue(db, scope),
    remindersDue(db, scope),
    listJobs(db, scope, { show: "open" }),
    listJobs(db, scope, { show: "done", limit: 5 }),
    listSpaces(db, scope),
  ]);
  const canEdit = roleAtLeast(user.role, "member");
  const workingOn = open.filter((j) => openGroup(j) === "In Progress");

  const due: DueRow[] = [
    ...upkeep.map((u) => ({
      kind: "upkeep" as const,
      id: u.id,
      updateId: null,
      href: `/upkeep/${u.id}`,
      title: u.title,
      detail: u.lastDone
        ? `Last done ${formatDay(u.lastDone)}`
        : (u.fixtureName ?? u.places.join(", ")),
    })),
    ...reminders.map((r) => ({
      kind: "reminder" as const,
      id: r.jobId,
      updateId: r.updateId,
      href: r.updateId ? `/work/updates/${r.updateId}` : `/work/${r.jobId}`,
      title: r.text || r.title,
      detail: r.text ? r.title : `Done ${formatDay(r.day)}`,
    })),
  ];

  return (
    <>
      <PageHeader
        title={property.name}
        actions={
          <Link
            href="/settings"
            aria-label="Settings"
            title="Settings"
            className="-mr-2 flex h-11 w-11 items-center justify-center rounded-control text-ink-2 hover:bg-sunk md:hidden"
          >
            <Icon name="settings" />
          </Link>
        }
      />
      <SearchBox />

      {spaces.length === 0 ? (
        <Section title="House">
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
        </Section>
      ) : null}

      <Section title="Look Up">
        <LookUp
          tiles={[
            {
              href: "/parts?kind=bulb",
              icon: "bulb",
              label: "Bulbs",
              count: counts.bulbs,
            },
            {
              href: "/parts?kind=filter",
              icon: "filter",
              label: "Filters",
              count: counts.filters,
            },
            {
              href: "/parts?kind=paint",
              icon: "paint",
              label: "Paint",
              count: counts.paint,
            },
            {
              href: "/fixtures?look=shutoffs",
              icon: "valve",
              label: "Shutoffs",
              count: counts.shutoffs,
            },
            {
              href: "/fixtures?look=appliances",
              icon: "appliance",
              label: "Appliances",
              count: counts.appliances,
            },
            {
              href: "/contacts",
              icon: "contact",
              label: "Contacts",
              count: counts.contacts,
            },
          ]}
        />
      </Section>

      {due.length ? (
        <Section title="Due Now">
          <DueList rows={due} canEdit={canEdit} />
        </Section>
      ) : null}

      <Section
        title="Working On"
        action={open.length ? <Link href="/work">All Work</Link> : null}
      >
        {workingOn.length ? (
          <JobList jobs={workingOn} />
        ) : (
          <Card className="px-3 py-3">
            <p className="text-sm text-ink-3">
              {open.length
                ? `Nothing in progress, ${open.length} to do`
                : "Nothing in progress"}
            </p>
          </Card>
        )}
      </Section>

      {lately.length ? (
        <Section
          title="Lately"
          action={<Link href="/work?show=done">All</Link>}
        >
          <JobList jobs={lately} />
        </Section>
      ) : null}
    </>
  );
}
