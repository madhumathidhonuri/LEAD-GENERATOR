/**
 * Pure savings-estimate logic for the calculator page.
 * All percentages come from siteConfig.savingsPercent — estimates, not guarantees.
 */
import { siteConfig } from "./site-config";

export interface CalculatorInputs {
  vehicleCount: number;
  vehicleType: string;
  monthlyFuelSpendPerVehicle: number;
}

export interface SavingsEstimate {
  /** Estimated monthly savings range in INR. */
  monthlyMin: number;
  monthlyMax: number;
  yearlyMin: number;
  yearlyMax: number;
  /** Total monthly fuel spend across all vehicles. */
  totalMonthlySpend: number;
}

export function estimateSavings(input: CalculatorInputs): SavingsEstimate {
  const { min, max } = siteConfig.savingsPercent;
  const count = Math.max(0, input.vehicleCount || 0);
  const spend = Math.max(0, input.monthlyFuelSpendPerVehicle || 0);
  const totalMonthlySpend = count * spend;

  return {
    monthlyMin: Math.round((totalMonthlySpend * min) / 100),
    monthlyMax: Math.round((totalMonthlySpend * max) / 100),
    yearlyMin: Math.round((totalMonthlySpend * min * 12) / 100),
    yearlyMax: Math.round((totalMonthlySpend * max * 12) / 100),
    totalMonthlySpend,
  };
}
