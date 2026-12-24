"use client";

import { useState } from "react";
import { ActionForm, type FormAction } from "@/components/ActionForm";
import { ContactField } from "@/components/ContactField";
import { FixturePicker } from "@/components/FixturePicker";
import { PlaceChips } from "@/components/PlaceChips";
import {
  Field,
  Select,
  SubmitButton,
  TextArea,
  TextInput,
} from "@/components/ui/Field";
import type { JobOptions } from "@/lib/web/job-options";
import { STATUS_OPTIONS } from "./status-options";

/* Everything about a job in one form. A finished job asks what it cost and what
   was learned; an open one asks when and how much there is to spend. */
export function JobForm({
  action,
  options,
  initial,
}: {
  action: FormAction;
  options: JobOptions;
  initial: {
    title: string;
    status: string;
    priority: string;
    targetDate: string | null;
    doneOn: string | null;
    cost: string | null;
    budget: string | null;
    summary: string;
    nextTime: string;
    remindAfter: string | null;
    spaceIds: string[];
    fixtureIds: string[];
    contactId: string | null;
    updatedAt: string;
  };
}) {
  const [status, setStatus] = useState(initial.status);
  const done = status === "done";
  const money = (v: string | null) => (v === null ? "" : String(Number(v)));
  return (
    <ActionForm action={action}>
      <input type="hidden" name="updatedAt" value={initial.updatedAt} />
      <Field label="Name">
        <TextInput name="title" defaultValue={initial.title} required />
      </Field>
      <div className="grid grid-cols-2 items-start gap-3">
        <Field label="Status">
          <Select
            name="status"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
          >
            {STATUS_OPTIONS.map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </Select>
        </Field>
        {done ? (
          <Field label="Finished">
            <TextInput
              name="doneOn"
              type="date"
              defaultValue={initial.doneOn ?? ""}
            />
          </Field>
        ) : (
          <Field label="Target Date">
            <TextInput
              name="targetDate"
              type="date"
              defaultValue={initial.targetDate ?? ""}
            />
          </Field>
        )}
        {done ? (
          <Field label="Total Cost">
            <TextInput
              name="cost"
              inputMode="decimal"
              defaultValue={money(initial.cost)}
              placeholder="$"
            />
          </Field>
        ) : (
          <Field label="Budget">
            <TextInput
              name="budget"
              inputMode="decimal"
              defaultValue={money(initial.budget)}
              placeholder="$"
            />
          </Field>
        )}
        {done ? null : (
          <Field label="Priority">
            <Select name="priority" defaultValue={initial.priority}>
              <option value="high">Soon</option>
              <option value="normal">Normal</option>
              <option value="low">Low</option>
            </Select>
          </Field>
        )}
      </div>
      <ContactField
        contacts={options.contacts}
        defaultValue={initial.contactId}
      />
      <Field label="Notes">
        <TextArea name="summary" rows={4} defaultValue={initial.summary} />
      </Field>
      <Field label="Next Time">
        <TextArea name="nextTime" rows={2} defaultValue={initial.nextTime} />
      </Field>
      <Field label="Reminder" hint="On Home from this date">
        <TextInput
          name="remindAfter"
          type="date"
          defaultValue={initial.remindAfter ?? ""}
        />
      </Field>
      <FixturePicker
        places={options.places}
        fixtures={options.fixtures}
        chosen={initial.fixtureIds}
      />
      <PlaceChips places={options.places} chosen={initial.spaceIds} />
      <SubmitButton>Save</SubmitButton>
    </ActionForm>
  );
}
