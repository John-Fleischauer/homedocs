import type { ReactNode } from "react";
import { Icon } from "./ui/icons";

/*
 * The rarer fields of a form, behind one tap. A native <details>: what's
 * inside is still posted while it is closed, so a value filled in before
 * (a series' places) is never lost by not opening it.
 */
export function MoreOptions({
  open = false,
  children,
}: {
  open?: boolean;
  children: ReactNode;
}) {
  return (
    <details open={open} className="group">
      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-1 text-sm font-medium text-accent [&::-webkit-details-marker]:hidden">
        <Icon
          name="chevron"
          className="h-4 w-4 shrink-0 transition-transform group-open:rotate-90"
        />
        More Options
      </summary>
      <div className="mt-2 flex flex-col gap-4">{children}</div>
    </details>
  );
}
