import type { SupabaseClient } from "@supabase/supabase-js";
import type { BillingInterval, PlanCode } from "@/lib/billing/config";

type Provider = "stripe" | "paypal";
type Status = "pending" | "trialing" | "active" | "past_due" | "suspended" | "cancelled" | "expired" | "incomplete";

export async function resolveBillingOwner(admin: SupabaseClient, provider: Provider, providerCustomerId: string, metadataUserId?: string | null) {
  if (metadataUserId) return metadataUserId;
  const { data } = await admin.from("payment_customers").select("user_id").eq("provider", provider).eq("provider_customer_id", providerCustomerId).maybeSingle();
  return data?.user_id as string | undefined;
}

export async function syncCustomer(admin: SupabaseClient, input: { userId: string; workspaceId?: string | null; provider: Provider; providerCustomerId: string; email?: string | null }) {
  const { error } = await admin.from("payment_customers").upsert({
    user_id: input.userId,
    workspace_id: input.workspaceId ?? null,
    provider: input.provider,
    provider_customer_id: input.providerCustomerId,
    email: input.email ?? null,
  }, { onConflict: "user_id,provider" });
  if (error) throw error;
}

export async function syncSubscription(admin: SupabaseClient, input: {
  userId: string;
  workspaceId?: string | null;
  planCode: PlanCode;
  provider: Provider;
  providerCustomerId?: string | null;
  providerSubscriptionId: string;
  providerPriceId?: string | null;
  status: Status;
  interval?: BillingInterval;
  amountCents?: number;
  currency?: string;
  trialStartedAt?: string | null;
  trialEndsAt?: string | null;
  trialSource?: "early_waitlist" | null;
  periodStartedAt?: string | null;
  periodEndsAt?: string | null;
  cancelAtPeriodEnd?: boolean;
  cancelledAt?: string | null;
  endedAt?: string | null;
  metadata?: Record<string, unknown>;
}) {
  const { data: plan, error: planError } = await admin.from("plans").select("id").eq("code", input.planCode).single();
  if (planError || !plan) throw planError ?? new Error("Plano interno não encontrado.");
  const { error } = await admin.from("subscriptions").upsert({
    user_id: input.userId,
    workspace_id: input.workspaceId ?? null,
    plan_id: plan.id,
    provider: input.provider,
    status: input.status,
    billing_interval: input.interval ?? "monthly",
    provider_customer_id: input.providerCustomerId ?? null,
    provider_subscription_id: input.providerSubscriptionId,
    provider_price_id: input.providerPriceId ?? null,
    amount_cents: input.amountCents ?? 0,
    currency: (input.currency ?? "BRL").toUpperCase(),
    trial_started_at: input.trialStartedAt ?? null,
    trial_ends_at: input.trialEndsAt ?? null,
    trial_source: input.trialSource ?? null,
    current_period_started_at: input.periodStartedAt ?? null,
    current_period_ends_at: input.periodEndsAt ?? null,
    cancel_at_period_end: input.cancelAtPeriodEnd ?? false,
    cancelled_at: input.cancelledAt ?? null,
    ended_at: input.endedAt ?? null,
    metadata: input.metadata ?? {},
  }, { onConflict: "provider,provider_subscription_id" });
  if (error) throw error;
}

export async function recordEvent(admin: SupabaseClient, provider: Provider, id: string, eventType: string, payload: unknown) {
  const { data, error } = await admin.from("payment_events").insert({ provider, provider_event_id: id, event_type: eventType, payload }).select("id").single();
  if (error?.code === "23505") return null;
  if (error) throw error;
  return data.id as string;
}

export async function finishEvent(admin: SupabaseClient, eventId: string, status: "processed" | "ignored" | "failed", errorMessage?: string) {
  await admin.from("payment_events").update({ status, processed_at: new Date().toISOString(), error_message: errorMessage ?? null }).eq("id", eventId);
}

export function isoFromUnix(value: number | null | undefined) {
  return value ? new Date(value * 1000).toISOString() : null;
}
