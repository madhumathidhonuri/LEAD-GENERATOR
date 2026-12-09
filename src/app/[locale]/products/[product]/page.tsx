import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { hasLocale } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { routing } from "@/i18n/routing";
import { PRODUCT_PAGES, getProductPage } from "@/lib/products";
import { LeadForm } from "@/components/lead-form";
import { FaqJsonLd } from "@/components/json-ld";
import { localeAlternates } from "@/lib/seo";

export function generateStaticParams() {
  return routing.locales.flatMap((locale) =>
    PRODUCT_PAGES.map((p) => ({ locale, product: p.slug })),
  );
}

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/products/[product]">): Promise<Metadata> {
  const { locale, product } = await params;
  const item = getProductPage(product);
  if (!item || !hasLocale(routing.locales, locale)) return {};

  const t = await getTranslations({ locale, namespace: `productPages.${item.slug}` });
  const title = `${t("name")} — ${siteName()}`;
  return {
    title,
    description: t("metaDescription"),
    alternates: { languages: localeAlternates(`/products/${item.slug}`) },
  };
}

function siteName() {
  return "FleetTrack";
}

export default async function ProductPage({ params }: PageProps<"/[locale]/products/[product]">) {
  const { locale, product } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  const item = getProductPage(product);
  if (!item) notFound();

  setRequestLocale(locale);
  const t = await getTranslations({ locale, namespace: `productPages.${item.slug}` });
  const tf = await getTranslations({ locale, namespace: "productPageShared" });

  const features = [0, 1, 2, 3].map((i) => t(`features.${i}`));
  const whoFor = [0, 1, 2].map((i) => t(`whoFor.${i}`));
  const installSteps = [0, 1, 2].map((i) => t(`installSteps.${i}`));
  const faqs = [0, 1, 2].map((i) => ({ q: t(`faq.${i}.q`), a: t(`faq.${i}.a`) }));

  return (
    <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <FaqJsonLd faqs={faqs} />

      {/* Header */}
      <div className="max-w-3xl">
        <p className="text-sm font-semibold tracking-wide text-blue-700 uppercase">
          {tf("eyebrow")}
        </p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">{t("name")}</h1>
        <p className="mt-3 text-lg text-slate-600">{t("tagline")}</p>
      </div>

      {/* Features */}
      <section className="mt-10">
        <h2 className="text-2xl font-bold">{tf("featuresTitle")}</h2>
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          {features.map((f, i) => (
            <div key={i} className="rounded-xl border border-slate-200 bg-white p-5">
              <p className="text-sm leading-relaxed text-slate-700">{f}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Who it's for */}
      <section className="mt-12">
        <h2 className="text-2xl font-bold">{tf("whoForTitle")}</h2>
        <ul className="mt-5 grid gap-3 sm:grid-cols-3">
          {whoFor.map((w, i) => (
            <li key={i} className="rounded-xl bg-blue-50 p-5 text-sm font-medium text-blue-900">
              {w}
            </li>
          ))}
        </ul>
      </section>

      {/* Installation */}
      <section className="mt-12">
        <h2 className="text-2xl font-bold">{tf("installTitle")}</h2>
        <ol className="mt-5 space-y-3">
          {installSteps.map((s, i) => (
            <li key={i} className="flex gap-4 rounded-xl border border-slate-200 bg-white p-5">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-blue-700 text-sm font-bold text-white">
                {i + 1}
              </span>
              <p className="text-sm leading-relaxed text-slate-700">{s}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* FAQ */}
      <section className="mt-12 max-w-3xl">
        <h2 className="text-2xl font-bold">{tf("faqTitle")}</h2>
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

      {/* Lead form with product pre-selected */}
      <section className="mt-14">
        <LeadForm
          source="product-page"
          defaults={{ productInterest: item.interest, state: item.defaultState }}
        />
      </section>
    </main>
  );
}
