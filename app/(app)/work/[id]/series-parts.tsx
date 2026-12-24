"use client";

import Link from "next/link";
import { Card, Section } from "@/components/ui/Card";
import { chipClass } from "@/components/ui/chip";
import { Icon } from "@/components/ui/icons";
import { lessonHref } from "@/components/Lessons";
import type { Lesson } from "@/lib/projects/lessons";
import type { ActionResult } from "@/lib/web/action";
import { formatDay } from "@/lib/web/format";
import { ConfirmInline } from "@/components/ConfirmInline";
import { useSeriesConfirm } from "@/components/SeriesConfirm";
import { InlineError, useRun } from "@/components/useRun";
import { addLessonToHowToAction } from "../actions";

/* The upkeep's one "how we do it": read-only here, edited on the upkeep so it can't drift. */
export function HowTo({
  seriesId,
  text,
  canEdit,
}: {
  seriesId: string;
  text: string;
  canEdit: boolean;
}) {
  if (!text) return null;
  return (
    <Section
      title="How We Do It"
      action={
        canEdit ? <Link href={`/upkeep/${seriesId}/edit`}>Edit</Link> : null
      }
    >
      <Card className="px-3 py-2.5">
        <p className="whitespace-pre-wrap wrap-anywhere text-[15px] text-ink-2">
          {text}
        </p>
      </Card>
    </Section>
  );
}

/* Last round's "next time" lessons, each one tap from becoming part of the how-to. */
export function LastTime({
  lessons,
  seenAt,
  canEdit,
  howTo,
}: {
  lessons: Lesson[];
  seenAt: string;
  canEdit: boolean;
  howTo: string;
}) {
  const { pending, run, error, at } = useRun();
  const [ask, dialog] = useSeriesConfirm();
  if (lessons.length === 0) return null;
  return (
    <div className="mt-3 flex flex-col gap-2">
      {lessons.map((l) => {
        const key = l.updateId ?? l.jobId;
        return (
          <div
            key={key}
            className="flex gap-3 rounded-card bg-warn-soft px-3 py-2.5 text-warn"
          >
            <Icon name="alert" className="mt-0.5 h-5 w-5 shrink-0" />
            <span className="min-w-0 flex-1 wrap-anywhere text-sm">
              <span className="font-semibold">Last Time:</span> {l.text}
              <Link
                href={lessonHref(l)}
                className="flex min-h-11 items-center text-[13px] underline"
              >
                From “{l.title}”, {formatDay(l.day)}
              </Link>
              {canEdit && !howTo.includes(l.text) ? (
                <button
                  type="button"
                  disabled={pending}
                  className="inline-flex min-h-11 items-center text-sm font-medium underline"
                  onClick={() =>
                    ask(
                      [`How We Do It gains “${l.text}”, shown on every round`],
                      () =>
                        run(
                          () =>
                            addLessonToHowToAction(l.jobId, l.updateId, seenAt),
                          key,
                        ),
                    )
                  }
                >
                  Add to How We Do It
                </button>
              ) : null}
              <InlineError>{at === key ? error : null}</InlineError>
            </span>
          </div>
        );
      })}
      {dialog}
    </div>
  );
}

/** Keep this job as an upkeep: its steps and materials become the usual. */
export function MakeUpkeep({ make }: { make: () => Promise<ActionResult> }) {
  return (
    <ConfirmInline
      action={make}
      verb="Make Upkeep"
      variant="primary"
      pendingText="Making…"
      note="Keeps these steps and materials for next time"
      trigger={
        <>
          <Icon name="repeat" className="h-4 w-4 shrink-0" />
          Do This Again
        </>
      }
      triggerClass={chipClass}
    />
  );
}
