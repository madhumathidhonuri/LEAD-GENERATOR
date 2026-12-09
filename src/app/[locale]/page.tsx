import { getTranslations, setRequestLocale } from "next-intl/server";
import { hasLocale } from "next-intl";
import { notFound } from "next/navigation";
import { routing } from "@/i18n/routing";
import { siteConfig } from "@/lib/site-config";
import { SiteHeader } from "@/components/site-header";
import { LeadForm } from "@/components/lead-form";
import { LocaleSwitcher } from "@/components/locale-switcher";
import { CurrentYear } from "@/components/current-year";
import { LocalBusinessJsonLd, FaqJsonLd } from "@/components/json-ld";

const benefitIcons = ["📍", "⛽", "📊", "🛠️", "🗺️", "💰"];

export default async function HomePage({ params }: PageProps<"/[locale]">) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);

  const t = await getTranslations();
  const homeFaqs = [0, 1, 2, 3, 4, 5].map((i) => ({
    q: t(`faq.items.${i}.q`),
    a: t(`faq.items.${i}.a`),
  }));

  return (
    <>
      <LocalBusinessJsonLd />
      <FaqJsonLd faqs={homeFaqs} />
      <SiteHeader />

      {/* Hero */}
      <section className="bg-gradient-to-br from-blue-700 via-blue-800 to-slate-900 text-white">
        <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6 sm:py-28">
          <span className="inline-block rounded-full bg-white/10 px-4 py-1 text-sm font-medium ring-1 ring-white/20">
            {t("hero.badge")}
          </span>
          <h1 className="mt-6 max-w-3xl text-4xl font-bold tracking-tight sm:text-5xl lg:text-6xl">
            {t("hero.title")}
          </h1>
          <p className="mt-5 max-w-2xl text-lg text-blue-100">{t("hero.subtitle")}</p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <a
              href="#lead-form"
              className="rounded-lg bg-amber-400 px-6 py-3 text-center font-semibold text-slate-900 shadow-lg transition hover:bg-amber-300"
            >
              {t("hero.primaryCta")}
            </a>
            <a
              href="#products"
              className="rounded-lg border border-white/30 px-6 py-3 text-center font-semibold text-white transition hover:bg-white/10"
            >
              {t("hero.secondaryCta")}
            </a>
          </div>
          <dl className="mt-14 grid grid-cols-3 gap-4 text-center sm:text-left">
            {[
              ["5000+", t("hero.stats.vehicles")],
              ["3", t("hero.stats.states")],
              ["24×7", t("hero.stats.support")],
            ].map(([num, label]) => (
              <div key={label}>
                <dt className="sr-only">{label}</dt>
                <dd className="text-3xl font-bold sm:text-4xl">{num}</dd>
                <dd className="mt-1 text-sm text-blue-200">{label}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      {/* Benefits */}
      <section id="benefits" className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
        <h2 className="text-3xl font-bold tracking-tight">{t("benefits.title")}</h2>
        <p className="mt-3 max-w-2xl text-slate-600">{t("benefits.subtitle")}</p>
        <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <article
              key={i}
              className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm transition hover:shadow-md"
            >
              <div className="text-3xl" aria-hidden>
                {benefitIcons[i]}
              </div>
              <h3 className="mt-3 text-lg font-semibold">{t(`benefits.items.${i}.title`)}</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">
                {t(`benefits.items.${i}.text`)}
              </p>
            </article>
          ))}
        </div>
      </section>

      {/* Products */}
      <section id="products" className="bg-white py-16">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <h2 className="text-3xl font-bold tracking-tight">{t("products.title")}</h2>
          <p className="mt-3 max-w-2xl text-slate-600">{t("products.subtitle")}</p>
          <div className="mt-10 grid gap-6 lg:grid-cols-3">
            {(["gps", "fuel", "combo"] as const).map((key) => (
              <article
                key={key}
                className="flex flex-col rounded-xl border border-slate-200 p-6 shadow-sm"
              >
                <h3 className="text-xl font-semibold">{t(`products.${key}.name`)}</h3>
                <p className="mt-3 flex-1 text-sm leading-relaxed text-slate-600">
                  {t(`products.${key}.desc`)}
                </p>
                <ul className="mt-4 space-y-1.5 text-sm">
                  {[0, 1, 2].map((i) => (
                    <li key={i} className="flex items-start gap-2">
                      <span className="mt-0.5 text-emerald-600" aria-hidden>
                        ✓
                      </span>
                      {t(`products.${key}.points.${i}`)}
                    </li>
                  ))}
                </ul>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section id="faq" className="mx-auto max-w-3xl px-4 py-16 sm:px-6">
        <h2 className="text-center text-3xl font-bold tracking-tight">{t("faq.title")}</h2>
        <div className="mt-10 space-y-3">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <details
              key={i}
              className="group rounded-xl border border-slate-200 bg-white p-5 open:shadow-sm"
            >
              <summary className="cursor-pointer list-none font-semibold marker:hidden">
                <span className="mr-2 inline-block transition group-open:rotate-90">›</span>
                {t(`faq.items.${i}.q`)}
              </summary>
              <p className="mt-3 text-sm leading-relaxed text-slate-600">{t(`faq.items.${i}.a`)}</p>
            </details>
          ))}
        </div>
      </section>

      {/* Lead form */}
      <section id="lead-form" className="bg-blue-50 py-16">
        <div className="mx-auto max-w-3xl px-4 sm:px-6">
          <LeadForm source="website" />
        </div>
      </section>

      {/* Footer */}
      <footer id="contact" className="bg-slate-900 text-slate-300">
        <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
          <div className="flex flex-col gap-8 md:flex-row md:justify-between">
            <div className="max-w-sm">
              <p className="text-xl font-bold text-white">{siteConfig.companyName}</p>
              <p className="mt-2 text-sm">{t("footer.tagline")}</p>
              <p className="mt-4 text-sm">{siteConfig.serviceAreas.join(" · ")}</p>
            </div>
            <div>
              <h3 className="font-semibold text-white">{t("footer.contact")}</h3>
              <ul className="mt-3 space-y-2 text-sm">
                <li>
                  <a href={siteConfig.phoneHref} className="hover:text-white">
                    {siteConfig.phone}
                  </a>
                </li>
                <li>
                  <a
                    href={siteConfig.whatsappHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="hover:text-white"
                  >
                    WhatsApp
                  </a>
                </li>
                <li>
                  <a href={`mailto:${siteConfig.email}`} className="hover:text-white">
                    {siteConfig.email}
                  </a>
                </li>
              </ul>
            </div>
            <div className="flex flex-col gap-3">
              <a
                href={siteConfig.phoneHref}
                className="rounded-lg bg-emerald-500 px-5 py-2.5 text-center text-sm font-semibold text-white hover:bg-emerald-400"
              >
                {t("common.call")}
              </a>
              <a
                href={siteConfig.whatsappHref}
                target="_blank"
                rel="noopener noreferrer"
                className="rounded-lg bg-[#25D366] px-5 py-2.5 text-center text-sm font-semibold text-white hover:brightness-95"
              >
                {t("common.whatsapp")}
              </a>
            </div>
          </div>
          <div className="mt-10 flex flex-col items-center justify-between gap-3 border-t border-slate-800 pt-6 text-xs sm:flex-row">
            <LocaleSwitcher />
            <p>
              © <CurrentYear /> {siteConfig.companyName}. {t("footer.rights")}
            </p>
          </div>
        </div>
      </footer>
    </>
  );
}
