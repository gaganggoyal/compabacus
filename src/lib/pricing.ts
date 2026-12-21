import { pricing } from "./config";

/** Safe for client components: plain functions, no server imports. */
export type Plan = "individual" | "school";

// Honour the full one-hour grace period in every quote, up to 01:00 IST (exclusive).
export const OFFER_END = Date.parse(pricing.offerEndsAt) + 1000 + 3600000;

export function offerLive(now: number) {
  return now < OFFER_END;
}

/** The price to show at `now`. */
export function displayPrice(plan: Plan, now: number) {
  return offerLive(now) ? pricing[plan].offer : pricing[plan].regular;
}

/** The fee charged for a sign-up made at `now`. Stored on the registration, so it never changes afterwards. */
export function chargeFor(plan: Plan, now: number) {
  return displayPrice(plan, now);
}

/** "98%" for ₹499 → ₹10. */
export function savingPercent(plan: Plan) {
  const p = pricing[plan];
  return Math.round((1 - p.offer / p.regular) * 100);
}

/** Exclusive deadline in IST */
export const OFFER_END_LABEL = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short" }).format(OFFER_END) + ", 1 AM IST";

export function rupees(n: number) {
  return `₹${n.toLocaleString("en-IN")}`;
}
