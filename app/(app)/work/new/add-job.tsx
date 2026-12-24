"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, type ReactNode } from "react";
import { ActionForm } from "@/components/ActionForm";
import { PartPicker } from "@/components/PartPicker";
import { PlaceChips } from "@/components/PlaceChips";
import { UPLOAD_FAILED, uploadFiles } from "@/components/upload";
import { WhereSelect } from "@/components/WhereSelect";
import { chipClass } from "@/components/ui/chip";
import {
  Field,
  Select,
  SubmitButton,
  TextArea,
  TextInput,
} from "@/components/ui/Field";
import { Icon } from "@/components/ui/icons";
import { jobTitle, KINDS, type Kind } from "@/lib/projects/title";
import type { ActionResult } from "@/lib/web/action";
import { localDay } from "@/lib/web/format";
import type { JobOptions } from "@/lib/web/job-options";
import { createJobAction } from "../actions";

/*
 * One way to add work. A bulb is two taps and Save: where, Replaced, and the
 * part it takes is already there. Everything else a job can have is a "+" away,
 * and the bigger things (quotes, materials, updates) wait on the job's page.
 */

export type State = "done" | "in_progress" | "planning";

const STATES: { value: State; label: string }[] = [
  { value: "done", label: "Done" },
  { value: "in_progress", label: "In Progress" },
  { value: "planning", label: "To Do" },
];

const OTHER = "other";

export type AddJobInitial = {
  state: State;
  spaceId?: string;
  fixtureId?: string;
  partId?: string;
  contactId?: string;
  /** Starting a round of an upkeep: its name, and what it brings. */
  upkeep?: { id: string; title: string; brings: string; where: string };
};

type Extra = "date" | "who" | "cost" | "note" | "next" | "steps" | "rooms";

export function AddJob({
  options,
  initial,
}: {
  options: JobOptions;
  initial: AddJobInitial;
}) {
  const router = useRouter();
  const { upkeep } = initial;
  const [state, setState] = useState<State>(initial.state);
  const [where, setWhere] = useState(
    initial.fixtureId
      ? `fixture:${initial.fixtureId}`
      : initial.spaceId
        ? `space:${initial.spaceId}`
        : "",
  );
  const [changing, setChanging] = useState(!where);
  const [kind, setKind] = useState<Kind | typeof OTHER | null>(
    initial.partId ? "replace" : null,
  );
  const fixtureId = where.startsWith("fixture:") ? where.slice(8) : "";
  const spaceId = where.startsWith("space:") ? where.slice(6) : "";
  const fixture = options.fixtures.find((f) => f.id === fixtureId);
  const place = options.places.find((p) => p.id === spaceId);
  const whereName = fixture?.name ?? place?.label.split(" › ").at(-1) ?? "";

  const usual = (id: string) => {
    const takes = options.fixtures.find((f) => f.id === id)?.takes[0];
    const part = takes && options.parts.find((p) => p.label === takes.name);
    return part
      ? {
          id: part.id,
          quantity: takes.quantity ? String(Number(takes.quantity)) : "1",
        }
      : null;
  };
  const first = initial.partId
    ? {
        id: initial.partId,
        quantity:
          fixtureId && usual(fixtureId)?.id === initial.partId
            ? usual(fixtureId)!.quantity
            : "1",
      }
    : null;
  const [partId, setPartId] = useState(first?.id ?? "");
  const [quantity, setQuantity] = useState(first?.quantity ?? "1");
  const [withPart, setWithPart] = useState(Boolean(first));
  /* The part is there because the fixture takes it, not because somebody picked it. */
  const [filled, setFilled] = useState(Boolean(first && fixtureId));
  const part = options.parts.find((p) => p.id === partId);
  /* The parts it takes now, then everything else we know about. */
  const taken = new Set(fixture?.takes.map((t) => t.name));

  const [typed, setTyped] = useState<string | null>(null);
  const suggested =
    upkeep?.title ??
    jobTitle({
      kind: kind === OTHER ? null : kind,
      done: state === "done",
      where: whereName,
      part: withPart ? part : null,
      quantity: Number(quantity) || 1,
    });
  const title = typed ?? suggested;

  const [open, setOpen] = useState<Extra[]>(initial.contactId ? ["who"] : []);
  const has = (e: Extra) => open.includes(e);
  const add = (e: Extra) => setOpen((now) => [...now, e]);

  const files = useRef<HTMLInputElement>(null);
  const [photos, setPhotos] = useState<File[]>([]);
  const [uploading, setUploading] = useState(false);
  /* Saved, and on the way to the job: a second tap would save it again. */
  const [leaving, setLeaving] = useState(false);
  /* The job was saved but a photo wasn't: go to it, where it can be added again. */
  const [saved, setSaved] = useState<{ to: string; error: string } | null>(
    null,
  );

  const done = state === "done";
  const chip = (e: Extra, label: string) =>
    has(e) ? null : (
      <button
        key={e}
        type="button"
        className={chipClass}
        onClick={() => add(e)}
      >
        <Icon name="plus" className="h-4 w-4 shrink-0" />
        {label}
      </button>
    );

  const pickKind = (next: Kind | typeof OTHER) => {
    setKind(next);
    if (next === "replace" && !withPart && fixtureId) {
      const u = usual(fixtureId);
      if (u) {
        setPartId(u.id);
        setQuantity(u.quantity);
        setWithPart(true);
        setFilled(true);
      }
    }
  };
  const pickWhere = (next: string) => {
    setWhere(next);
    if (next) setChanging(false);
    /* A part filled in from the last fixture isn't what this one takes; one
       somebody picked, or came here from, stays. */
    const u = next.startsWith("fixture:") ? usual(next.slice(8)) : null;
    if (kind === "replace" && (filled || !partId)) {
      setPartId(u?.id ?? "");
      setQuantity(u?.quantity ?? "1");
      setWithPart(Boolean(u));
      setFilled(Boolean(u));
    }
  };

  const onSuccess = async (result: ActionResult) => {
    const to = result.to ?? `/work/${result.id}`;
    setLeaving(true);
    if (photos.length && result.id) {
      setUploading(true);
      try {
        await uploadFiles(`project:${result.id}`, photos);
      } catch (err) {
        setUploading(false);
        setSaved({
          to: `/work/${result.id}`,
          error: err instanceof Error ? err.message : UPLOAD_FAILED,
        });
        return;
      }
    }
    router.push(to);
  };

  if (saved)
    return (
      <div className="flex flex-col gap-3">
        <p
          role="alert"
          className="rounded-control bg-warn-soft px-3 py-2 text-sm text-warn"
        >
          Job saved. Photo not added: {saved.error}
        </p>
        <button
          type="button"
          className="inline-flex min-h-11 items-center self-start text-sm font-medium text-accent"
          onClick={() => router.push(saved.to)}
        >
          Open Job
        </button>
      </div>
    );

  return (
    <ActionForm
      action={createJobAction}
      onSuccess={onSuccess}
      className="flex flex-1 flex-col gap-4"
    >
      <Segments
        label="Status"
        value={state}
        options={STATES}
        onChange={setState}
      />
      <input type="hidden" name="status" value={state} />
      {upkeep ? (
        <>
          <input type="hidden" name="seriesId" value={upkeep.id} />
          <div className="rounded-card border border-line bg-card px-3 py-2.5">
            <p className="wrap-anywhere text-[15px] font-medium text-ink">
              {upkeep.where || "Upkeep"}
            </p>
            {upkeep.brings ? (
              <p className="wrap-anywhere text-[13px] text-ink-3">
                {upkeep.brings}
              </p>
            ) : null}
          </div>
        </>
      ) : (
        <>
          <div>
            <Label>Where</Label>
            {changing ? (
              <WhereSelect
                aria-label="Where"
                places={options.places}
                fixtures={options.fixtures}
                value={where}
                onChange={(e) => pickWhere(e.target.value)}
              />
            ) : (
              <div className="flex min-h-14 items-center gap-2 rounded-card border border-line bg-card py-1.5 pr-1 pl-3">
                <span className="min-w-0 flex-1">
                  <span className="block wrap-anywhere text-[15px] font-medium text-ink">
                    {whereName}
                  </span>
                  {fixture ? (
                    <span className="block wrap-anywhere text-[13px] text-ink-3">
                      {fixture.where}
                    </span>
                  ) : null}
                </span>
                <button
                  type="button"
                  className="min-h-11 shrink-0 px-2 text-sm font-medium text-accent"
                  onClick={() => setChanging(true)}
                >
                  Change
                </button>
              </div>
            )}
            {fixtureId ? (
              <input type="hidden" name="fixtureIds" value={fixtureId} />
            ) : null}
            {spaceId ? (
              <input type="hidden" name="spaceIds" value={spaceId} />
            ) : null}
          </div>

          <fieldset>
            <legend className="mb-1.5 text-sm font-semibold text-ink">
              What
            </legend>
            <div className="flex flex-wrap gap-2">
              {KINDS.map((k) => (
                <button
                  key={k.key}
                  type="button"
                  aria-pressed={kind === k.key}
                  className={chipClass}
                  onClick={() => pickKind(k.key)}
                >
                  {done ? k.done : k.todo}
                </button>
              ))}
              <button
                type="button"
                aria-pressed={kind === OTHER}
                className={chipClass}
                onClick={() => pickKind(OTHER)}
              >
                Other
              </button>
            </div>
          </fieldset>
        </>
      )}

      <Field label="Name">
        <TextInput
          name="title"
          value={title}
          onChange={(e) => setTyped(e.target.value)}
          // Emptied on purpose: back to the suggestion when they leave it.
          onBlur={() => {
            if (typed?.trim() === "") setTyped(null);
          }}
          placeholder={done ? "Fixed the gate latch" : "Fix the gate latch"}
          required
        />
      </Field>

      {upkeep ? null : withPart ? (
        <PartPicker
          options={options}
          taken={taken}
          partId={partId}
          setPartId={(id) => {
            setPartId(id);
            setFilled(false);
          }}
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
          Part or Material
        </button>
      )}

      {has("date") ? (
        <Field label={done ? "Date" : "Target Date"}>
          <TextInput
            name={done ? "doneOn" : "targetDate"}
            type="date"
            defaultValue={done ? localDay() : ""}
          />
        </Field>
      ) : null}
      {has("who") ? (
        <Field label={done ? "Who Did It" : "Who’s Doing It"}>
          <Select name="contactId" defaultValue={initial.contactId ?? ""}>
            <option value="">Us</option>
            {options.contacts.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </Select>
        </Field>
      ) : null}
      {has("cost") ? (
        <Field label={done ? "Cost" : "Budget"}>
          <TextInput
            name={done ? "cost" : "budget"}
            inputMode="decimal"
            placeholder="$"
          />
        </Field>
      ) : null}
      {has("note") ? (
        <Field label="Note">
          <TextArea name="summary" />
        </Field>
      ) : null}
      {has("next") ? (
        <Field label="Next Time">
          <TextArea
            name="nextTime"
            rows={2}
            placeholder="Needs the tall ladder"
          />
        </Field>
      ) : null}

      <div>
        {done && !has("date") && !has("who") ? (
          <p className="mb-2 text-sm text-ink-3">Today · Us</p>
        ) : null}
        <div className="flex flex-wrap gap-2">
          {chip("date", done ? "Date" : "Target Date")}
          {chip("who", "Who")}
          {chip("cost", done ? "Cost" : "Budget")}
          {/* No name: photos go to their own route once the job has an id. */}
          <input
            ref={files}
            type="file"
            accept="image/*,application/pdf"
            multiple
            className="hidden"
            aria-label="Photo"
            onChange={(e) => setPhotos([...(e.target.files ?? [])])}
          />
          <button
            type="button"
            aria-pressed={photos.length > 0}
            className={chipClass}
            onClick={() => files.current?.click()}
          >
            <Icon name="camera" className="h-4 w-4 shrink-0" />
            {photos.length === 0
              ? "Photo"
              : photos.length === 1
                ? "1 Photo"
                : `${photos.length} Photos`}
          </button>
          {chip("note", "Note")}
          {done ? chip("next", "Next Time") : null}
        </div>
      </div>

      {upkeep ? null : (
        <div className="flex flex-col gap-3">
          {has("steps") ? (
            <Field label="Checklist" hint="One step on each line">
              <TextArea name="steps" rows={4} />
            </Field>
          ) : null}
          {has("rooms") ? <PlaceChips places={options.places} /> : null}
          {has("steps") && has("rooms") ? null : (
            <div>
              <Label>Bigger Job?</Label>
              <div className="flex flex-wrap gap-2">
                {chip("steps", "Checklist")}
                {options.places.length ? chip("rooms", "More Rooms") : null}
              </div>
            </div>
          )}
        </div>
      )}

      <div className="sticky bottom-0 -mx-4 mt-auto border-t border-line bg-card px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] md:static md:mx-0 md:mt-0 md:border-0 md:bg-page md:px-0">
        <SubmitButton className="w-full md:w-auto" disabled={leaving}>
          {uploading ? "Adding Photos…" : "Save"}
        </SubmitButton>
      </div>
    </ActionForm>
  );
}

function Label({ children }: { children: ReactNode }) {
  return <p className="mb-1.5 text-sm font-semibold text-ink">{children}</p>;
}

function Segments<V extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: V;
  options: { value: V; label: string }[];
  onChange: (value: V) => void;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className="flex overflow-hidden rounded-card border border-line bg-card"
    >
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={o.value === value}
          onClick={() => onChange(o.value)}
          className="min-h-11 min-w-0 flex-1 px-1 text-sm font-medium text-ink-2 aria-pressed:bg-accent-soft aria-pressed:font-semibold aria-pressed:text-accent focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent"
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
