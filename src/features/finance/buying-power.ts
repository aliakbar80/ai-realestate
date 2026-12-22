import type { FinancialProfile, Toman } from "@/types";

export interface BuyingPower {
  totalAssets: Toman;
  usable: Toman;
  deductions: Toman;
  loan: Toman;
  power: Toman;
}

/**
 * Buying power is based on what the user is ready to convert — not on total wealth.
 * power = cash + convertible assets + loan − emergency reserve − transaction cost
 */
export function calculateBuyingPower(profile: FinancialProfile): BuyingPower {
  const nonCash = profile.gold + profile.currency;
  const convertible = Math.min(profile.convertible, nonCash);
  const usable = profile.cash + convertible;
  const deductions = profile.reserve + profile.transactionCost;
  const loan = profile.loan === "loan" ? profile.loanAmount : 0;
  return {
    totalAssets: profile.cash + nonCash,
    usable,
    deductions,
    loan,
    power: Math.max(0, usable + loan - deductions),
  };
}

export function areaRange(power: Toman, pricePerMeterMin: Toman, pricePerMeterMax: Toman) {
  return {
    min: Math.floor(power / pricePerMeterMax),
    max: Math.floor(power / pricePerMeterMin),
  };
}
