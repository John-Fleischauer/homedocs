"use client";

import { useState } from "react";
import { ActionForm, type FormAction } from "@/components/ActionForm";
import { chipClass } from "@/components/ui/chip";
import { Card, Section } from "@/components/ui/Card";
import {
  Field,
  Select,
  SubmitButton,
  TextArea,
  TextInput,
} from "@/components/ui/Field";
import { Icon } from "@/components/ui/icons";
import type { Fact } from "@/lib/projects/finish";
import { localDay } from "@/lib/web/format";

export function FinishForm({
  action,
  done,
  facts,
  fixtures,
  initial,
}: {
  action: FormAction;
  /** Already marked done: only the house is left to ask about. */
  done: boolean;
  facts: Fact[];
  fixtures: { id: string; name: string; notes: string }[];
  initial: {
    doneOn: string | null;
    cost: string;
    nextTime: string;
    remindAfter: string | null;
  };
}) {
  const [picked, setPicked] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      facts
        .filter((f) => f.suggested)
        .map((f) => [f.materialId, f.choices[0]!.value]),
    ),
  );
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [remind, setRemind] = useState(Boolean(initial.remindAfter));
  const closed = fixtures.filter((f) => notes[f.id] === undefined);
  const chip = (key: string, label: string, onClick: () => void) => (
    <button key={key} type="button" className={chipClass} onClick={onClick}>
      <Icon name="plus" className="h-4 w-4 shrink-0" />
      {label}
    </button>
  );
  return (
    <ActionForm action={action} className="flex flex-1 flex-col gap-4">
      <input
        type="hidden"
        name="facts"
        value={JSON.stringify(
          Object.entries(picked).map(([materialId, choice]) => ({
            materialId,
            choice,
          })),
        )}
      />
      <input
        type="hidden"
        name="fixtureNotes"
        value={JSON.stringify(
          Object.entries(notes).map(([fixtureId, text]) => ({
            fixtureId,
            notes: text,
          })),
        )}
      />
      <div className="grid grid-cols-2 gap-3">
        <Field label="Finished">
          <TextInput
            name="doneOn"
            type="date"
            defaultValue={initial.doneOn ?? localDay()}
          />
        </Field>
        <Field label="Total Cost">
          <TextInput
            name="cost"
            inputMode="decimal"
            defaultValue={initial.cost}
            placeholder="$"
          />
        </Field>
      </div>

      {facts.length ? (
        <div>
          <Section title="Update the House">
            <Card className="overflow-hidden">
              <ul className="divide-y divide-line">
                {facts.map((f) => {
                  const on = picked[f.materialId];
                  const choice =
                    f.choices.find((c) => c.value === on) ?? f.choices[0]!;
                  return (
                    <li key={f.materialId} className="px-3 py-2">
                      <label className="flex min-h-11 cursor-pointer items-center gap-3">
                        <input
                          type="checkbox"
                          checked={on !== undefined}
                          onChange={(e) => {
                            const next = { ...picked };
                            if (e.target.checked)
                              next[f.materialId] = choice.value;
                            else delete next[f.materialId];
                            setPicked(next);
                          }}
                          className="h-5 w-5 shrink-0 accent-[var(--color-accent)]"
                        />
                        <span className="min-w-0 flex-1">
                          <span className="block wrap-anywhere text-[15px] font-medium text-ink">
                            {choice.label}
                          </span>
                          <span className="block wrap-anywhere text-[13px] text-ink-3">
                            {choice.was ? `Was ${choice.was}` : "New"}
                          </span>
                        </span>
                        <span className="max-w-[45%] shrink-0 text-right">
                          <span className="block wrap-anywhere text-sm font-medium text-ink">
                            {f.name}
                          </span>
                          {f.detail ? (
                            <span className="block wrap-anywhere text-[13px] text-ink-3">
                              {f.detail}
                            </span>
                          ) : null}
                        </span>
                      </label>
                      {on !== undefined && f.choices.length > 1 ? (
                        <Select
                          aria-label={`Where ${f.name} Went`}
                          value={on}
                          className="mt-1 mb-1"
                          onChange={(e) =>
                            setPicked({
                              ...picked,
                              [f.materialId]: e.target.value,
                            })
                          }
                        >
                          {f.choices.map((c) => (
                            <option key={c.value} value={c.value}>
                              {c.was
                                ? `${c.label} (Replaces ${c.was})`
                                : `${c.label} (Add)`}
                            </option>
                          ))}
                        </Select>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            </Card>
          </Section>
          <p className="mt-2 text-[13px] text-ink-3">
            Old details stay in History
          </p>
        </div>
      ) : null}

      {fixtures
        .filter((f) => notes[f.id] !== undefined)
        .map((f) => (
          <Field key={f.id} label={`${f.name} Details`}>
            <TextArea
              rows={4}
              value={notes[f.id]}
              onChange={(e) => setNotes({ ...notes, [f.id]: e.target.value })}
            />
          </Field>
        ))}

      <Field label="Next Time">
        <TextArea
          name="nextTime"
          rows={3}
          defaultValue={initial.nextTime}
          placeholder="What you’d do differently"
        />
      </Field>
      {remind ? (
        <Field label="Reminder" hint="On Home from this date">
          <TextInput
            name="remindAfter"
            type="date"
            defaultValue={initial.remindAfter ?? ""}
          />
        </Field>
      ) : null}
      {closed.length || !remind ? (
        <div className="flex flex-wrap gap-2">
          {closed.map((f) =>
            chip(f.id, `${f.name} Details`, () =>
              setNotes({ ...notes, [f.id]: f.notes }),
            ),
          )}
          {remind ? null : chip("remind", "Reminder", () => setRemind(true))}
        </div>
      ) : null}

      <div className="sticky bottom-0 -mx-4 mt-auto border-t border-line bg-card px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] md:static md:mx-0 md:mt-0 md:border-0 md:bg-page md:px-0">
        <SubmitButton className="w-full md:w-auto">
          {done ? "Save" : "Finish"}
        </SubmitButton>
      </div>
    </ActionForm>
  );
}
