"use client";

import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { siteConfig } from "@/lib/site-config";

export function SiteHeader() {
  const t = useTranslations("nav");

  return (
    <header className="sticky top-0 z-10 border-b border-slate-200 bg-white/90 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3 sm:px-6">
        <Link href="/" className="text-lg font-bold text-blue-800">
          {siteConfig.companyName}
        </Link>
        <nav className="hidden items-center gap-6 text-sm font-medium text-slate-600 md:flex">
          <a href="#benefits" className="hover:text-blue-800">
            {t("benefits")}
          </a>
          <a href="#products" className="hover:text-blue-800">
            {t("products")}
          </a>
          <a href="#faq" className="hover:text-blue-800">
            {t("faq")}
          </a>
          <a href="#lead-form" className="hover:text-blue-800">
            {t("contact")}
          </a>
        </nav>
        <div className="flex items-center gap-3">
          <a
            href={siteConfig.phoneHref}
            className="hidden text-sm font-semibold text-blue-800 sm:inline"
          >
            {siteConfig.phone}
          </a>
          <a
            href="#lead-form"
            className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-600"
          >
            {t("cta")}
          </a>
        </div>
      </div>
    </header>
  );
}
