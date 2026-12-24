/** Small money calculations behind the assistant's tools. Rates are assumptions the user can change. */
import type { Toman } from "@/types";

export function installment(amount: Toman, annualPercent: number, months: number) {
  const r = annualPercent / 100 / 12;
  const monthly = r === 0 ? amount / months : (amount * r) / (1 - (1 + r) ** -months);
  return { monthly: Math.round(monthly), total: Math.round(monthly * months), interest: Math.round(monthly * months - amount) };
}

export const monthsToSave = (gap: Toman, monthlySaving: Toman) => (gap <= 0 ? 0 : Math.ceil(gap / monthlySaving));

/** Converts between rent deposit and monthly rent. `monthlyPercent` is the market convention in use. */
export function rentConversion(deposit: Toman, rent: Toman, monthlyPercent: number) {
  const rate = monthlyPercent / 100;
  return { fullDeposit: Math.round(deposit + rent / rate), fullRent: Math.round(rent + deposit * rate) };
}

export const ASSUMED_COSTS = [
  { label: "کمیسیون مشاور", percent: 0.5 },
  { label: "انتقال سند و دفترخانه", percent: 1 },
  { label: "کارشناسی و متفرقه", percent: 0.3 },
];

export const transactionCosts = (price: Toman) =>
  ASSUMED_COSTS.map(({ label, percent }) => ({ label: `${label} (${percent}٪)`, amount: Math.round((price * percent) / 100) }));
