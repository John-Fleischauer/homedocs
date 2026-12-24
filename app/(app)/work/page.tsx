import Link from "next/link";
import { JobList } from "@/components/JobList";
import { LinkButton } from "@/components/ui/Button";
import { EmptyState, Section } from "@/components/ui/Card";
import { PageHeader, SearchLink } from "@/components/ui/PageHeader";
import { Tabs } from "@/components/ui/Tabs";
import { getContact } from "@/lib/contacts/contacts";
import {
  roleAtLeast,
  NotFoundError,
  type PropertyScope,
} from "@/lib/core/types";
import { db } from "@/lib/db";
import { getFixture } from "@/lib/fixtures/fixtures";
import { getPart } from "@/lib/parts/parts";
import { getSpace } from "@/lib/places/places";
import type { About } from "@/lib/projects/about";
import { listJobs, openGroup, type JobRow } from "@/lib/projects/jobs";
import { getSystem } from "@/lib/systems/systems";
import { viewer } from "@/lib/web/context";
import { isUuid } from "@/lib/web/uuid";

export const metadata = { title: "Work" };

const PAGE = 50;
const OPEN_ORDER = ["In Progress", "To Do", "Someday"] as const;

type Search = {
  show?: string;
  page?: string;
  space?: string;
  fixture?: string;
  system?: string;
  part?: string;
  contact?: string;
};

/* What was asked about, when it exists: anything else is no filter. */
async function aboutFrom(
  scope: PropertyScope,
  q: Search,
): Promise<{ about: About; name: string; param: string } | null> {
  const tries: [
    string,
    string | undefined,
    (id: string) => Promise<About & { name: string }>,
  ][] = [
    [
      "space",
      q.space,
      async (id) => ({
        spaceId: id,
        name: (await getSpace(db, scope, id)).name,
      }),
    ],
    [
      "fixture",
      q.fixture,
      async (id) => ({
        fixtureId: id,
        name: (await getFixture(db, scope, id)).name,
      }),
    ],
    [
      "system",
      q.system,
      async (id) => ({
        systemId: id,
        name: (await getSystem(db, scope, id)).name,
      }),
    ],
    [
      "part",
      q.part,
      async (id) => ({
        supplyId: id,
        name: (await getPart(db, scope, id)).name,
      }),
    ],
    [
      "contact",
      q.contact,
      async (id) => ({
        contactId: id,
        name: (await getContact(db, scope, id)).name,
      }),
    ],
  ];
  for (const [param, id, find] of tries) {
    if (!id || !isUuid(id)) continue;
    try {
      const { name, ...about } = await find(id);
      return { about, name, param: `${param}=${id}` };
    } catch (err) {
      if (!(err instanceof NotFoundError)) throw err;
    }
  }
  return null;
}

/* What was done and what is left to do; the house's own pages say what is true of it. */
export default async function WorkPage({
  searchParams,
}: {
  searchParams: Promise<Search>;
}) {
  const { scope, user } = await viewer();
  const q = await searchParams;
  const show = q.show === "done" || q.show === "dropped" ? q.show : "open";
  const at = await aboutFrom(scope, q);
  const page = Math.max(1, Number.parseInt(q.page ?? "1", 10) || 1);
  const jobs = await listJobs(db, scope, {
    ...at?.about,
    show,
    ...(show === "open" ? {} : { limit: PAGE + 1, offset: (page - 1) * PAGE }),
  });
  const dropped =
    show === "open"
      ? (await listJobs(db, scope, { ...at?.about, show: "dropped", limit: 1 }))
          .length > 0
      : false;
  const canEdit = roleAtLeast(user.role, "member");
  const url = (s: string, p = 1) => {
    const parts = [
      s === "open" ? "" : `show=${s}`,
      at?.param ?? "",
      p > 1 ? `page=${p}` : "",
    ].filter(Boolean);
    return parts.length ? `/work?${parts.join("&")}` : "/work";
  };

  return (
    <>
      <PageHeader title="Work" subtitle={at?.name} actions={<SearchLink />} />
      <Tabs
        label="Work"
        current={show}
        tabs={[
          { key: "open", href: url("open"), label: "Open" },
          { key: "done", href: url("done"), label: "Done" },
        ]}
      />
      {at ? (
        <Link
          href={show === "open" ? "/work" : `/work?show=${show}`}
          className="inline-flex min-h-11 items-center text-sm font-medium text-accent"
        >
          Show All Work
        </Link>
      ) : null}

      {jobs.length === 0 ? (
        <div className="mt-3">
          <EmptyState
            action={
              canEdit ? (
                <LinkButton href="/work/new" variant="primary">
                  Add Job
                </LinkButton>
              ) : null
            }
          >
            {show === "open"
              ? "Nothing to do"
              : show === "done"
                ? "Nothing done yet"
                : "Nothing dropped"}
          </EmptyState>
        </div>
      ) : show === "open" ? (
        OPEN_ORDER.map((group) => {
          const here = jobs.filter((j) => openGroup(j) === group);
          return here.length ? (
            <Section key={group} title={group}>
              <JobList jobs={here} />
            </Section>
          ) : null;
        })
      ) : show === "done" ? (
        byYear(jobs.slice(0, PAGE)).map(([year, here]) => (
          <Section key={year} title={year}>
            <JobList jobs={here} />
          </Section>
        ))
      ) : (
        <Section title="Dropped">
          <JobList jobs={jobs.slice(0, PAGE)} />
        </Section>
      )}

      {show !== "open" && (page > 1 || jobs.length > PAGE) ? (
        <div className="mt-4 flex justify-between gap-2">
          {page > 1 ? (
            <LinkButton href={url(show, page - 1)}>Newer</LinkButton>
          ) : (
            <span />
          )}
          {jobs.length > PAGE ? (
            <LinkButton href={url(show, page + 1)}>Older</LinkButton>
          ) : null}
        </div>
      ) : null}

      {dropped ? (
        <Link
          href={url("dropped")}
          className="mt-4 inline-flex min-h-11 items-center self-start text-sm font-medium text-accent"
        >
          Dropped Jobs
        </Link>
      ) : null}
    </>
  );
}

function byYear(jobs: JobRow[]): [string, JobRow[]][] {
  const years = new Map<string, JobRow[]>();
  for (const j of jobs) {
    const year = j.doneOn?.slice(0, 4) ?? "";
    years.set(year, [...(years.get(year) ?? []), j]);
  }
  return [...years];
}
