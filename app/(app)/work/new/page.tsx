import { CloseLink, PageHeader } from "@/components/ui/PageHeader";
import { requireRole } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { takesLabel } from "@/lib/projects/jobs";
import { getSeries, nextTitle } from "@/lib/projects/series";
import { viewer } from "@/lib/web/context";
import { jobOptions } from "@/lib/web/job-options";
import { AddJob, type AddJobInitial, type State } from "./add-job";

export const metadata = { title: "Add Job" };

type Search = {
  space?: string;
  fixture?: string;
  part?: string;
  contact?: string;
  upkeep?: string;
  did?: string;
};

export default async function AddJobPage({
  searchParams,
}: {
  searchParams: Promise<Search>;
}) {
  await requireRole("member");
  const { scope } = await viewer();
  const [q, options] = await Promise.all([searchParams, jobOptions(scope)]);
  const known = (list: { id: string }[], id: string | undefined) =>
    list.some((x) => x.id === id) ? id : undefined;
  const upkeep = q.upkeep ? await getSeries(db, scope, q.upkeep) : null;
  const state: State =
    q.did === "done" ? "done" : upkeep ? "in_progress" : "done";
  const initial: AddJobInitial = {
    state,
    spaceId: known(options.places, q.space),
    fixtureId: known(options.fixtures, q.fixture),
    partId: known(options.parts, q.part),
    contactId: known(options.contacts, q.contact) ?? upkeep?.contactId ?? "",
    ...(upkeep
      ? {
          upkeep: {
            id: upkeep.id,
            title: await nextTitle(db, scope, upkeep),
            where:
              upkeep.fixture?.name ??
              upkeep.places.map((p) => p.name).join(", "),
            brings: [
              takesLabel(upkeep.materials),
              upkeep.items.length
                ? `${upkeep.items.length} ${upkeep.items.length === 1 ? "step" : "steps"}`
                : "",
            ]
              .filter(Boolean)
              .join(" · "),
          },
        }
      : {}),
  };
  const back = upkeep
    ? `/upkeep/${upkeep.id}`
    : initial.fixtureId
      ? `/fixtures/${initial.fixtureId}`
      : initial.spaceId
        ? `/places/${initial.spaceId}`
        : initial.partId
          ? `/parts/${initial.partId}`
          : q.contact && initial.contactId
            ? `/contacts/${initial.contactId}`
            : "/work";
  return (
    <>
      <PageHeader title="Add Job" actions={<CloseLink href={back} />} />
      <AddJob options={options} initial={initial} />
    </>
  );
}
