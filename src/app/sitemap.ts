import type { MetadataRoute } from "next";
import { routing } from "@/i18n/routing";
import { AREAS } from "@/lib/locations";
import { PRODUCT_PAGES } from "@/lib/products";

const base = (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/$/, "");

export default function sitemap(): MetadataRoute.Sitemap {
  const staticPaths = ["", "/savings", "/privacy", "/terms"];
  const urls: MetadataRoute.Sitemap = [];

  for (const locale of routing.locales) {
    for (const path of staticPaths) {
      urls.push({
        url: `${base}/${locale}${path}`,
        alternates: {
          languages: Object.fromEntries(routing.locales.map((l) => [l, `${base}/${l}${path}`])),
        },
      });
    }
    for (const p of PRODUCT_PAGES) {
      const path = `/products/${p.slug}`;
      urls.push({
        url: `${base}/${locale}${path}`,
        alternates: {
          languages: Object.fromEntries(routing.locales.map((l) => [l, `${base}/${l}${path}`])),
        },
      });
    }
    for (const a of AREAS) {
      const path = `/areas/${a.slug}`;
      urls.push({
        url: `${base}/${locale}${path}`,
        alternates: {
          languages: Object.fromEntries(routing.locales.map((l) => [l, `${base}/${l}${path}`])),
        },
      });
    }
  }

  return urls;
}
