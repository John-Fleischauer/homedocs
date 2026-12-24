import Link from "next/link";
import type { Lesson } from "@/lib/projects/lessons";
import { formatDay } from "@/lib/web/format";
import { Icon } from "./ui/icons";

export const lessonHref = (l: Pick<Lesson, "jobId" | "updateId">) =>
  l.updateId ? `/work/updates/${l.updateId}` : `/work/${l.jobId}`;

/* "Next time" lessons, shown prominently at the top of a record. */
export function Lessons({ rows }: { rows: Lesson[] }) {
  if (rows.length === 0) return null;
  return (
    <div className="mt-3 flex flex-col gap-2">
      {rows.map((l) => (
        <Link
          key={l.updateId ?? l.jobId}
          href={lessonHref(l)}
          className="flex gap-3 rounded-card bg-warn-soft px-3 py-2.5 text-warn"
        >
          <Icon name="alert" className="mt-0.5 h-5 w-5 shrink-0" />
          <span className="min-w-0 wrap-anywhere text-sm">
            <span className="font-semibold">Next Time:</span> {l.text}
            <span className="block text-[13px]">
              {l.title}, {formatDay(l.day)}
            </span>
          </span>
        </Link>
      ))}
    </div>
  );
}
