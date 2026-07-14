export type PlanCode = "free" | "professional" | "business";
export type BillingInterval = "monthly" | "yearly";

const stripePrices: Record<Exclude<PlanCode, "free">, Record<BillingInterval, string | undefined>> = {
  professional: { monthly: process.env.STRIPE_PRICE_PRO_MONTHLY, yearly: process.env.STRIPE_PRICE_PRO_YEARLY },
  business: { monthly: process.env.STRIPE_PRICE_BUSINESS_MONTHLY, yearly: process.env.STRIPE_PRICE_BUSINESS_YEARLY },
};

const paypalPlans: Record<Exclude<PlanCode, "free">, Record<BillingInterval, string | undefined>> = {
  professional: { monthly: process.env.PAYPAL_PLAN_PRO_MONTHLY, yearly: process.env.PAYPAL_PLAN_PRO_YEARLY },
  business: { monthly: process.env.PAYPAL_PLAN_BUSINESS_MONTHLY, yearly: process.env.PAYPAL_PLAN_BUSINESS_YEARLY },
};

export function paidPlan(value: unknown): value is Exclude<PlanCode, "free"> {
  return value === "professional" || value === "business";
}

export function billingInterval(value: unknown): value is BillingInterval {
  return value === "monthly" || value === "yearly";
}

export function stripePrice(plan: Exclude<PlanCode, "free">, interval: BillingInterval) {
  return stripePrices[plan][interval];
}

export function paypalPlan(plan: Exclude<PlanCode, "free">, interval: BillingInterval) {
  return paypalPlans[plan][interval];
}

export function appUrl(request?: Request) {
  const configured = process.env.NEXT_PUBLIC_APP_URL ?? process.env.SITE_URL;
  if (configured) return configured.replace(/\/$/, "");
  if (request) return new URL(request.url).origin;
  return "http://localhost:3000";
}
