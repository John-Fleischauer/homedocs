"use client";

/*
 * The signed-in frame. Phone first: a bottom tab bar within thumb reach, with
 * Add Job in the middle because most of what goes in is "just did this". On a
 * wide screen the same places sit in a top bar, with Contacts beside them.
 *
 * House and Work are kept apart on purpose: House is what is true of it, Work
 * is what was done and what is left to do.
 */

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import {
  addJobHref,
  isFocused,
  isWide,
  sectionOf,
  type Section,
} from "@/lib/web/nav";
import { buttonClass } from "./ui/Button";
import { Icon, type IconName } from "./ui/icons";

type Tab = { section: Section; href: string; label: string; icon: IconName };

const HOME: Tab = { section: "home", href: "/", label: "Home", icon: "home" };
const HOUSE: Tab = {
  section: "house",
  href: "/places",
  label: "House",
  icon: "place",
};
const WORK: Tab = {
  section: "work",
  href: "/work",
  label: "Work",
  icon: "check",
};
const CONTACTS: Tab = {
  section: "contacts",
  href: "/contacts",
  label: "Contacts",
  icon: "contact",
};
const GUIDE: Tab = {
  section: "guide",
  href: "/guide",
  label: "Guide",
  icon: "guide",
};

function PhoneTab({ tab, current }: { tab: Tab; current: boolean }) {
  return (
    <li>
      <Link
        href={tab.href}
        aria-current={current ? "page" : undefined}
        className={`flex h-16 flex-col items-center justify-center gap-1 text-[11px] ${
          current ? "font-semibold text-accent" : "font-medium text-ink-3"
        }`}
      >
        <span className="flex h-7 items-center">
          <Icon name={tab.icon} className="h-[22px] w-[22px]" />
        </span>
        {tab.label}
      </Link>
    </li>
  );
}

export function AppShell({
  homeName,
  canEdit,
  children,
}: {
  homeName: string;
  canEdit: boolean;
  children: ReactNode;
}) {
  const pathname = usePathname() ?? "/";
  const section = sectionOf(pathname);
  const addJob = addJobHref(pathname);
  /* Add Job and Finish fill the phone, with their own button at the bottom. */
  const focused = isFocused(pathname);

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="no-print sticky top-0 z-30 hidden border-b border-line bg-card md:block">
        <div className="mx-auto flex min-h-14 max-w-6xl items-center gap-4 px-6 py-1.5">
          <Link
            href="/"
            className="flex min-h-11 min-w-0 items-center wrap-anywhere text-[17px] leading-snug font-semibold text-ink"
          >
            {homeName}
          </Link>
          <nav className="flex shrink-0 items-center gap-1" aria-label="Main">
            {[HOME, HOUSE, WORK, CONTACTS, GUIDE].map((tab) => (
              <Link
                key={tab.href}
                href={tab.href}
                aria-current={section === tab.section ? "page" : undefined}
                className={`flex min-h-10 items-center rounded-control px-3 text-sm font-medium ${
                  section === tab.section
                    ? "bg-accent-soft text-accent"
                    : "text-ink-2 hover:bg-sunk"
                }`}
              >
                {tab.label}
              </Link>
            ))}
          </nav>
          <div className="ml-auto flex shrink-0 items-center gap-1">
            <Link
              href="/search"
              aria-label="Search"
              title="Search"
              className="flex h-11 w-11 items-center justify-center rounded-control text-ink-2 hover:bg-sunk"
            >
              <Icon name="search" />
            </Link>
            <Link
              href="/settings"
              aria-label="Settings"
              title="Settings"
              className="flex h-11 w-11 items-center justify-center rounded-control text-ink-2 hover:bg-sunk"
            >
              <Icon name="settings" />
            </Link>
            {canEdit ? (
              <Link href={addJob} className={buttonClass("primary", "ml-2")}>
                <Icon name="plus" className="h-4 w-4" />
                Add Job
              </Link>
            ) : null}
          </div>
        </div>
      </header>

      <main
        className={`mx-auto flex w-full flex-1 flex-col px-4 pt-4 md:px-6 md:pt-6 md:pb-12 ${
          isWide(pathname) ? "max-w-6xl" : "max-w-3xl"
        } ${focused ? "" : "pb-tabs"}`}
      >
        {children}
      </main>

      {focused ? null : (
        <nav
          aria-label="Main"
          className="no-print fixed inset-x-0 bottom-0 z-30 border-t border-line bg-card md:hidden"
          style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
        >
          <ul
            className={`mx-auto grid max-w-md ${canEdit ? "grid-cols-5" : "grid-cols-4"}`}
          >
            {[HOME, HOUSE].map((tab) => (
              <PhoneTab
                key={tab.href}
                tab={tab}
                current={
                  section === tab.section ||
                  (tab.section === "home" &&
                    (section === "contacts" || section === "settings"))
                }
              />
            ))}
            {canEdit ? (
              <li>
                <Link
                  href={addJob}
                  className="flex h-16 flex-col items-center justify-center gap-1 text-[11px] font-semibold text-accent"
                >
                  <span className="flex h-7 w-11 items-center justify-center rounded-card bg-accent text-accent-ink">
                    <Icon name="plus" />
                  </span>
                  Add Job
                </Link>
              </li>
            ) : null}
            {[WORK, GUIDE].map((tab) => (
              <PhoneTab
                key={tab.href}
                tab={tab}
                current={section === tab.section}
              />
            ))}
          </ul>
        </nav>
      )}
    </div>
  );
}
