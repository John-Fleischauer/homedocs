"use client";

import { useActionState, useEffect, useId, useRef, useState } from "react";
import { InlineError } from "@/components/useRun";
import { Button } from "@/components/ui/Button";
import { Select, TextInput } from "@/components/ui/Field";
import type { ActionResult } from "@/lib/web/action";
import { keepFormValues } from "@/lib/keep-form-values";
import { quickAddFixtureAction } from "./actions";

type Opt = { id: string; label: string };

/*
 * The table's last row: name, Tab, Tab, Enter, and the next one. Place, kind
 * and system stay picked, because a desk session is usually one room at a
 * time. Kind and system left alone are guessed from the name.
 */
export function QuickAddRow({
  places,
  kinds,
  systems,
  parts,
  spaceId = "",
}: {
  places: Opt[];
  kinds: string[];
  systems: Opt[];
  parts: Opt[];
  spaceId?: string;
}) {
  const [state, action, pending] = useActionState<ActionResult, FormData>(
    quickAddFixtureAction,
    {},
  );
  const form = useId();
  const [name, setName] = useState("");
  const [part, setPart] = useState("");
  const [system, setSystem] = useState("");
  const nameRef = useRef<HTMLInputElement>(null);
  const seen = useRef<ActionResult | null>(null);
  useEffect(() => {
    if (!state.ok || seen.current === state) return;
    seen.current = state;
     
    setName("");
    setPart("");
    nameRef.current?.focus();
  }, [state]);
  const cell = "px-2 py-2 align-top";
  return (
    <tr>
      <td className={cell}>
        <form id={form} action={action} onReset={keepFormValues} />
        <TextInput
          form={form}
          name="name"
          ref={nameRef}
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="New fixture"
          aria-label="New Fixture"
          required
        />
        <InlineError className="mt-1">{state.error}</InlineError>
      </td>
      <td className={cell}>
        <Select
          form={form}
          name="spaceId"
          aria-label="Place"
          defaultValue={spaceId}
        >
          <option value="">Whole House</option>
          {places.map((p) => (
            <option key={p.id} value={p.id}>
              {p.label}
            </option>
          ))}
        </Select>
      </td>
      <td className={cell}>
        <Select form={form} name="category" aria-label="Kind" defaultValue="">
          <option value="">Kind</option>
          {kinds.map((k) => (
            <option key={k} value={k}>
              {k}
            </option>
          ))}
        </Select>
      </td>
      <td className={cell}>
        <Select
          form={form}
          // Not sent when left alone, which means "guess".
          name={system ? "systemId" : undefined}
          aria-label="System"
          value={system}
          onChange={(e) => setSystem(e.target.value)}
        >
          <option value="">System</option>
          {systems.map((s) => (
            <option key={s.id} value={s.id}>
              {s.label}
            </option>
          ))}
        </Select>
      </td>
      <td className={cell}>
        <Select
          form={form}
          name="supplyId"
          aria-label="Takes"
          value={part}
          onChange={(e) => setPart(e.target.value)}
        >
          <option value="">Part</option>
          {parts.map((p) => (
            <option key={p.id} value={p.id}>
              {p.label}
            </option>
          ))}
        </Select>
      </td>
      <td className={cell} colSpan={2}>
        <Button type="submit" form={form} disabled={pending}>
          {pending ? "Adding…" : "Add"}
        </Button>
      </td>
    </tr>
  );
}
