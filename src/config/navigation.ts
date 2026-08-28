export const PRIMARY_NAV = [
  { id: "home", href: "/home" },
  { id: "people", href: "/people" },
  { id: "kameti", href: "/kameti" },
  { id: "loans", href: "/loans" },
  { id: "more", href: "/more" },
] as const;

export type PrimaryNavItem = (typeof PRIMARY_NAV)[number];
export type PrimaryNavId = PrimaryNavItem["id"];

/**
 * Builds a locale-prefixed path from a primary (or absolute app) href.
 * Accepts hrefs like `/home` or `home`.
 */
export function localeHref(locale: string, href: string): string {
  const normalized = href.startsWith("/") ? href : `/${href}`;
  return `/${locale}${normalized}`;
}

/**
 * Returns the primary nav section for a pathname such as `/en/kameti/cycles`.
 */
export function activePrimaryNavId(pathname: string): PrimaryNavId | null {
  const segments = pathname.split("/").filter(Boolean);
  if (segments.length < 2) {
    return null;
  }

  const withoutLocale = `/${segments.slice(1).join("/")}`;

  for (const item of PRIMARY_NAV) {
    if (
      withoutLocale === item.href ||
      withoutLocale.startsWith(`${item.href}/`)
    ) {
      return item.id;
    }
  }

  return null;
}

export function isPrimaryNavActive(
  pathname: string,
  navId: PrimaryNavId,
): boolean {
  return activePrimaryNavId(pathname) === navId;
}
