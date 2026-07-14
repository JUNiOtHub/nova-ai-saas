import type Stripe from "stripe";
import { paidPlan, type PlanCode } from "@/lib/billing/config";
import { finishEvent, isoFromUnix, recordEvent, resolveBillingOwner, syncCustomer, syncSubscription } from "@/lib/billing/database";
import { getStripe } from "@/lib/billing/stripe";
import { createAdminServerClient } from "@/lib/supabase/server";

function stripeStatus(status: Stripe.Subscription.Status) {
  return ({ trialing: "trialing", active: "active", past_due: "past_due", unpaid: "suspended", canceled: "cancelled", incomplete: "incomplete", incomplete_expired: "expired", paused: "suspended" } as const)[status] ?? "pending";
}

function idOf(value: string | { id: string } | null | undefined) {
  return typeof value === "string" ? value : value?.id ?? "";
}

async function handleSubscription(subscription: Stripe.Subscription) {
  const admin = createAdminServerClient();
  const customerId = idOf(subscription.customer);
  const userId = await resolveBillingOwner(admin, "stripe", customerId, subscription.metadata.nova_user_id);
  if (!userId) throw new Error("Assinatura Stripe sem proprietário reconhecido.");
  const item = subscription.items.data[0];
  const plan = paidPlan(subscription.metadata.nova_plan) ? subscription.metadata.nova_plan : planFromPrice(item?.price.id);
  if (!plan) throw new Error("Preço Stripe não corresponde a um plano Nova.");
  const interval = subscription.metadata.nova_interval === "yearly" ? "yearly" : "monthly";
  await syncSubscription(admin, {
    userId,
    workspaceId: subscription.metadata.nova_workspace_id || null,
    planCode: plan,
    provider: "stripe",
    providerCustomerId: customerId,
    providerSubscriptionId: subscription.id,
    providerPriceId: item?.price.id,
    status: stripeStatus(subscription.status),
    interval,
    amountCents: item?.price.unit_amount ?? 0,
    currency: item?.price.currency ?? "brl",
    trialStartedAt: isoFromUnix(subscription.trial_start),
    trialEndsAt: isoFromUnix(subscription.trial_end),
    trialSource: subscription.metadata.nova_trial_source === "early_waitlist" ? "early_waitlist" : null,
    periodStartedAt: isoFromUnix(item?.current_period_start),
    periodEndsAt: isoFromUnix(item?.current_period_end),
    cancelAtPeriodEnd: subscription.cancel_at_period_end,
    cancelledAt: isoFromUnix(subscription.canceled_at),
    endedAt: isoFromUnix(subscription.ended_at),
    metadata: {},
  });
}

function planFromPrice(price?: string): Exclude<PlanCode, "free"> | null {
  const entries: Array<[string | undefined, Exclude<PlanCode, "free">]> = [
    [process.env.STRIPE_PRICE_PRO_MONTHLY, "professional"], [process.env.STRIPE_PRICE_PRO_YEARLY, "professional"],
    [process.env.STRIPE_PRICE_BUSINESS_MONTHLY, "business"], [process.env.STRIPE_PRICE_BUSINESS_YEARLY, "business"],
  ];
  return entries.find(([id]) => id && id === price)?.[1] ?? null;
}

async function handleInvoice(invoice: Stripe.Invoice, paid: boolean) {
  const admin = createAdminServerClient();
  const customerId = idOf(invoice.customer);
  const userId = await resolveBillingOwner(admin, "stripe", customerId);
  if (!userId) throw new Error("Fatura Stripe sem proprietário reconhecido.");
  const raw = invoice as unknown as { parent?: { subscription_details?: { subscription?: string | { id: string } } }; subscription?: string | { id: string }; payment_intent?: string | { id: string } };
  const subscriptionId = idOf(raw.parent?.subscription_details?.subscription ?? raw.subscription);
  const { data: subscription } = subscriptionId ? await admin.from("subscriptions").select("id").eq("provider", "stripe").eq("provider_subscription_id", subscriptionId).maybeSingle() : { data: null };
  const transactionId = idOf(raw.payment_intent) || invoice.id;
  const { error } = await admin.from("payment_transactions").upsert({
    user_id: userId,
    subscription_id: subscription?.id ?? null,
    provider: "stripe",
    provider_transaction_id: transactionId,
    provider_invoice_id: invoice.id,
    status: paid ? "paid" : "failed",
    amount_cents: paid ? invoice.amount_paid : invoice.amount_due,
    currency: invoice.currency.toUpperCase(),
    description: invoice.description ?? "Assinatura Nova AI",
    invoice_url: invoice.hosted_invoice_url,
    paid_at: paid ? new Date().toISOString() : null,
    failed_at: paid ? null : new Date().toISOString(),
  }, { onConflict: "provider,provider_transaction_id" });
  if (error) throw error;
}

export async function POST(request: Request) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  const signature = request.headers.get("stripe-signature");
  if (!secret || !signature) return Response.json({ error: "Webhook Stripe não configurado." }, { status: 503 });
  const rawBody = await request.text();
  let event: Stripe.Event;
  try { event = getStripe().webhooks.constructEvent(rawBody, signature, secret); }
  catch { return Response.json({ error: "Assinatura do webhook inválida." }, { status: 400 }); }
  const admin = createAdminServerClient();
  const eventId = await recordEvent(admin, "stripe", event.id, event.type, event);
  if (!eventId) return Response.json({ received: true, duplicate: true });
  try {
    if (["customer.subscription.created", "customer.subscription.updated", "customer.subscription.deleted"].includes(event.type)) await handleSubscription(event.data.object as Stripe.Subscription);
    else if (event.type === "invoice.paid") await handleInvoice(event.data.object as Stripe.Invoice, true);
    else if (event.type === "invoice.payment_failed") await handleInvoice(event.data.object as Stripe.Invoice, false);
    else if (event.type === "checkout.session.completed") {
      const session = event.data.object as Stripe.Checkout.Session;
      const customerId = idOf(session.customer); const userId = session.metadata?.nova_user_id ?? session.client_reference_id;
      if (customerId && userId) await syncCustomer(admin, { userId, workspaceId: session.metadata?.nova_workspace_id, provider: "stripe", providerCustomerId: customerId, email: session.customer_details?.email });
    } else { await finishEvent(admin, eventId, "ignored"); return Response.json({ received: true }); }
    await finishEvent(admin, eventId, "processed");
    return Response.json({ received: true });
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : "Falha ao processar webhook Stripe.";
    await finishEvent(admin, eventId, "failed", message);
    return Response.json({ error: "Webhook recebido, mas não processado." }, { status: 500 });
  }
}
