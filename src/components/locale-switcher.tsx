"use client";

import { useLocale, useTranslations } from "next-intl";
import { Link, usePathname } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";

const labels: Record<string, string> = {
  en: "English",
  te: "తెలుగు",
  ta: "தமிழ்",
};

export function LocaleSwitcher() {
  const pathname = usePathname();
  const locale = useLocale();
  const t = useTranslations("nav");

  return (
    <nav aria-label={t("admin")} className="flex items-center gap-1 text-xs">
      {routing.locales.map((l) => (
        <Link
          key={l}
          href={pathname}
          locale={l}
          className={`rounded px-2 py-1 ${l === locale ? "font-semibold text-white" : "opacity-60 hover:opacity-100"}`}
          aria-current={l === locale ? "true" : undefined}
        >
          {labels[l]}
        </Link>
      ))}
    </nav>
  );
}
