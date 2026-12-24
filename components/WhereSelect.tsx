"use client";

import type { ComponentProps } from "react";
import type { FixtureOpt, Opt } from "@/lib/web/job-options";
import { Select } from "./ui/Field";

/*
 * Where a job is, in one pick: each room with the things in it under it, so
 * "Ceiling Fan" is one choice and not a place and then a fixture. The value is
 * `space:<id>` or `fixture:<id>`; whole-house fixtures come first.
 */
export function WhereSelect({
  places,
  fixtures,
  grouped = places,
  empty = "Choose Where",
  ...props
}: ComponentProps<"select"> & {
  places: Opt[];
  fixtures: FixtureOpt[];
  /** Every place, for headings, when the places themselves aren't offered. */
  grouped?: Opt[];
  empty?: string;
}) {
  const house = fixtures.filter((f) => !f.spaceId);
  return (
    <Select {...props}>
      <option value="">{empty}</option>
      {house.length ? (
        <optgroup label="Whole House">
          {house.map((f) => (
            <option key={f.id} value={`fixture:${f.id}`}>
              {f.name}
            </option>
          ))}
        </optgroup>
      ) : null}
      {grouped.map((p) => {
        const itself = places.some((x) => x.id === p.id);
        const here = fixtures.filter((f) => f.spaceId === p.id);
        return itself || here.length ? (
          <optgroup key={p.id} label={p.label}>
            {itself ? (
              <option value={`space:${p.id}`}>
                {p.label.split(" › ").at(-1)}
              </option>
            ) : null}
            {here.map((f) => (
              <option key={f.id} value={`fixture:${f.id}`}>
                {f.name}
              </option>
            ))}
          </optgroup>
        ) : null;
      })}
    </Select>
  );
}
