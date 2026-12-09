/**
 * Central place for all business contact details and tunable estimates.
 * Update these values once and they apply across the whole site.
 */
export const siteConfig = {
  companyName: "FleetTrack",
  tagline: "GPS trackers & fuel sensors, installed and supported across South India",
  phone: "+91 90000 00001",
  phoneHref: "tel:+9190000000001",
  whatsapp: "+91 90000 00001",
  whatsappNumber: "9190000000001",
  whatsappHref: "https://wa.me/9190000000001",
  serviceAreas: ["Telangana", "Tamil Nadu", "Andhra Pradesh"],
  email: "sales@fleettrack.example",
  address: {
    streetAddress: "Plot 12, Hitech City",
    addressLocality: "Hyderabad",
    addressRegion: "Telangana",
    postalCode: "500081",
    addressCountry: "IN",
  },
  /**
   * Estimated fuel-savings range (%) shown by the savings calculator.
   * ESTIMATES ONLY — surfaced to users with a disclaimer. Tune after real data.
   */
  savingsPercent: { min: 8, max: 15 },
  /** Assumed share of fuel spend that GPS+fuel-sensor monitoring can reduce. */
  calculator: {
    /** Fallback monthly fuel spend per vehicle (INR) when user enters 0/blank. */
    defaultMonthlyFuelSpend: 15000,
  },
} as const;
