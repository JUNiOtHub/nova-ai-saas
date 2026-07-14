import { appUrl } from "@/lib/billing/config";
import { getStripe } from "@/lib/billing/stripe";
import { createAdminServerClient, requireUser } from "@/lib/supabase/server";

export async function POST(request: Request) {
  const auth = await requireUser(request);
  if (!auth) return Response.json({ error: "Sessão inválida ou expirada." }, { status: 401 });
  try {
    const admin = createAdminServerClient();
    const { data } = await admin.from("payment_customers").select("provider_customer_id").eq("user_id", auth.user.id).eq("provider", "stripe").maybeSingle();
    if (!data) return Response.json({ error: "Nenhuma conta Stripe foi encontrada." }, { status: 404 });
    const session = await getStripe().billingPortal.sessions.create({ customer: data.provider_customer_id, return_url: `${appUrl(request)}/dashboard?view=billing` });
    return Response.json({ url: session.url });
  } catch (cause) {
    return Response.json({ error: cause instanceof Error ? cause.message : "Não foi possível abrir o portal." }, { status: 502 });
  }
}
