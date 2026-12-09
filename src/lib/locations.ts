/**
 * Location pages config — single source of truth.
 * To add a city: append one entry to `areas` below. Slug becomes the URL:
 *   /[locale]/areas/<slug>
 */

export type AreaKind = "state" | "city";

export interface Area {
  slug: string;
  kind: AreaKind;
  /** English display name (proper noun — kept in English in all locales). */
  name: string;
  /** State this area belongs to (for cities) or itself (for states). */
  state: string;
  /** Short English intro used as fallback content; localized copy lives in messages. */
  intro: string;
}

export const AREAS: Area[] = [
  {
    slug: "telangana",
    kind: "state",
    name: "Telangana",
    state: "Telangana",
    intro:
      "From Hyderabad's tech corridors to Warangal's industrial belt, FleetTrack installs and supports GPS trackers and fuel sensors for fleets across Telangana.",
  },
  {
    slug: "tamil-nadu",
    kind: "state",
    name: "Tamil Nadu",
    state: "Tamil Nadu",
    intro:
      "Serving Chennai, Coimbatore, Madurai and beyond — local installers, Tamil-speaking support and fleet-grade hardware.",
  },
  {
    slug: "andhra-pradesh",
    kind: "state",
    name: "Andhra Pradesh",
    state: "Andhra Pradesh",
    intro:
      "Covering Visakhapatnam, Vijayawada, Guntur and the coastal corridors of Andhra Pradesh with tracker and fuel-sensor installations.",
  },
  {
    slug: "hyderabad",
    kind: "city",
    name: "Hyderabad",
    state: "Telangana",
    intro:
      "Same-day and next-day GPS tracker & fuel sensor installation across Hyderabad — HITEC City, Madhapur, Kukatpally, Dilsukhnagar and beyond.",
  },
  {
    slug: "vijayawada",
    kind: "city",
    name: "Vijayawada",
    state: "Andhra Pradesh",
    intro:
      "GPS tracking and fuel monitoring for Vijayawada's transport, logistics and service fleets — installed by local technicians.",
  },
  {
    slug: "visakhapatnam",
    kind: "city",
    name: "Visakhapatnam",
    state: "Andhra Pradesh",
    intro:
      "FleetTrack serves Visakhapatnam's port logistics, PSU and private transport fleets with GPS trackers and fuel sensors.",
  },
  {
    slug: "chennai",
    kind: "city",
    name: "Chennai",
    state: "Tamil Nadu",
    intro:
      "GPS trackers and fuel sensors installed across Chennai — GST road, OMR corridor, Ambattur industrial area and residential installs.",
  },
  {
    slug: "coimbatore",
    kind: "city",
    name: "Coimbatore",
    state: "Tamil Nadu",
    intro:
      "Serving Coimbatore's textile, auto-component and distribution fleets with reliable GPS tracking and fuel monitoring.",
  },
  {
    slug: "madurai",
    kind: "city",
    name: "Madurai",
    state: "Tamil Nadu",
    intro:
      "GPS tracker and fuel sensor installation for Madurai's tourist transport, school buses and goods vehicles.",
  },
];

export function getArea(slug: string): Area | undefined {
  return AREAS.find((a) => a.slug === slug);
}
