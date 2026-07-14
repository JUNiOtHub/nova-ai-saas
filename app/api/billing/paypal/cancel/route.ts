import { paypalRequest } from "@/lib/billing/paypal";
import { createAdminServerClient, requireUser } from "@/lib/supabase/server";

export async function POST(request: Request) {
  const auth = await requireUser(request);
  if (!auth) return Response.json({ error: "Sessão inválida ou expirada." }, { status: 401 });
  try {
    const admin = createAdminServerClient();
    const { data } = await admin.from("subscriptions").select("provider_subscription_id").eq("user_id", auth.user.id).eq("provider", "paypal").in("status", ["pending", "trialing", "active", "past_due", "suspended"]).order("created_at", { ascending: false }).limit(1).maybeSingle();
    if (!data?.provider_subscription_id) return Response.json({ error: "Nenhuma assinatura PayPal foi encontrada." }, { status: 404 });
    await paypalRequest(`/v1/billing/subscriptions/${encodeURIComponent(data.provider_subscription_id)}/cancel`, { method: "POST", body: JSON.stringify({ reason: "Cancelamento solicitado pelo titular na Nova AI" }) });
    return Response.json({ requested: true, message: "Cancelamento enviado. O status será atualizado após confirmação do PayPal." });
  } catch (cause) {
    return Response.json({ error: cause instanceof Error ? cause.message : "Não foi possível cancelar a assinatura." }, { status: 502 });
  }
}
