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
  // Honeypot — real users never see/fill this field.
  website: z.string().max(0).optional().or(z.literal("")),
});

export type LeadInput = z.infer<typeof leadSchema>;
