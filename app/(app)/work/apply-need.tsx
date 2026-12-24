"use client";

import { ActionForm } from "@/components/ActionForm";
import { SubmitButton } from "@/components/ui/Field";
import type { ActionResult } from "@/lib/web/action";

export function ApplyNeed({
  action,
  need,
  unit,
}: {
  action: () => Promise<ActionResult>;
  need: number;
  unit: string;
}) {
  return (
    <ActionForm action={action} className="mt-2 flex flex-col gap-2">
      <SubmitButton variant="secondary" pendingText="Saving…">
        Set Amount Needed to {need} {unit}
      </SubmitButton>
    </ActionForm>
  );
}
