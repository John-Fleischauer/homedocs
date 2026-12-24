"use client";

import type { JobOptions } from "@/lib/web/job-options";
import { Select, TextInput } from "./ui/Field";
import { Icon } from "./ui/icons";

const NEW_PART = "new";

/*
 * One part and how many, with what the fixture takes now at the top of the
 * list. Posts `partId` (or `partName` for something not in Parts), `quantity`
 * and `unit`.
 */
export function PartPicker({
  options,
  taken,
  partId,
  setPartId,
  quantity,
  setQuantity,
  onRemove,
}: {
  options: JobOptions;
  taken: Set<string>;
  partId: string;
  setPartId: (id: string) => void;
  /** As typed, so "1.5" can be: "1." is on the way there. */
  quantity: string;
  setQuantity: (n: string) => void;
  onRemove: () => void;
}) {
  const typing = partId === NEW_PART || options.parts.length === 0;
  const rest = options.parts.filter((p) => !taken.has(p.label));
  const here = options.parts.filter((p) => taken.has(p.label));
  const kinds = [...new Set(rest.map((p) => p.kind))];
  const part = options.parts.find((p) => p.id === partId);
  const count = Number(quantity) || 0;
  const step =
    "flex h-11 w-11 shrink-0 items-center justify-center text-ink-2 hover:bg-sunk disabled:opacity-50";
  return (
    <div className="flex flex-col gap-2 rounded-card border border-line bg-card p-3">
      <div className="-my-2 flex items-center justify-between gap-2">
        <span className="text-sm font-semibold text-ink">Part</span>
        <button
          type="button"
          className="min-h-11 text-sm font-medium text-accent"
          onClick={onRemove}
        >
          Remove
        </button>
      </div>
      {options.parts.length ? (
        <Select
          name={typing ? undefined : "partId"}
          aria-label="Part"
          value={partId}
          onChange={(e) => setPartId(e.target.value)}
        >
          <option value="">Choose Part</option>
          {here.length ? (
            <optgroup label="Takes Now">
              {here.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </optgroup>
          ) : null}
          <option value={NEW_PART}>Something Else…</option>
          {kinds.map((k) => (
            <optgroup key={k} label={k}>
              {rest
                .filter((p) => p.kind === k)
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
            </optgroup>
          ))}
        </Select>
      ) : null}
      {typing ? (
        <TextInput
          name="partName"
          aria-label="Part Name"
          placeholder="Toilet flapper"
        />
      ) : null}
      <div className="flex items-center gap-3">
        <div className="flex items-center overflow-hidden rounded-control border border-line">
          <button
            type="button"
            aria-label="One Fewer"
            className={step}
            disabled={count <= 1}
            onClick={() => setQuantity(String(Math.max(1, count - 1)))}
          >
            <Icon name="minus" className="h-4 w-4" />
          </button>
          <input
            name="quantity"
            aria-label="How Many"
            inputMode="decimal"
            value={quantity}
            onChange={(e) => setQuantity(e.target.value.replace(/[^\d.]/g, ""))}
            className="h-11 w-14 border-x border-line bg-card text-center text-[16px] text-ink focus:outline-2 focus:-outline-offset-2 focus:outline-accent"
          />
          <button
            type="button"
            aria-label="One More"
            className={step}
            onClick={() => setQuantity(String(count + 1))}
          >
            <Icon name="plus" className="h-4 w-4" />
          </button>
        </div>
        {part && part.units.length > 1 ? (
          <Select name="unit" aria-label="Unit" className="min-w-0 flex-1">
            {part.units.map((u) => (
              <option key={u} value={u}>
                {u}
              </option>
            ))}
          </Select>
        ) : part?.units[0] ? (
          <input type="hidden" name="unit" value={part.units[0]} />
        ) : null}
      </div>
    </div>
  );
}
