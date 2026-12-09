import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { hasLocale } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { routing } from "@/i18n/routing";
import { siteConfig } from "@/lib/site-config";
import { localeAlternates } from "@/lib/seo";

const SECTIONS = 6;

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/privacy">): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) return {};
  const t = await getTranslations({ locale, namespace: "legal.privacy" });
  return {
    title: t("title"),
    description: t("metaDescription"),
    alternates: { languages: localeAlternates("/privacy") },
  };
}

export default async function PrivacyPage({ params }: PageProps<"/[locale]/privacy">) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  const t = await getTranslations({ locale, namespace: "legal.privacy" });

  return (
    <LegalLayout title={t("title")} updated={t("lastUpdated")} draft={t("draftNotice")}>
      <p className="text-slate-600">{t("intro")}</p>
      {Array.from({ length: SECTIONS }, (_, i) => (
        <section key={i} className="mt-6">
          <h2 className="text-lg font-semibold">{t(`sections.${i}.heading`)}</h2>
          <p className="mt-2 text-sm leading-relaxed text-slate-600">
            {t(`sections.${i}.body`)}
          </p>
        </section>
      ))}
      <p className="mt-8 text-sm text-slate-500">
        {siteConfig.companyName} · {siteConfig.email}
      </p>
    </LegalLayout>
  );
}

export function LegalLayout({
  title,
  updated,
  draft,
  children,
}: {
  title: string;
  updated: string;
  draft: string;
  children: React.ReactNode;
}) {
  return (
    <main className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
      <h1 className="text-3xl font-bold tracking-tight">{title}</h1>
      <p className="mt-2 text-sm text-slate-500">{updated}</p>
      <div className="mt-4 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
        {draft}
      </div>
      <div className="mt-8">{children}</div>
    </main>
  );
}
