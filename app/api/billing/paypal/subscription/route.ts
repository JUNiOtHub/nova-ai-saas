import { appUrl, billingInterval, paidPlan, paypalPlan } from "@/lib/billing/config";
import { syncSubscription } from "@/lib/billing/database";
import { paypalRequest } from "@/lib/billing/paypal";
import { createAdminServerClient, requireUser } from "@/lib/supabase/server";

type PayPalSubscription = { id: string; status: string; links?: Array<{ rel: string; href: string }> };

export async function POST(request: Request) {
  const auth = await requireUser(request);
  if (!auth) return Response.json({ error: "Sessão inválida ou expirada." }, { status: 401 });
  let input: { plan?: unknown; interval?: unknown };
  try { input = await request.json(); } catch { return Response.json({ error: "Pedido inválido." }, { status: 400 }); }
  if (!paidPlan(input.plan) || !billingInterval(input.interval)) return Response.json({ error: "Plano ou ciclo inválido." }, { status: 400 });
  const providerPlanId = paypalPlan(input.plan, input.interval);
  if (!providerPlanId) return Response.json({ error: "Este plano PayPal ainda não foi configurado." }, { status: 503 });
  try {
    const admin = createAdminServerClient();
    const [{ data: workspace }, { data: activePaid }] = await Promise.all([
      admin.from("workspaces").select("id").eq("owner_id", auth.user.id).limit(1).maybeSingle(),
      admin.from("subscriptions").select("id").eq("user_id", auth.user.id).neq("provider", "internal").in("status", ["trialing", "active", "past_due"]).limit(1).maybeSingle(),
    ]);
    if (activePaid) return Response.json({ error: "Você já possui uma assinatura ativa." }, { status: 409 });
    const result = await paypalRequest<PayPalSubscription>("/v1/billing/subscriptions", {
      method: "POST",
      headers: { "PayPal-Request-Id": crypto.randomUUID() },
      body: JSON.stringify({
        plan_id: providerPlanId,
        custom_id: auth.user.id,
        subscriber: auth.user.email ? { email_address: auth.user.email } : undefined,
        application_context: {
          brand_name: "Nova AI",
          user_action: "SUBSCRIBE_NOW",
          shipping_preference: "NO_SHIPPING",
          return_url: `${appUrl(request)}/dashboard?view=billing&checkout=success`,
          cancel_url: `${appUrl(request)}/dashboard?view=billing&checkout=cancelled`,
        },
      }),
    });
    await syncSubscription(admin, { userId: auth.user.id, workspaceId: workspace?.id, planCode: input.plan, provider: "paypal", providerSubscriptionId: result.id, providerPriceId: providerPlanId, status: "pending", interval: input.interval });
    const approvalUrl = result.links?.find(link => link.rel === "approve")?.href;
    if (!approvalUrl) throw new Error("O PayPal não retornou o link de aprovação.");
    return Response.json({ url: approvalUrl });
  } catch (cause) {
    return Response.json({ error: cause instanceof Error ? cause.message : "Não foi possível iniciar a assinatura PayPal." }, { status: 502 });
  }
}
