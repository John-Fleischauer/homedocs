"use client";

import Link from "next/link";
import { buttonClass } from "@/components/ui/Button";
import { InlineError, useRun } from "@/components/useRun";
import {
  doneReminderAction,
  doneRoundAction,
  laterReminderAction,
  laterUpkeepAction,
} from "./due-actions";

export type DueRow = {
  kind: "upkeep" | "reminder";
  id: string;
  updateId: string | null;
  href: string;
  title: string;
  detail: string;
};

/* Later puts it off a week. Done on an upkeep writes the job, which then heads Lately. */
export function DueList({
  rows,
  canEdit,
}: {
  rows: DueRow[];
  canEdit: boolean;
}) {
  const { pending, run, error, at } = useRun();
  return (
    <ul className="flex flex-col gap-2">
      {rows.map((r) => {
        const key = `${r.kind}:${r.updateId ?? r.id}`;
        const later = () =>
          r.kind === "upkeep"
            ? laterUpkeepAction(r.id)
            : laterReminderAction(r.id, r.updateId);
        const done = () =>
          r.kind === "upkeep"
            ? doneRoundAction(r.id)
            : doneReminderAction(r.id, r.updateId);
        return (
          <li
            key={key}
            className="rounded-card bg-warn-soft py-1.5 pr-1.5 pl-3 text-warn"
          >
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <Link
                href={r.href}
                className="flex min-h-11 min-w-36 flex-1 flex-col justify-center text-sm"
              >
                <span className="wrap-anywhere font-semibold">{r.title}</span>
                <span className="wrap-anywhere text-[13px]">{r.detail}</span>
              </Link>
              {canEdit ? (
                <span className="ml-auto flex shrink-0 gap-2">
                  <button
                    type="button"
                    disabled={pending}
                    aria-label={`Later: ${r.title}`}
                    className={buttonClass("secondary")}
                    onClick={() => run(later, key)}
                  >
                    Later
                  </button>
                  <button
                    type="button"
                    disabled={pending}
                    aria-label={`Done: ${r.title}`}
                    className={buttonClass("primary")}
                    onClick={() => run(done, key)}
                  >
                    Done
                  </button>
                </span>
              ) : null}
            </div>
            <InlineError>{at === key ? error : null}</InlineError>
          </li>
        );
      })}
    </ul>
  );
}
