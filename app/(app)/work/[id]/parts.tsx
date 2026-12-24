"use client";

import { useOptimistic, useState, useTransition } from "react";
import { ActionForm, type FormAction } from "@/components/ActionForm";
import { DeleteButton } from "@/components/DeleteButton";
import { buttonClass } from "@/components/ui/Button";
import { Pill } from "@/components/ui/Card";
import { Icon } from "@/components/ui/icons";
import {
  Checkbox,
  Field,
  Select,
  SubmitButton,
  TextArea,
  TextInput,
} from "@/components/ui/Field";
import type { ActionResult } from "@/lib/web/action";
import { InlineError, useRun } from "@/components/useRun";
import { useSeriesConfirm } from "@/components/SeriesConfirm";
import type { ItemView, MissingView } from "../series-view";
import { STATUS_OPTIONS } from "../status-options";

/** An open job's status, in its details: any step, or Dropped. Done is the Finish button. */
export function StatusSelect({
  status,
  setStatus,
}: {
  status: string;
  setStatus: (s: string) => Promise<ActionResult>;
}) {
  const [pending, start] = useTransition();
  const [shown, setShown] = useOptimistic(status);
  const [error, setError] = useState<string | null>(null);
  return (
    <span className="flex flex-col items-end gap-1">
      <Select
        aria-label="Status"
        value={shown}
        disabled={pending}
        className="min-h-11 w-auto max-w-full"
        onChange={(e) => {
          const to = e.target.value;
          start(async () => {
            setShown(to);
            setError(null);
            const result = await setStatus(to);
            if (result?.error) setError(result.error);
          });
        }}
      >
        {STATUS_OPTIONS.filter(([v]) => v !== "done" || shown === "done").map(
          ([v, label]) => (
            <option key={v} value={v}>
              {label}
            </option>
          ),
        )}
      </Select>
      <InlineError>{error}</InlineError>
    </span>
  );
}

export function Checklist({
  items,
  missing = [],
  toggle,
  remove,
  add,
  places,
  quotes,
  canEdit,
  closed = false,
  inSeries = false,
  setOneOff,
  sendToSeries,
  copyHere,
  dropFromSeries,
}: {
  items: ItemView[];
  /** The usual steps this job doesn't have. */
  missing?: MissingView[];
  /** Absent on an upkeep's own steps, which has nothing to tick. */
  toggle?: (id: string, done: boolean) => Promise<unknown>;
  remove: (id: string) => Promise<unknown>;
  add: FormAction;
  places: { id: string; label: string }[];
  quotes: { id: string; label: string }[];
  canEdit: boolean;
  /** A finished job keeps its steps but isn't asked for more. */
  closed?: boolean;
  /** A round of an upkeep: offer "Just this time" when adding. */
  inSeries?: boolean;
  setOneOff?: (id: string, oneOff: boolean) => Promise<ActionResult>;
  sendToSeries?: (id: string) => Promise<ActionResult>;
  copyHere?: (seriesRowId: string) => Promise<ActionResult>;
  dropFromSeries?: (seriesRowId: string) => Promise<ActionResult>;
}) {
  const { pending, run, error, at } = useRun();
  const [ask, dialog] = useSeriesConfirm();
  /* Which room, whose quote: asked once there is a step to say it about. */
  const [typed, setTyped] = useState("");
  const open = items.filter((i) => !i.done);
  const finished = items.filter((i) => i.done);
  const link =
    "inline-flex min-h-11 items-center text-sm font-medium text-accent";
  const line = (item: ItemView) => {
    const differs = item.status === "changed" || item.status === "added";
    return (
      <li
        key={item.id}
        className={`flex flex-col py-1 pr-1 pl-3 ${differs ? "border-l-4 border-l-warn bg-warn-soft" : ""}`}
      >
        <div className="flex min-h-11 flex-wrap items-center justify-end gap-x-3">
          {toggle ? (
            <input
              type="checkbox"
              checked={item.done}
              disabled={!canEdit}
              aria-label={item.text}
              onChange={(e) => {
                const done = e.target.checked;
                run(() => toggle(item.id, done), item.id);
              }}
              className="h-5 w-5 shrink-0 accent-[var(--color-accent)]"
            />
          ) : null}
          {/* Wide enough that "Remove?" goes under the step, not over it. */}
          <span className="min-w-40 flex-1 py-1">
            <span
              className={`block wrap-anywhere text-[15px] ${item.done ? "text-ink-3 line-through" : "text-ink"}`}
            >
              {item.text}
            </span>
            {item.spaceName || item.quoteLabel ? (
              <span className="block text-xs text-ink-3">
                {[
                  item.spaceName,
                  item.quoteLabel ? `in ${item.quoteLabel}’s quote` : "",
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </span>
            ) : null}
            {differs || item.oneOff ? (
              <span className="mt-1 flex flex-wrap gap-1.5">
                {item.status === "changed" ? (
                  <Pill tone="warn">Changed</Pill>
                ) : null}
                {item.status === "added" ? (
                  <Pill tone="warn">Not the Usual</Pill>
                ) : null}
                {item.oneOff ? <Pill>Just This Time</Pill> : null}
              </span>
            ) : null}
          </span>
          {canEdit ? (
            <DeleteButton
              compact
              className="h-11 w-11"
              recoverable={false}
              what={`“${item.text}”`}
              label="Remove"
              action={() => remove(item.id)}
            />
          ) : null}
        </div>
        {canEdit && (differs || item.oneOff) ? (
          <div className="flex flex-wrap gap-x-4 pl-9">
            {differs && sendToSeries ? (
              <button
                type="button"
                disabled={pending}
                className={link}
                onClick={() =>
                  ask([item.change!], () =>
                    run(() => sendToSeries(item.id), item.id),
                  )
                }
              >
                Make It the Usual
              </button>
            ) : null}
            {item.status === "added" && setOneOff ? (
              <button
                type="button"
                disabled={pending}
                className={link}
                onClick={() => run(() => setOneOff(item.id, true), item.id)}
              >
                Just This Time
              </button>
            ) : null}
            {item.oneOff && setOneOff ? (
              <button
                type="button"
                disabled={pending}
                className={link}
                onClick={() => run(() => setOneOff(item.id, false), item.id)}
              >
                Not Just This Time
              </button>
            ) : null}
          </div>
        ) : null}
        <InlineError className="pb-1">
          {at === item.id ? error : null}
        </InlineError>
      </li>
    );
  };
  return (
    <div className="flex flex-col gap-3">
      {open.length || missing.length ? (
        <ul className="divide-y divide-line rounded-card border border-line bg-card">
          {open.map(line)}
          {missing.map((m) => (
            <li
              key={m.id}
              className="flex flex-col gap-1 border-l-4 border-l-warn bg-warn-soft px-4 py-3"
            >
              <div className="flex items-start gap-3">
                <span className="min-w-0 flex-1 wrap-anywhere text-[15px] text-ink-2 line-through decoration-ink-3">
                  {m.label}
                </span>
                <Pill tone="warn">Usual, Not Here</Pill>
              </div>
              {canEdit && copyHere && dropFromSeries ? (
                <div className="flex flex-wrap gap-x-4">
                  <button
                    type="button"
                    disabled={pending}
                    className={link}
                    onClick={() => run(() => copyHere(m.id), m.id)}
                  >
                    Add Here
                  </button>
                  <button
                    type="button"
                    disabled={pending}
                    className={link}
                    onClick={() =>
                      ask([m.change], () =>
                        run(() => dropFromSeries(m.id), m.id),
                      )
                    }
                  >
                    Drop from the Usual
                  </button>
                </div>
              ) : null}
              <InlineError>{at === m.id ? error : null}</InlineError>
            </li>
          ))}
        </ul>
      ) : null}
      {finished.length ? (
        <details className="group">
          <summary className="flex min-h-11 cursor-pointer list-none items-center gap-1 text-sm font-medium text-accent [&::-webkit-details-marker]:hidden">
            <Icon
              name="chevron"
              className="h-4 w-4 shrink-0 transition-transform group-open:rotate-90"
            />
            {finished.length} Done
          </summary>
          <ul className="divide-y divide-line rounded-card border border-line bg-card">
            {finished.map(line)}
          </ul>
        </details>
      ) : null}
      {canEdit && !closed ? (
        <ActionForm
          action={add}
          resetOnSuccess
          onSuccess={() => setTyped("")}
          className="flex flex-col gap-2"
        >
          <div className="flex gap-2">
            <TextInput
              name="text"
              placeholder="Add a step"
              aria-label="New Step"
              onChange={(e) => setTyped(e.target.value)}
              required
            />
            <SubmitButton variant="secondary" pendingText="…">
              Add
            </SubmitButton>
          </div>
          {typed && inSeries ? (
            <Checkbox name="oneOff" label="Just This Time" />
          ) : null}
          {typed && (places.length || quotes.length) ? (
            <div
              className={`grid gap-2 ${quotes.length ? "grid-cols-2" : "grid-cols-1"}`}
            >
              <Select name="spaceId" aria-label="Place" defaultValue="">
                <option value="">Choose Place</option>
                {places.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
              </Select>
              {quotes.length ? (
                <Select
                  name="quoteId"
                  aria-label="Covered by Quote"
                  defaultValue=""
                >
                  <option value="">Which Quote?</option>
                  {quotes.map((q) => (
                    <option key={q.id} value={q.id}>
                      {q.label}
                    </option>
                  ))}
                </Select>
              ) : null}
            </div>
          ) : null}
        </ActionForm>
      ) : null}
      <InlineError>{at ? null : error}</InlineError>
      {dialog}
    </div>
  );
}

export function QuoteForm({
  add,
  contacts,
  startOpen = false,
}: {
  add: FormAction;
  startOpen?: boolean;
  contacts: { id: string; label: string }[];
}) {
  const [open, setOpen] = useState(startOpen);
  if (!open) {
    return (
      <button
        type="button"
        className={buttonClass("secondary", "self-start")}
        onClick={() => setOpen(true)}
      >
        Add Quote
      </button>
    );
  }
  return (
    <ActionForm action={add} resetOnSuccess onSuccess={() => setOpen(false)}>
      <Field
        label="From"
        hint={contacts.length ? undefined : "Add the contact first"}
      >
        <Select name="contactId" defaultValue="">
          <option value="">Choose Contact</option>
          {contacts.map((p) => (
            <option key={p.id} value={p.id}>
              {p.label}
            </option>
          ))}
        </Select>
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Amount">
          <TextInput name="amount" inputMode="decimal" placeholder="$" />
        </Field>
        <Field label="Date">
          <TextInput name="receivedOn" type="date" />
        </Field>
      </div>
      <Field label="What’s Included">
        <TextArea name="notes" />
      </Field>
      <div className="flex gap-2">
        <SubmitButton variant="secondary">Add Quote</SubmitButton>
        <button
          type="button"
          className={buttonClass("ghost")}
          onClick={() => setOpen(false)}
        >
          Cancel
        </button>
      </div>
    </ActionForm>
  );
}

export function QuoteButtons({
  status,
  setStatus,
  remove,
}: {
  status: string;
  setStatus: (s: "pending" | "accepted" | "declined") => Promise<unknown>;
  remove: () => Promise<unknown>;
}) {
  const [pending, start] = useTransition();
  return (
    <div className="flex flex-wrap items-center gap-2">
      {status !== "accepted" ? (
        <button
          type="button"
          disabled={pending}
          className={buttonClass("secondary")}
          onClick={() => start(async () => void (await setStatus("accepted")))}
        >
          Accept
        </button>
      ) : null}
      {status === "pending" ? (
        <button
          type="button"
          disabled={pending}
          className={buttonClass("secondary")}
          onClick={() => start(async () => void (await setStatus("declined")))}
        >
          Decline
        </button>
      ) : (
        <button
          type="button"
          disabled={pending}
          className={buttonClass("ghost")}
          onClick={() => start(async () => void (await setStatus("pending")))}
        >
          Undo
        </button>
      )}
      <DeleteButton
        compact
        className="ml-auto h-11 w-11"
        what="this quote"
        recoverable={false}
        label="Remove"
        action={remove}
      />
    </div>
  );
}
