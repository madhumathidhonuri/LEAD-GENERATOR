import { describe, it, expect } from "vitest";
import { leadSchema } from "@/lib/lead-schema";

const valid = {
  name: "Test User",
  phone: "9999900001",
  city: "Hyderabad",
  state: "Telangana",
  vehicleType: "truck",
  vehicleCount: "5",
  productInterest: "both",
  otpToken: "dGVzdHBheWxvYWQxMjM.c2lnbmF0dXJlMTIz",
  consent: "true",
};

describe("leadSchema", () => {
  it("accepts a valid lead and coerces vehicleCount", () => {
    const r = leadSchema.safeParse(valid);
    expect(r.success).toBe(true);
    if (r.success) expect(r.data.vehicleCount).toBe(5);
  });

  it("accepts calculator leads with extra fields", () => {
    const r = leadSchema.safeParse({
      ...valid,
      source: "calculator",
      utm_source: "google",
      landing_page: "/en/savings?utm_source=google",
      calculator_inputs: {
        vehicleCount: 5,
        vehicleType: "truck",
        monthlyFuelSpendPerVehicle: 15000,
      },
    });
    expect(r.success).toBe(true);
  });

  it("rejects bad phone numbers", () => {
    expect(leadSchema.safeParse({ ...valid, phone: "abc" }).success).toBe(false);
    expect(leadSchema.safeParse({ ...valid, phone: "123" }).success).toBe(false);
  });

  it("rejects unknown state / vehicle type / product", () => {
    expect(leadSchema.safeParse({ ...valid, state: "Karnataka" }).success).toBe(false);
    expect(leadSchema.safeParse({ ...valid, vehicleType: "boat" }).success).toBe(false);
    expect(leadSchema.safeParse({ ...valid, productInterest: "gps" }).success).toBe(false);
  });

  it("rejects non-positive vehicle counts", () => {
    expect(leadSchema.safeParse({ ...valid, vehicleCount: "0" }).success).toBe(false);
    expect(leadSchema.safeParse({ ...valid, vehicleCount: "-2" }).success).toBe(false);
  });

  it("allows a honeypot value through schema (route fakes success)", () => {
    expect(leadSchema.safeParse({ ...valid, website: "spam.com" }).success).toBe(true);
  });

  it("rejects missing consent", () => {
    const noConsent: Record<string, unknown> = { ...valid };
    delete noConsent.consent;
    expect(leadSchema.safeParse(noConsent).success).toBe(false);
    expect(leadSchema.safeParse({ ...valid, consent: false }).success).toBe(false);
    expect(leadSchema.safeParse({ ...valid, consent: true }).success).toBe(true);
  });

  it("rejects short names", () => {
    expect(leadSchema.safeParse({ ...valid, name: "A" }).success).toBe(false);
  });
});
