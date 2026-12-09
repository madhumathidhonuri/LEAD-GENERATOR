import { z } from "zod";

export const LEAD_STATUSES = ["new", "called", "demo", "quoted", "installed", "lost"] as const;

export const STATES = ["Telangana", "Tamil Nadu", "Andhra Pradesh"] as const;

export const VEHICLE_TYPES = [
  "car",
  "two-wheeler",
  "truck",
  "bus",
  "tempo-traveller",
  "other",
] as const;

export const PRODUCT_INTERESTS = ["gps-tracker", "fuel-sensor", "both"] as const;

export const LEAD_SOURCES = ["website", "calculator", "product-page", "area-page"] as const;

const utmField = z.string().trim().max(200).optional().or(z.literal(""));

export const calculatorInputsSchema = z.object({
  vehicleCount: z.number().int().min(0).max(10000),
  vehicleType: z.string().max(40),
  monthlyFuelSpendPerVehicle: z.number().min(0).max(10_000_000),
});

export const leadSchema = z.object({
  name: z.string().trim().min(2, "Name is too short").max(120),
  phone: z
    .string()
    .trim()
    .regex(/^[+]?[0-9\s-]{10,15}$/, "Enter a valid phone number"),
  city: z.string().trim().min(2, "City is too short").max(80),
  state: z.enum(STATES),
  vehicleType: z.enum(VEHICLE_TYPES),
  vehicleCount: z.coerce.number().int().min(1).max(10000),
  productInterest: z.enum(PRODUCT_INTERESTS),
  source: z.enum(LEAD_SOURCES).optional(),
  // Attribution / context captured client-side
  utm_source: utmField,
  utm_medium: utmField,
  utm_campaign: utmField,
  utm_term: utmField,
  utm_content: utmField,
  landing_page: utmField,
  calculator_inputs: calculatorInputsSchema.optional(),
  // Signed token returned by /api/otp/verify — proves the phone was verified.
  otpToken: z.string().min(20).max(500),
  // Consent to be contacted (required, India DPDP Act). Accepts the
  // checkbox's "true"/"on" string from FormData as well as boolean true.
  consent: z.preprocess(
    (v) => v === true || v === "true" || v === "on",
    z.literal(true, { error: "Consent is required" }),
  ),
  // Ad click IDs for attribution
  gclid: utmField,
  fbclid: utmField,
  // Honeypot — real users never see/fill this field. Any value trips the
  // spam check in the route handler (which returns fake success).
  website: z.string().max(200).optional(),
});

export type LeadInput = z.infer<typeof leadSchema>;
export type CalculatorInputs = z.infer<typeof calculatorInputsSchema>;
export type ProductInterest = (typeof PRODUCT_INTERESTS)[number];
export type StateName = (typeof STATES)[number];
export type VehicleType = (typeof VEHICLE_TYPES)[number];
