/*
 * Where a page sits: which tab is lit, and what Add Job starts from. Pure, so
 * the shell and the tests read the same rules.
 */

export type Section =
  "home" | "house" | "work" | "contacts" | "guide" | "settings";

const PREFIXES: [prefix: string, section: Section][] = [
  ["/places", "house"],
  ["/systems", "house"],
  ["/fixtures", "house"],
  ["/parts", "house"],
  ["/upkeep", "house"],
  ["/use", "house"],
  ["/work", "work"],
  ["/contacts", "contacts"],
  ["/guide", "guide"],
  ["/share", "guide"],
  ["/settings", "settings"],
  ["/family", "settings"],
  ["/deleted", "settings"],
];

export function sectionOf(pathname: string): Section | null {
  if (pathname === "/") return "home";
  const hit = PREFIXES.find(
    ([p]) => pathname === p || pathname.startsWith(`${p}/`),
  );
  return hit?.[1] ?? null;
}

const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";

/* On a fixture's page, "Add Job" is nearly always about that fixture. */
const ABOUT: [path: string, param: string][] = [
  ["places", "space"],
  ["fixtures", "fixture"],
  ["parts", "part"],
  ["contacts", "contact"],
  ["upkeep", "upkeep"],
];

export function addJobHref(pathname: string): string {
  for (const [path, param] of ABOUT) {
    const id = new RegExp(`^/${path}/(${UUID})(?:/|$)`, "i").exec(
      pathname,
    )?.[1];
    if (id) return `/work/new?${param}=${id}`;
  }
  return "/work/new";
}

/** Pages that are one thing to do and a button: no tab bar on a phone. */
export function isFocused(pathname: string): boolean {
  return (
    pathname === "/work/new" ||
    new RegExp(`^/work/${UUID}/finish$`, "i").test(pathname)
  );
}

/** Tables get the whole width of a desktop; everything else reads better narrow. */
export function isWide(pathname: string): boolean {
  return pathname === "/fixtures";
}
