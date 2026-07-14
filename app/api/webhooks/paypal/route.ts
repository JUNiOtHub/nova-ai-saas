import type { PlanCode } from "@/lib/billing/config";
import { finishEvent, recordEvent, syncCustomer, syncSubscription } from "@/lib/billing/database";
import { paypalRequest } from "@/lib/billing/paypal";
import { createAdminServerClient } from "@/lib/supabase/server";

type PayPalEvent = { id: string; event_type: string; resource: Record<string, unknown> };

function text(value: unknown) { return typeof value === "string" ? value : undefined; }
function record(value: unknown) { return value && typeof value === "object" ? value as Record<string, unknown> : {}; }
function paypalStatus(value: unknown) {
  return ({ APPROVAL_PENDING: "pending", APPROVED: "pending", ACTIVE: "active", SUSPENDED: "suspended", CANCELLED: "cancelled", EXPIRED: "expired" } as const)[String(value) as "APPROVAL_PENDING"] ?? "pending";
}
function planFromProviderId(id?: string): Exclude<PlanCode, "free"> | null {
  const entries: Array<[string | undefined, Exclude<PlanCode, "free">]> = [
    [process.env.PAYPAL_PLAN_PRO_MONTHLY, "professional"], [process.env.PAYPAL_PLAN_PRO_YEARLY, "professional"],
    [process.env.PAYPAL_PLAN_BUSINESS_MONTHLY, "business"], [process.env.PAYPAL_PLAN_BUSINESS_YEARLY, "business"],
  ];
  return entries.find(([candidate]) => candidate && candidate === id)?.[1] ?? null;
}

async function verify(event: PayPalEvent, request: Request) {
  const webhookId = process.env.PAYPAL_WEBHOOK_ID;
  if (!webhookId) throw new Error("PAYPAL_WEBHOOK_ID não configurado.");
  const result = await paypalRequest<{ verification_status: string }>("/v1/notifications/verify-webhook-signature", {
    method: "POST",
    body: JSON.stringify({
      transmission_id: request.headers.get("paypal-transmission-id"),
      transmission_time: request.headers.get("paypal-transmission-time"),
      cert_url: request.headers.get("paypal-cert-url"),
      auth_algo: request.headers.get("paypal-auth-algo"),
      transmission_sig: request.headers.get("paypal-transmission-sig"),
      webhook_id: webhookId,
      webhook_event: event,
    }),
  });
  return result.verification_status === "SUCCESS";
}

async function handleSubscription(event: PayPalEvent) {
  const admin = createAdminServerClient(); const resource = event.resource;
  const subscriptionId = text(resource.id); const providerPlanId = text(resource.plan_id);
  if (!subscriptionId) throw new Error("Evento PayPal sem assinatura.");
  const existing = await admin.from("subscriptions").select("user_id, workspace_id").eq("provider", "paypal").eq("provider_subscription_id", subscriptionId).maybeSingle();
  const userId = text(resource.custom_id) ?? existing.data?.user_id;
  const planCode = planFromProviderId(providerPlanId);
  if (!userId || !planCode) throw new Error("Assinatura PayPal não corresponde a uma conta e plano Nova.");
  const subscriber = record(resource.subscriber); const billingInfo = record(resource.billing_info); const cycle = record(billingInfo.last_payment);
  const email = text(subscriber.email_address);
  if (email) await syncCustomer(admin, { userId, workspaceId: existing.data?.workspace_id, provider: "paypal", providerCustomerId: text(subscriber.payer_id) ?? userId, email });
  const interval = providerPlanId === process.env.PAYPAL_PLAN_PRO_YEARLY || providerPlanId === process.env.PAYPAL_PLAN_BUSINESS_YEARLY ? "yearly" : "monthly";
  await syncSubscription(admin, {
    userId, workspaceId: existing.data?.workspace_id, planCode, provider: "paypal", providerCustomerId: text(subscriber.payer_id), providerSubscriptionId: subscriptionId,
    providerPriceId: providerPlanId, status: paypalStatus(resource.status), interval,
    periodStartedAt: text(cycle.time), periodEndsAt: text(billingInfo.next_billing_time),
    cancelledAt: String(resource.status) === "CANCELLED" ? new Date().toISOString() : null,
    endedAt: String(resource.status) === "EXPIRED" ? new Date().toISOString() : null,
  });
}

async function handleSale(event: PayPalEvent, paid: boolean) {
  const admin = createAdminServerClient(); const resource = event.resource;
  const providerSubscriptionId = text(resource.billing_agreement_id); const providerTransactionId = text(resource.id);
  if (!providerSubscriptionId || !providerTransactionId) throw new Error("Pagamento PayPal incompleto.");
  const { data: subscription } = await admin.from("subscriptions").select("id,user_id").eq("provider", "paypal").eq("provider_subscription_id", providerSubscriptionId).maybeSingle();
  if (!subscription) throw new Error("Pagamento PayPal sem assinatura Nova.");
  const amount = record(resource.amount); const total = Number(text(amount.total) ?? text(amount.value) ?? 0);
  const { error } = await admin.from("payment_transactions").upsert({
    user_id: subscription.user_id, subscription_id: subscription.id, provider: "paypal", provider_transaction_id: providerTransactionId,
    status: paid ? "paid" : "failed", amount_cents: Math.round(total * 100), currency: (text(amount.currency) ?? text(amount.currency_code) ?? "BRL").toUpperCase(),
    description: text(resource.note_to_payer) ?? "Assinatura Nova AI", paid_at: paid ? new Date().toISOString() : null, failed_at: paid ? null : new Date().toISOString(),
  }, { onConflict: "provider,provider_transaction_id" });
  if (error) throw error;
}

export async function POST(request: Request) {
  let event: PayPalEvent;
  try { event = await request.json() as PayPalEvent; } catch { return Response.json({ error: "Evento inválido." }, { status: 400 }); }
  try { if (!await verify(event, request)) return Response.json({ error: "Assinatura do webhook inválida." }, { status: 400 }); }
  catch { return Response.json({ error: "Não foi possível verificar o webhook PayPal." }, { status: 400 }); }
  const admin = createAdminServerClient(); const eventId = await recordEvent(admin, "paypal", event.id, event.event_type, event);
  if (!eventId) return Response.json({ received: true, duplicate: true });
  try {
    if (event.event_type.startsWith("BILLING.SUBSCRIPTION.")) await handleSubscription(event);
    else if (event.event_type === "PAYMENT.SALE.COMPLETED") await handleSale(event, true);
    else if (event.event_type === "BILLING.SUBSCRIPTION.PAYMENT.FAILED" || event.event_type === "PAYMENT.SALE.DENIED") await handleSale(event, false);
    else { await finishEvent(admin, eventId, "ignored"); return Response.json({ received: true }); }
    await finishEvent(admin, eventId, "processed"); return Response.json({ received: true });
  } catch (cause) {
    await finishEvent(admin, eventId, "failed", cause instanceof Error ? cause.message : "Falha ao processar PayPal.");
    return Response.json({ error: "Webhook recebido, mas não processado." }, { status: 500 });
  }
}
