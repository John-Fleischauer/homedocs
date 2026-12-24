import Link from "next/link";
import type { ReactNode } from "react";

/* Switching between views of one page, each its own URL. Equal widths, so no
   label is squeezed to fit another. */
export function Tabs({
  label,
  tabs,
  current,
}: {
  label: string;
  tabs: { key: string; href: string; label: ReactNode }[];
  current: string;
}) {
  return (
    <nav
      aria-label={label}
      className="mb-2 flex overflow-hidden rounded-card border border-line bg-card"
    >
      {tabs.map((t) => (
        <Link
          key={t.key}
          href={t.href}
          aria-current={t.key === current ? "page" : undefined}
          className={`flex min-h-11 min-w-0 flex-1 basis-auto items-center justify-center px-1 text-center text-[13px] sm:text-sm focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent ${
            t.key === current
              ? "bg-accent-soft font-semibold text-accent"
              : "font-medium text-ink-2 hover:bg-sunk"
          }`}
        >
          {t.label}
        </Link>
      ))}
    </nav>
  );
}
