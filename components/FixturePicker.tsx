"use client";

import { useState } from "react";
import type { FixtureOpt, Opt } from "@/lib/web/job-options";
import { Field, Select } from "./ui/Field";
import { Icon } from "./ui/icons";

/** Any number of fixtures: the chosen ones with an X, and a list to add from. Posts `fixtureIds`. */
export function FixturePicker({
  places,
  fixtures,
  chosen: first = [],
}: {
  places: Opt[];
  fixtures: FixtureOpt[];
  chosen?: string[];
}) {
  const [chosen, setChosen] = useState(first);
  if (fixtures.length === 0) return null;
  const left = fixtures.filter((f) => !chosen.includes(f.id));
  const groups = [
    { id: "", label: "Whole House" },
    ...places.map((p) => ({ id: p.id, label: p.label })),
  ].map((g) => ({
    ...g,
    items: left.filter((f) => (f.spaceId ?? "") === g.id),
  }));
  return (
    <div className="flex flex-col gap-2">
      {chosen.map((id) => {
        const f = fixtures.find((x) => x.id === id);
        return (
          <div
            key={id}
            className="flex min-h-11 items-center rounded-control border border-line bg-card pl-3"
          >
            <input type="hidden" name="fixtureIds" value={id} />
            <span className="min-w-0 flex-1 wrap-anywhere text-[15px] text-ink">
              {f?.name ?? "Fixture"}{" "}
              <span className="text-sm text-ink-3">{f?.where}</span>
            </span>
            <button
              type="button"
              aria-label={`Remove ${f?.name ?? "Fixture"}`}
              title="Remove"
              className="flex h-11 w-11 shrink-0 items-center justify-center text-ink-3 hover:text-ink"
              onClick={() => setChosen(chosen.filter((x) => x !== id))}
            >
              <Icon name="close" className="h-4 w-4" />
            </button>
          </div>
        );
      })}
      {left.length ? (
        <Field label={chosen.length ? "Another Fixture" : "Fixture"}>
          <Select
            value=""
            onChange={(e) => {
              if (e.target.value) setChosen([...chosen, e.target.value]);
            }}
          >
            <option value="">Choose Fixture</option>
            {groups
              .filter((g) => g.items.length)
              .map((g) => (
                <optgroup key={g.id} label={g.label}>
                  {g.items.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
                </optgroup>
              ))}
          </Select>
        </Field>
      ) : null}
    </div>
  );
}
