import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { hasLocale } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { routing } from "@/i18n/routing";
import { AREAS, getArea } from "@/lib/locations";
import { LeadForm } from "@/components/lead-form";
import { FaqJsonLd } from "@/components/json-ld";
import { localeAlternates } from "@/lib/seo";
import type { StateName } from "@/lib/lead-schema";
import { STATES } from "@/lib/lead-schema";

export function generateStaticParams() {
  return routing.locales.flatMap((locale) => AREAS.map((a) => ({ locale, slug: a.slug })));
}

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/areas/[slug]">): Promise<Metadata> {
  const { locale, slug } = await params;
  const area = getArea(slug);
  if (!area || !hasLocale(routing.locales, locale)) return {};

  const t = await getTranslations({ locale, namespace: "areaPages.meta" });
  const title = t("title", { name: area.name });
  const description = t("description", { name: area.name, state: area.state });
  return {
    title,
    description,
    alternates: { languages: localeAlternates(`/areas/${area.slug}`) },
  };
}

export default async function AreaPage({ params }: PageProps<"/[locale]/areas/[slug]">) {
  const { locale, slug } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  const area = getArea(slug);
  if (!area) notFound();

  setRequestLocale(locale);
  const t = await getTranslations({ locale, namespace: "areaPages" });

  const isCity = area.kind === "city";
  const stateName = (STATES as readonly string[]).includes(area.state)
    ? (area.state as StateName)
    : undefined;

  const benefits = [0, 1, 2].map((i) => t(`benefits.${i}`));
  const faqs = [0, 1].map((i) => ({ q: t(`faq.${i}.q`, { name: area.name }), a: t(`faq.${i}.a`) }));

  return (
    <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <FaqJsonLd faqs={faqs} />

      <div className="max-w-3xl">
        <p className="text-sm font-semibold tracking-wide text-blue-700 uppercase">
          {t("eyebrow", { kind: isCity ? t("cityKind") : t("stateKind") })}
        </p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">
          {t("title", { name: area.name })}
        </h1>
        <p className="mt-4 text-lg leading-relaxed text-slate-600">{area.intro}</p>
      </div>

      {/* Local benefits */}
      <section className="mt-10">
        <h2 className="text-2xl font-bold">{t("benefitsTitle")}</h2>
        <div className="mt-5 grid gap-4 sm:grid-cols-3">
          {benefits.map((b, i) => (
            <div key={i} className="rounded-xl border border-slate-200 bg-white p-5">
              <p className="text-sm leading-relaxed text-slate-700">{b}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Service coverage note */}
      <section className="mt-10 max-w-3xl rounded-xl bg-blue-50 p-6">
        <h2 className="text-lg font-semibold text-blue-900">{t("coverageTitle")}</h2>
        <p className="mt-2 text-sm leading-relaxed text-blue-900/80">{t("coverageText")}</p>
      </section>

      {/* FAQ */}
      <section className="mt-12 max-w-3xl">
        <h2 className="text-2xl font-bold">{t("faqTitle")}</h2>
        <div className="mt-5 space-y-3">
          {faqs.map((f, i) => (
            <details
              key={i}
              className="group rounded-xl border border-slate-200 bg-white p-5 open:shadow-sm"
            >
              <summary className="cursor-pointer list-none font-semibold marker:hidden">
                <span className="mr-2 inline-block transition group-open:rotate-90">›</span>
                {f.q}
              </summary>
              <p className="mt-3 text-sm leading-relaxed text-slate-600">{f.a}</p>
            </details>
          ))}
        </div>
      </section>

      {/* Lead form prefilled with location */}
      <section className="mt-14">
        <LeadForm
          source="area-page"
          defaults={{
            state: stateName,
            city: isCity ? area.name : undefined,
          }}
        />
      </section>
    </main>
  );
}
