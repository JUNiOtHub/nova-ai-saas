import { appUrl, billingInterval, paidPlan, stripePrice } from "@/lib/billing/config";
import { getStripe } from "@/lib/billing/stripe";
import { syncCustomer } from "@/lib/billing/database";
import { createAdminServerClient, requireUser } from "@/lib/supabase/server";

export async function POST(request: Request) {
  const auth = await requireUser(request);
  if (!auth) return Response.json({ error: "Sessão inválida ou expirada." }, { status: 401 });
  let input: { plan?: unknown; interval?: unknown };
  try { input = await request.json(); } catch { return Response.json({ error: "Pedido inválido." }, { status: 400 }); }
  if (!paidPlan(input.plan) || !billingInterval(input.interval)) return Response.json({ error: "Plano ou ciclo inválido." }, { status: 400 });
  const price = stripePrice(input.plan, input.interval);
  if (!price) return Response.json({ error: "Este plano Stripe ainda não foi configurado." }, { status: 503 });

  try {
    const stripe = getStripe();
    const admin = createAdminServerClient();
    const [{ data: workspace }, { data: existingCustomer }, { data: activePaid }, { data: waitlist }, { data: priorTrial }] = await Promise.all([
      admin.from("workspaces").select("id").eq("owner_id", auth.user.id).limit(1).maybeSingle(),
      admin.from("payment_customers").select("provider_customer_id").eq("user_id", auth.user.id).eq("provider", "stripe").maybeSingle(),
      admin.from("subscriptions").select("id").eq("user_id", auth.user.id).neq("provider", "internal").in("status", ["trialing", "active", "past_due"]).limit(1).maybeSingle(),
      admin.from("waitlist").select("id").ilike("email", auth.user.email ?? "").in("status", ["pending", "invited", "converted"]).maybeSingle(),
      admin.from("subscriptions").select("id").eq("user_id", auth.user.id).eq("trial_source", "early_waitlist").limit(1).maybeSingle(),
    ]);
    if (activePaid) return Response.json({ error: "Você já possui uma assinatura. Use Gerenciar assinatura." }, { status: 409 });

    let customerId = existingCustomer?.provider_customer_id as string | undefined;
    if (!customerId) {
      const customer = await stripe.customers.create({ email: auth.user.email, metadata: { nova_user_id: auth.user.id } });
      customerId = customer.id;
      await syncCustomer(admin, { userId: auth.user.id, workspaceId: workspace?.id, provider: "stripe", providerCustomerId: customerId, email: auth.user.email });
    }
    const trialEligible = Boolean(waitlist && !priorTrial);
    const metadata = { nova_user_id: auth.user.id, nova_workspace_id: workspace?.id ?? "", nova_plan: input.plan, nova_interval: input.interval, nova_trial_source: trialEligible ? "early_waitlist" : "" };
    const session = await stripe.checkout.sessions.create({
      mode: "subscription",
      customer: customerId,
      line_items: [{ price, quantity: 1 }],
      success_url: `${appUrl(request)}/dashboard?view=billing&checkout=success`,
      cancel_url: `${appUrl(request)}/dashboard?view=billing&checkout=cancelled`,
      allow_promotion_codes: true,
      client_reference_id: auth.user.id,
      metadata,
      subscription_data: { metadata, ...(trialEligible ? { trial_period_days: 30 } : {}) },
    });
    return Response.json({ url: session.url });
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : "Não foi possível abrir o checkout Stripe.";
    return Response.json({ error: message }, { status: /configurad/.test(message) ? 503 : 502 });
  }
}
