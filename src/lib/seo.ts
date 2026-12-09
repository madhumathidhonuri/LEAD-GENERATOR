import { routing } from "@/i18n/routing";

/**
 * Build hreflang alternates for a locale-agnostic path like "/products/gps-tracker".
 * Requires NEXT_PUBLIC_SITE_URL (defaults to http://localhost:3000).
 */
export function localeAlternates(path: string) {
  const base = (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/$/, "");
  const languages: Record<string, string> = {};
  for (const locale of routing.locales) {
    languages[locale] = `${base}/${locale}${path}`;
  }
  languages["x-default"] = `${base}/${routing.defaultLocale}${path}`;
  return languages;
}
