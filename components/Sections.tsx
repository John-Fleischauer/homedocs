"use client";

import { Fragment, useEffect, useRef, useState, type ReactNode } from "react";
import { chipClass } from "./ui/chip";
import { Icon } from "./ui/icons";

export type SectionItem = {
  key: string;
  /** What the chip adds: "Checklist". */
  label: string;
  node: ReactNode;
  /** Nothing in it yet: a chip instead of a heading over nothing. */
  empty?: boolean;
  /** A chip of its own, for one that acts at once (Add Photo). */
  chip?: ReactNode;
};

/*
 * A record's sections in their order, with the ones that have nothing in them
 * as "+ Checklist" chips on one line at the end. A bulb's page stays a few
 * lines long; a remodel's has everything one tap away.
 */
export function Sections({
  items,
  canEdit,
}: {
  items: SectionItem[];
  canEdit: boolean;
}) {
  const [opened, setOpened] = useState<string[]>([]);
  const last = useRef<HTMLDivElement>(null);
  const latest = opened.at(-1);
  useEffect(() => {
    if (!latest) return;
    const field = last.current?.querySelector<HTMLElement>(
      "input:not([type=hidden]):not(.hidden), select, textarea, button",
    );
    field?.focus({ preventScroll: true });
    last.current?.scrollIntoView({ block: "nearest" });
  }, [latest]);
  const waiting = canEdit
    ? items.filter((i) => i.empty && !opened.includes(i.key))
    : [];
  return (
    <>
      {items.map((i) => {
        if (i.empty && !opened.includes(i.key)) return null;
        return i.key === latest ? (
          <div key={i.key} ref={last}>
            {i.node}
          </div>
        ) : (
          <Fragment key={i.key}>{i.node}</Fragment>
        );
      })}
      {waiting.length ? (
        <div className="mt-4 flex flex-wrap items-start gap-2">
          {waiting.map((i) =>
            i.chip ? (
              <Fragment key={i.key}>{i.chip}</Fragment>
            ) : (
              <button
                key={i.key}
                type="button"
                className={chipClass}
                onClick={() => setOpened([...opened, i.key])}
              >
                <Icon name="plus" className="h-4 w-4 shrink-0" />
                {i.label}
              </button>
            ),
          )}
        </div>
      ) : null}
    </>
  );
}
