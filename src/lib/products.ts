/**
 * Product landing pages config.
 * `interest` maps to the lead form's productInterest field.
 */
import type { ProductInterest } from "./lead-schema";
import type { StateName } from "./lead-schema";

export interface ProductPage {
  slug: string;
  interest: ProductInterest;
  defaultState: StateName;
}

export const PRODUCT_PAGES: ProductPage[] = [
  { slug: "gps-tracker", interest: "gps-tracker", defaultState: "Telangana" },
  { slug: "fuel-sensor", interest: "fuel-sensor", defaultState: "Telangana" },
  { slug: "gps-fuel-combo", interest: "both", defaultState: "Telangana" },
];

export function getProductPage(slug: string): ProductPage | undefined {
  return PRODUCT_PAGES.find((p) => p.slug === slug);
}
