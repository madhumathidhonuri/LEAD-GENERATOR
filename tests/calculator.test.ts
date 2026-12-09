import { describe, it, expect } from "vitest";
import { estimateSavings } from "@/lib/calculator";

describe("estimateSavings", () => {
  it("computes monthly and yearly ranges from configured percentages", () => {
    const r = estimateSavings({
      vehicleCount: 10,
      vehicleType: "truck",
      monthlyFuelSpendPerVehicle: 20000,
    });
    // 10 × 20000 = 200,000/month; 8–15% → 16,000–30,000
    expect(r.totalMonthlySpend).toBe(200000);
    expect(r.monthlyMin).toBe(16000);
    expect(r.monthlyMax).toBe(30000);
    expect(r.yearlyMin).toBe(192000);
    expect(r.yearlyMax).toBe(360000);
  });

  it("handles a single vehicle", () => {
    const r = estimateSavings({
      vehicleCount: 1,
      vehicleType: "car",
      monthlyFuelSpendPerVehicle: 5000,
    });
    expect(r.monthlyMin).toBe(400); // 5000 × 8%
    expect(r.monthlyMax).toBe(750); // 5000 × 15%
  });

  it("clamps negative and zero inputs", () => {
    const r = estimateSavings({
      vehicleCount: -3,
      vehicleType: "car",
      monthlyFuelSpendPerVehicle: -100,
    });
    expect(r.totalMonthlySpend).toBe(0);
    expect(r.monthlyMin).toBe(0);
    expect(r.monthlyMax).toBe(0);
  });
});
