import Stripe from "stripe";

let client: Stripe | null = null;

export function getStripe() {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) throw new Error("Stripe ainda não foi configurado no servidor.");
  client ??= new Stripe(key, { appInfo: { name: "Nova AI", version: "1.0.0" } });
  return client;
}
