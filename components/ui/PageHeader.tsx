import Link from "next/link";
import type { ReactNode } from "react";
import { buttonClass } from "./Button";
import { Icon } from "./icons";

export function PageHeader({
  title,
  subtitle,
  back,
  actions,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  back?: { href: string; label: string };
  actions?: ReactNode;
}) {
  return (
    <header className="mb-4">
      {back ? (
        <Link
          href={back.href}
          className="-ml-1 -mt-1 inline-flex min-h-11 min-w-11 items-center gap-1 wrap-anywhere text-sm font-medium text-accent"
        >
          <Icon name="back" className="h-4 w-4 shrink-0" />
          {back.label}
        </Link>
      ) : null}
      <div className="flex min-h-11 items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="wrap-anywhere text-[22px] leading-tight font-semibold text-ink">
            {title}
          </h1>
          {subtitle ? (
            <p className="mt-0.5 wrap-anywhere text-sm text-ink-3">
              {subtitle}
            </p>
          ) : null}
        </div>
        {actions ? (
          <div className="flex shrink-0 items-center gap-2">{actions}</div>
        ) : null}
      </div>
    </header>
  );
}

/** Every record's Edit, in one place on the page and one size. */
export function EditLink({ href, what }: { href: string; what?: string }) {
  return (
    <Link
      href={href}
      aria-label={what ? `Edit ${what}` : undefined}
      className={buttonClass("secondary")}
    >
      Edit
    </Link>
  );
}

/** A focused page's way out, on the right where a sheet's X is. */
export function CloseLink({ href }: { href: string }) {
  return (
    <Link
      href={href}
      aria-label="Close"
      title="Close"
      className="-mr-2 flex h-11 w-11 items-center justify-center rounded-control text-ink-3 hover:bg-sunk"
    >
      <Icon name="close" />
    </Link>
  );
}

export function SearchLink() {
  return (
    <Link
      href="/search"
      aria-label="Search"
      title="Search"
      className="flex h-11 w-11 items-center justify-center rounded-control text-ink-2 hover:bg-sunk md:hidden"
    >
      <Icon name="search" />
    </Link>
  );
}
