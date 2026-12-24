"use client";

import { useState } from "react";
import { ActionForm, type FormAction } from "@/components/ActionForm";
import { PlaceSelect } from "@/components/PlaceSelect";
import { ContactField } from "@/components/ContactField";
import { MoreOptions } from "@/components/MoreOptions";
import {
  Field,
  Select,
  SubmitButton,
  TextArea,
  TextInput,
} from "@/components/ui/Field";
import { tidyUnit, unitChoices } from "@/lib/parts/templates";
import { formatQty, localDay } from "@/lib/web/format";
import { focusUnlessTouch } from "@/components/ui/focus";
import type { JobOptions } from "@/lib/web/job-options";
import { UnitInput } from "../../parts/unit-input";

/** An update on a job: what happened, when, what it cost. What it was about waits behind More Options. */
export function UpdateForm({
  action,
  options,
  jobId,
  initial,
  submit,
}: {
  action: FormAction;
  options: JobOptions;
  /** The job it is on, for a new one. */
  jobId?: string;
  initial?: Partial<
    Record<
      | "title"
      | "happenedOn"
      | "body"
      | "spaceId"
      | "fixtureId"
      | "supplyId"
      | "contactId"
      | "quantity"
      | "unit"
      | "cost"
      | "nextTime"
      | "remindAfter"
      | "updatedAt",
      string | null
    >
  >;
  submit: string;
}) {
  const v = (k: keyof NonNullable<typeof initial>) => initial?.[k] ?? "";
  const today = localDay();

  /*
   * What the update is about. The three lists follow each other: a place
   * narrows the fixtures to the ones in it, a fixture fills in its place, and
   * a part brings the unit it is sold by.
   */
  const [spaceId, setSpaceId] = useState(v("spaceId"));
  const [fixtureId, setFixtureId] = useState(v("fixtureId"));
  const [supplyId, setSupplyId] = useState(v("supplyId"));
  const part = options.parts.find((p) => p.id === supplyId);
  const [unit, setUnit] = useState(() => tidyUnit(v("unit"), part?.units));
  const fixtures = options.fixtures.filter(
    // A fixture with no place (the furnace, the panel) belongs to the whole house, so it fits any place.
    (f) =>
      !spaceId ||
      f.within.length === 0 ||
      f.within.includes(spaceId) ||
      f.id === fixtureId,
  );
  const kinds = [...new Set(options.parts.map((p) => p.kind))];

  const about = Boolean(
    initial?.spaceId ||
    initial?.fixtureId ||
    initial?.supplyId ||
    initial?.contactId,
  );

  return (
    <ActionForm action={action}>
      {initial?.updatedAt ? (
        <input type="hidden" name="updatedAt" value={initial.updatedAt} />
      ) : null}
      {jobId ? <input type="hidden" name="projectId" value={jobId} /> : null}
      <Field label="What Happened">
        <TextInput
          name="title"
          defaultValue={v("title")}
          placeholder="Cabinets arrived"
          required
          ref={initial?.title ? undefined : focusUnlessTouch}
        />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Date">
          <TextInput
            name="happenedOn"
            type="date"
            defaultValue={v("happenedOn") || today}
          />
        </Field>
        <Field label="Cost">
          <TextInput
            name="cost"
            inputMode="decimal"
            defaultValue={v("cost") ? String(Number(v("cost"))) : ""}
            placeholder="$"
          />
        </Field>
      </div>
      <Field label="Notes">
        <TextArea name="body" rows={3} defaultValue={v("body")} />
      </Field>
      <Field label="Next Time">
        <TextArea name="nextTime" rows={2} defaultValue={v("nextTime")} />
      </Field>
      <Field label="Reminder" hint="On Home from this date">
        <TextInput
          name="remindAfter"
          type="date"
          defaultValue={v("remindAfter")}
        />
      </Field>
      <MoreOptions open={about}>
        <ContactField
          contacts={options.contacts}
          defaultValue={v("contactId")}
        />
        <Field label="Place">
          <PlaceSelect
            name="spaceId"
            value={spaceId}
            onChange={(e) => {
              const next = e.target.value;
              setSpaceId(next);
              // A fixture somewhere else isn't what this update is about any more.
              const fixture = options.fixtures.find((f) => f.id === fixtureId);
              if (
                next &&
                fixture &&
                fixture.within.length > 0 &&
                !fixture.within.includes(next)
              )
                setFixtureId("");
            }}
            options={options.places}
            emptyLabel="None"
          />
        </Field>
        {fixtures.length ? (
          <Field
            label="Fixture"
            hint={
              spaceId && fixtures.length < options.fixtures.length
                ? "Fixtures here and whole-house ones"
                : undefined
            }
          >
            <Select
              name="fixtureId"
              value={fixtureId}
              onChange={(e) => {
                const next = e.target.value;
                setFixtureId(next);
                const place = options.fixtures.find((f) => f.id === next);
                if (!spaceId && place?.spaceId) setSpaceId(place.spaceId);
              }}
            >
              <option value="">None</option>
              {fixtures.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </Select>
          </Field>
        ) : (
          <input type="hidden" name="fixtureId" value="" />
        )}
        {options.parts.length ? (
          <Field label="Part">
            <Select
              name="supplyId"
              value={supplyId}
              onChange={(e) => {
                const next = e.target.value;
                setSupplyId(next);
                const units = options.parts.find((p) => p.id === next)?.units;
                if (units?.[0]) setUnit(units[0]);
              }}
            >
              <option value="">None</option>
              {kinds.map((kind) => (
                <optgroup key={kind} label={kind}>
                  {options.parts
                    .filter((p) => p.kind === kind)
                    .map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.label}
                      </option>
                    ))}
                </optgroup>
              ))}
            </Select>
          </Field>
        ) : (
          <input type="hidden" name="supplyId" value={supplyId} />
        )}
        <div className="grid grid-cols-2 items-start gap-3">
          <Field label="Amount">
            <TextInput
              name="quantity"
              inputMode="decimal"
              defaultValue={formatQty(v("quantity"))}
              placeholder="12"
            />
          </Field>
          <Field label="Unit">
            <UnitInput
              name="unit"
              label="Unit"
              choices={unitChoices(part?.units)}
              value={unit}
              onChange={setUnit}
            />
          </Field>
        </div>
      </MoreOptions>
      <SubmitButton>{submit}</SubmitButton>
    </ActionForm>
  );
}
