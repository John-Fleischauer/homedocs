"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTransition } from "react";
import { Select } from "./ui/Field";

/** A filter that lives in the URL: picking goes to the page with it set, or without it for "All". */
export function FilterSelect({
  param,
  label,
  all,
  options,
  value,
}: {
  param: string;
  label: string;
  all: string;
  options: { value: string; label: string }[];
  value: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const search = useSearchParams();
  const [pending, start] = useTransition();
  return (
    <Select
      aria-label={label}
      value={value}
      disabled={pending}
      className="min-h-11 min-w-0 flex-1 basis-36 sm:max-w-44"
      onChange={(e) => {
        const next = new URLSearchParams(search);
        if (e.target.value) next.set(param, e.target.value);
        else next.delete(param);
        const q = next.toString();
        start(() => router.push(q ? `${pathname}?${q}` : pathname));
      }}
    >
      <option value="">{all}</option>
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </Select>
  );
}
