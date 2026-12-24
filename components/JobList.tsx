import Link from "next/link";
import { jobSummary, type JobRow } from "@/lib/projects/jobs";
import { Icon } from "./ui/icons";
import { List, Row, Section } from "./ui/Card";

/** Jobs as rows. `hide` is the record whose page it is on, so its rows don't each repeat its name. */
export function JobList({
  jobs,
  hide,
}: {
  jobs: JobRow[];
  hide?: Parameters<typeof jobSummary>[1];
}) {
  return (
    <List>
      {jobs.map((job) => {
        const { detail, value, note } = jobSummary(job, hide);
        return (
          <Row
            key={job.id}
            href={`/work/${job.id}`}
            title={job.title}
            detail={detail}
            value={value}
            note={note}
          />
        );
      })}
    </List>
  );
}

/** What is being worked on here, one line each at the top of a House page. */
export function OpenJobs({ jobs }: { jobs: JobRow[] }) {
  if (jobs.length === 0) return null;
  return (
    <div className="mb-1 flex flex-col gap-2">
      {jobs.map((job) => (
        <Link
          key={job.id}
          href={`/work/${job.id}`}
          className="flex min-h-11 items-center gap-2.5 rounded-card border border-accent bg-accent-soft px-3 py-2 text-sm text-accent"
        >
          <Icon name="check" className="h-4 w-4 shrink-0" />
          <span className="min-w-0 flex-1 wrap-anywhere font-semibold">
            {job.title}
          </span>
          <span className="shrink-0">
            {job.steps
              ? `${job.stepsDone} of ${job.steps}`
              : job.status === "in_progress"
                ? "In Progress"
                : "To Do"}
          </span>
          <Icon name="chevron" className="h-4 w-4 shrink-0" />
        </Link>
      ))}
    </div>
  );
}

/** What was done to a place, a fixture or a part, newest first: below its facts. */
export function History({
  jobs,
  hide,
  more,
}: {
  /** One more than is shown, so the page knows whether there is an All. */
  jobs: JobRow[];
  hide?: Parameters<typeof jobSummary>[1];
  more?: string;
}) {
  if (jobs.length === 0) return null;
  const shown = jobs.slice(0, HISTORY_SHOWN);
  return (
    <Section
      title="History"
      action={
        more && jobs.length > shown.length ? <Link href={more}>All</Link> : null
      }
    >
      <JobList jobs={shown} hide={hide} />
    </Section>
  );
}

export const HISTORY_SHOWN = 6;
