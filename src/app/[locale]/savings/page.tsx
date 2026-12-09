import type { Metadata } from "next";
import { hasLocale } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { routing } from "@/i18n/routing";
import { SavingsCalculator } from "@/components/savings-calculator";
import { localeAlternates } from "@/lib/seo";

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/savings">): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) return {};
  const t = await getTranslations({ locale, namespace: "calculator.meta" });
  return {
    title: t("title"),
    description: t("description"),
    alternates: { languages: localeAlternates("/savings") },
  };
}

export default async function SavingsPage({ params }: PageProps<"/[locale]/savings">) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  const t = await getTranslations({ locale, namespace: "calculator" });

  return (
    <main className="mx-auto max-w-4xl px-4 py-10 sm:px-6">
      <div className="max-w-2xl">
        <p className="text-sm font-semibold tracking-wide text-blue-700 uppercase">
          {t("eyebrow")}
        </p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">{t("title")}</h1>
        <p className="mt-4 text-lg leading-relaxed text-slate-600">{t("subtitle")}</p>
      </div>

      <SavingsCalculator />

      <p className="mt-8 max-w-2xl text-xs leading-relaxed text-slate-500">{t("disclaimer")}</p>
    </main>
  );
}
