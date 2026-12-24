"use client";

/*
 * What a job takes, as a list of lines, on a job or an upkeep. On an open round
 * of an upkeep, lines that differ from the usual are marked, and each can become
 * the usual after a confirmation that says exactly what will change.
 */

import { useState, type ReactNode } from "react";
import { ActionForm, type FormAction } from "@/components/ActionForm";
import { DeleteButton } from "@/components/DeleteButton";
import { buttonClass } from "@/components/ui/Button";
import { Pill } from "@/components/ui/Card";
import {
  Checkbox,
  Field,
  Select,
  SubmitButton,
  TextInput,
} from "@/components/ui/Field";
import { Icon } from "@/components/ui/icons";
import { useSeriesConfirm } from "@/components/SeriesConfirm";
import { InlineError, useRun } from "@/components/useRun";
import type { ActionResult } from "@/lib/web/action";
import { formatMoney } from "@/lib/web/format";
import { amountOf, type MaterialView, type MissingView } from "./series-view";

type Part = { id: string; name: string; units: string[] };
type Place = { id: string; label: string };

const LINK =
  "inline-flex min-h-11 items-center text-sm font-medium text-accent";
const ICON_BUTTON =
  "flex h-11 w-11 shrink-0 items-center justify-center rounded-control text-ink-3 hover:bg-sunk hover:text-ink";

export function Materials({
  rows,
  missing = [],
  parts,
  places,
  canEdit,
  onJob,
  round,
  closed = false,
  startOpen = false,
  add,
  update,
  remove,
  setBought,
  setOneOff,
  sendToSeries,
  copyHere,
  dropFromSeries,
}: {
  rows: MaterialView[];
  missing?: MissingView[];
  parts: Part[];
  places: Place[];
  canEdit: boolean;
  /** On a job, not an upkeep: what it cost, and whether it's here yet. */
  onJob: boolean;
  /** A round of an upkeep: offer "Just This Time". */
  round: boolean;
  /** A finished job has nothing left to buy. */
  closed?: boolean;
  /** Opened from its "+" chip: straight to the form. */
  startOpen?: boolean;
  add: FormAction;
  update: (
    id: string,
    prev: ActionResult,
    fd: FormData,
  ) => Promise<ActionResult>;
  remove: (id: string) => Promise<ActionResult>;
  setBought?: (id: string, bought: boolean) => Promise<ActionResult>;
  setOneOff?: (id: string, oneOff: boolean) => Promise<ActionResult>;
  sendToSeries?: (id: string) => Promise<ActionResult>;
  copyHere?: (seriesRowId: string) => Promise<ActionResult>;
  dropFromSeries?: (seriesRowId: string) => Promise<ActionResult>;
}) {
  const [editing, setEditing] = useState<string | null>(null);
  const [adding, setAdding] = useState(startOpen);
  const { pending, run, error, at } = useRun();
  const [ask, dialog] = useSeriesConfirm();

  return (
    <div className="flex flex-col gap-3">
      {rows.length || missing.length ? (
        <ul className="divide-y divide-line rounded-card border border-line bg-card">
          {rows.map((m) => {
            const differs = m.status === "changed" || m.status === "added";
            if (editing === m.id) {
              return (
                <li key={m.id} className="px-4 py-3">
                  <MaterialForm
                    action={update.bind(null, m.id)}
                    parts={parts}
                    places={places}
                    initial={m}
                    onJob={onJob}
                    submit="Save"
                    onDone={() => setEditing(null)}
                    remove={
                      <DeleteButton
                        compact
                        recoverable={false}
                        what={`“${m.name}”`}
                        label="Remove"
                        action={() => remove(m.id)}
                      />
                    }
                  />
                </li>
              );
            }
            return (
              <li
                key={m.id}
                className={`flex flex-col py-1.5 pl-3 pr-1 ${differs ? "border-l-4 border-l-warn bg-warn-soft" : ""}`}
              >
                <div className="flex items-center gap-1">
                  <span className="min-w-0 flex-1 py-1">
                    <span className="block wrap-anywhere text-[15px] font-medium text-ink">
                      {m.name}
                    </span>
                    {m.quantity ||
                    m.unit ||
                    m.notes ||
                    m.spaceName ||
                    (m.partName && m.partName !== m.name) ? (
                      <span className="block wrap-anywhere text-[13px] text-ink-3">
                        {[
                          amountOf(m.quantity || null, m.unit),
                          m.notes,
                          m.spaceName,
                          m.partName && m.partName !== m.name
                            ? `Part: ${m.partName}`
                            : "",
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </span>
                    ) : null}
                    {differs || m.oneOff ? (
                      <span className="mt-1 flex flex-wrap gap-1.5">
                        {m.status === "changed" ? (
                          <Pill tone="warn">{m.was}</Pill>
                        ) : null}
                        {m.status === "added" ? (
                          <Pill tone="warn">Not the Usual</Pill>
                        ) : null}
                        {m.oneOff ? <Pill>Just This Time</Pill> : null}
                      </span>
                    ) : null}
                  </span>
                  {onJob ? (
                    <span className="flex max-w-[45%] shrink-0 flex-col items-end">
                      {closed ? null : canEdit && setBought ? (
                        <button
                          type="button"
                          disabled={pending}
                          aria-pressed={m.bought}
                          aria-label={`${m.name}: Bought`}
                          className={`inline-flex min-h-11 items-center gap-1 px-1 text-sm font-medium ${m.bought ? "text-ink-2" : "text-accent"}`}
                          onClick={() =>
                            run(() => setBought(m.id, !m.bought), m.id)
                          }
                        >
                          {m.bought ? (
                            <Icon name="check" className="h-4 w-4 shrink-0" />
                          ) : null}
                          {m.bought ? "Bought" : "To Buy"}
                        </button>
                      ) : (
                        <span className="text-sm font-medium text-ink-2">
                          {m.bought ? "Bought" : "To Buy"}
                        </span>
                      )}
                      {m.cost ? (
                        <span
                          className={`text-[13px] text-ink-3 ${canEdit && !closed ? "-mt-2 px-1" : ""}`}
                        >
                          {formatMoney(m.cost)}
                        </span>
                      ) : null}
                    </span>
                  ) : null}
                  {canEdit ? (
                    <button
                      type="button"
                      aria-label={`Edit “${m.name}”`}
                      title="Edit"
                      className={ICON_BUTTON}
                      onClick={() => setEditing(m.id)}
                    >
                      <Icon name="edit" className="h-[18px] w-[18px]" />
                    </button>
                  ) : null}
                </div>
                {canEdit && (differs || m.oneOff) ? (
                  <div className="flex flex-wrap items-center gap-x-4">
                    {differs && sendToSeries ? (
                      <button
                        type="button"
                        disabled={pending}
                        className={LINK}
                        onClick={() =>
                          ask([m.change!], () =>
                            run(() => sendToSeries(m.id), m.id),
                          )
                        }
                      >
                        Make It the Usual
                      </button>
                    ) : null}
                    {m.status === "added" && setOneOff ? (
                      <button
                        type="button"
                        disabled={pending}
                        className={LINK}
                        onClick={() => run(() => setOneOff(m.id, true), m.id)}
                      >
                        Just This Time
                      </button>
                    ) : null}
                    {m.oneOff && setOneOff ? (
                      <button
                        type="button"
                        disabled={pending}
                        className={LINK}
                        onClick={() => run(() => setOneOff(m.id, false), m.id)}
                      >
                        Not Just This Time
                      </button>
                    ) : null}
                  </div>
                ) : null}
                <InlineError>{at === m.id ? error : null}</InlineError>
              </li>
            );
          })}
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
                    className={LINK}
                    onClick={() => run(() => copyHere(m.id), m.id)}
                  >
                    Add Here
                  </button>
                  <button
                    type="button"
                    disabled={pending}
                    className={LINK}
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
      {canEdit ? (
        adding ? (
          <Card>
            <MaterialForm
              action={add}
              parts={parts}
              places={places}
              submit="Add"
              onJob={onJob}
              round={round}
              onDone={() => setAdding(false)}
            />
          </Card>
        ) : (
          <button
            type="button"
            className={buttonClass("secondary", "self-start")}
            onClick={() => setAdding(true)}
          >
            <Icon name="plus" />
            Add Material
          </button>
        )
      ) : null}
      <InlineError>{at ? null : error}</InlineError>
      {dialog}
    </div>
  );
}

function Card({ children }: { children: ReactNode }) {
  return (
    <div className="rounded-card border border-line bg-card px-4 py-3">
      {children}
    </div>
  );
}

function MaterialForm({
  action,
  parts,
  places,
  initial,
  submit,
  onJob,
  round = false,
  remove,
  onDone,
}: {
  action: FormAction;
  parts: Part[];
  places: Place[];
  initial?: MaterialView;
  submit: string;
  onJob: boolean;
  round?: boolean;
  /** Editing only: the way to take the line off. */
  remove?: ReactNode;
  onDone: () => void;
}) {
  const [partId, setPartId] = useState(initial?.supplyId ?? "");
  const part = parts.find((p) => p.id === partId);
  return (
    <ActionForm
      action={action}
      onSuccess={onDone}
      className="flex flex-col gap-3"
    >
      {parts.length ? (
        <Field label="Part" hint="Fills in the name and unit">
          <Select
            name="supplyId"
            value={partId}
            onChange={(e) => setPartId(e.target.value)}
          >
            <option value="">None</option>
            {parts.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </Select>
        </Field>
      ) : null}
      <Field label="Name">
        <TextInput
          key={partId}
          name="name"
          defaultValue={
            initial && initial.supplyId === (partId || null)
              ? initial.name
              : (part?.name ?? "")
          }
          placeholder={part ? part.name : "Mulch"}
          required={!part}
        />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Amount">
          <TextInput
            name="quantity"
            inputMode="decimal"
            defaultValue={initial?.quantity}
            placeholder="8"
          />
        </Field>
        <Field label="Unit">
          {part && part.units.length ? (
            <Select
              key={partId}
              name="unit"
              defaultValue={
                initial && initial.supplyId === partId
                  ? initial.unit
                  : part.units[0]
              }
            >
              {part.units.map((u) => (
                <option key={u} value={u}>
                  {u}
                </option>
              ))}
            </Select>
          ) : (
            <TextInput
              key={partId}
              name="unit"
              defaultValue={initial?.unit}
              placeholder="roll"
            />
          )}
        </Field>
      </div>
      <Field label="Notes" hint="Where or what for">
        <TextInput name="notes" defaultValue={initial?.notes} />
      </Field>
      {places.length ? (
        <Field label="Place">
          <Select name="spaceId" defaultValue={initial?.spaceId ?? ""}>
            <option value="">None</option>
            {places.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </Select>
        </Field>
      ) : null}
      {onJob ? (
        <Field label="Cost">
          <TextInput
            name="cost"
            inputMode="decimal"
            defaultValue={initial?.cost}
            placeholder="$"
          />
        </Field>
      ) : null}
      {round ? (
        <Checkbox
          name="oneOff"
          label="Just This Time"
          hint="Not part of the usual"
        />
      ) : null}
      <div className="flex flex-wrap items-center gap-2">
        <SubmitButton variant="secondary">{submit}</SubmitButton>
        <button type="button" className={buttonClass("ghost")} onClick={onDone}>
          Cancel
        </button>
        {remove ? <span className="ml-auto">{remove}</span> : null}
      </div>
    </ActionForm>
  );
}

/** How many things about this round differ from the usual, and the one button that sends them all. */
export function SeriesBanner({
  changes,
  canEdit,
  sendAll,
}: {
  changes: string[];
  canEdit: boolean;
  sendAll: () => Promise<ActionResult>;
}) {
  const { pending, run, error, at } = useRun();
  const [ask, dialog] = useSeriesConfirm();
  if (changes.length === 0) return null;
  return (
    <div className="mt-3 flex flex-col gap-2 rounded-card bg-warn-soft px-3 py-2.5 text-warn">
      <p className="text-[15px]">
        <span className="font-semibold">
          {changes.length === 1
            ? "1 difference"
            : `${changes.length} differences`}{" "}
          from the usual
        </span>
      </p>
      {canEdit ? (
        <button
          type="button"
          disabled={pending}
          className={buttonClass("secondary", "self-start")}
          onClick={() => ask(changes, () => run(sendAll))}
        >
          Make These the Usual
        </button>
      ) : null}
      <InlineError>{at ? null : error}</InlineError>
      {dialog}
    </div>
  );
}
