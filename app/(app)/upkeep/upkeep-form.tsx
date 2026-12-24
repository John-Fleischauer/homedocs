"use client";

import { useState, type ReactNode } from "react";
import { ActionForm, type FormAction } from "@/components/ActionForm";
import { ContactField } from "@/components/ContactField";
import { PartPicker } from "@/components/PartPicker";
import { PlaceChips } from "@/components/PlaceChips";
import { WhereSelect } from "@/components/WhereSelect";
import { chipClass } from "@/components/ui/chip";
import {
  Field,
  Select,
  SubmitButton,
  TextArea,
  TextInput,
} from "@/components/ui/Field";
import { focusUnlessTouch } from "@/components/ui/focus";
import { Icon } from "@/components/ui/icons";
import {
  REMINDS,
  REPEAT_UNITS,
  SEASONS,
  type Remind,
} from "@/lib/projects/rhythm";
import type { JobOptions } from "@/lib/web/job-options";

const EVERY = "every";

/*
 * Something done again and again: where, what it takes, how we do it, and when
 * it usually comes round. It reminds nobody until someone picks a reminder.
 */
export function UpkeepForm({
  action,
  options,
  initial,
  submit,
}: {
  action: FormAction;
  options: JobOptions;
  initial?: {
    title?: string;
    howTo?: string;
    contactId?: string | null;
    fixtureId?: string | null;
    spaceIds?: string[];
    partId?: string;
    season?: string | null;
    everyCount?: number | null;
    everyUnit?: string | null;
    remind?: Remind;
    remindDays?: number;
    updatedAt?: string;
  };
  submit: string;
}) {
  const editing = Boolean(initial?.updatedAt);
  const spaces = initial?.spaceIds ?? [];
  const [many, setMany] = useState(
    spaces.length > 1 || Boolean(initial?.fixtureId && spaces.length),
  );
  const [where, setWhere] = useState(
    initial?.fixtureId
      ? `fixture:${initial.fixtureId}`
      : spaces.length === 1 && !many
        ? `space:${spaces[0]}`
        : "",
  );
  const fixtureId = where.startsWith("fixture:") ? where.slice(8) : "";
  const spaceId = where.startsWith("space:") ? where.slice(6) : "";
  const fixture = options.fixtures.find((f) => f.id === fixtureId);
  const [withPart, setWithPart] = useState(Boolean(initial?.partId));
  const [partId, setPartId] = useState(initial?.partId ?? "");
  const [quantity, setQuantity] = useState("1");
  const [usually, setUsually] = useState(
    initial?.season ?? (initial?.everyCount ? EVERY : ""),
  );
  const [remind, setRemind] = useState<Remind>(initial?.remind ?? "never");

  return (
    <ActionForm action={action}>
      {initial?.updatedAt ? (
        <input type="hidden" name="updatedAt" value={initial.updatedAt} />
      ) : null}
      <Field label="Name">
        <TextInput
          name="title"
          defaultValue={initial?.title}
          placeholder="Pine Straw"
          required
          ref={initial?.title ? undefined : focusUnlessTouch}
        />
      </Field>

      <div className="flex flex-col gap-2">
        <Field label={many ? "Fixture" : "Where"}>
          <WhereSelect
            places={many ? [] : options.places}
            fixtures={options.fixtures}
            grouped={options.places}
            empty={many ? "No Fixture" : "Whole House"}
            value={where}
            onChange={(e) => setWhere(e.target.value)}
          />
        </Field>
        <input type="hidden" name="fixtureId" value={fixtureId} />
        {many ? (
          <PlaceChips
            places={options.places}
            chosen={spaceId ? [spaceId] : spaces}
          />
        ) : (
          <>
            {spaceId ? (
              <input type="hidden" name="spaceIds" value={spaceId} />
            ) : null}
            {options.places.length > 1 ? (
              <button
                type="button"
                className={`${chipClass} self-start`}
                onClick={() => setMany(true)}
              >
                <Icon name="plus" className="h-4 w-4 shrink-0" />
                More Rooms
              </button>
            ) : null}
          </>
        )}
      </div>

      {editing ? null : withPart ? (
        <PartPicker
          options={options}
          taken={new Set(fixture?.takes.map((t) => t.name))}
          partId={partId}
          setPartId={setPartId}
          quantity={quantity}
          setQuantity={setQuantity}
          onRemove={() => setWithPart(false)}
        />
      ) : (
        <button
          type="button"
          className={`${chipClass} self-start`}
          onClick={() => setWithPart(true)}
        >
          <Icon name="plus" className="h-4 w-4 shrink-0" />
          What It Takes
        </button>
      )}

      <Field label="How We Do It">
        <TextArea
          name="howTo"
          rows={4}
          defaultValue={initial?.howTo}
          placeholder="Edge the beds first"
        />
      </Field>
      <ContactField
        contacts={options.contacts}
        defaultValue={initial?.contactId}
      />

      <Choices legend="Usually">
        <input type="hidden" name="usually" value={usually} />
        {[
          ...SEASONS.map((s) => ({ value: s.value as string, label: s.label })),
          { value: EVERY, label: "Every…" },
          { value: "", label: "No Set Time" },
        ].map((o) => (
          <button
            key={o.label}
            type="button"
            aria-pressed={usually === o.value}
            className={chipClass}
            onClick={() => {
              setUsually(o.value);
              // Nothing to be reminded of without a time.
              if (!o.value) setRemind("never");
            }}
          >
            {o.label}
          </button>
        ))}
      </Choices>
      {usually === EVERY ? (
        <div className="grid grid-cols-2 gap-3">
          <Field label="Every">
            <TextInput
              name="everyCount"
              inputMode="numeric"
              defaultValue={initial?.everyCount ?? 3}
            />
          </Field>
          <Field label="Weeks, Months or Years">
            <Select
              name="everyUnit"
              defaultValue={initial?.everyUnit ?? "month"}
            >
              {REPEAT_UNITS.map((u) => (
                <option key={u.value} value={u.value}>
                  {u.label}
                </option>
              ))}
            </Select>
          </Field>
        </div>
      ) : null}

      <input type="hidden" name="remind" value={remind} />
      {usually ? (
        <Choices legend="Remind Me">
          {REMINDS.map((r) => (
            <button
              key={r.value}
              type="button"
              aria-pressed={remind === r.value}
              className={chipClass}
              onClick={() => setRemind(r.value)}
            >
              {r.label}
            </button>
          ))}
        </Choices>
      ) : null}
      {remind === "ahead" ? (
        <Field label="Days Ahead">
          <TextInput
            name="remindDays"
            inputMode="numeric"
            defaultValue={initial?.remindDays ?? 14}
          />
        </Field>
      ) : null}
      <SubmitButton>{submit}</SubmitButton>
    </ActionForm>
  );
}

function Choices({
  legend,
  children,
}: {
  legend: string;
  children: ReactNode;
}) {
  return (
    <fieldset>
      <legend className="mb-1.5 text-sm font-medium text-ink-2">
        {legend}
      </legend>
      <div className="flex flex-wrap gap-2">{children}</div>
    </fieldset>
  );
}
