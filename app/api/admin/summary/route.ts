import { createAdminServerClient, requireUser } from "@/lib/supabase/server";

export async function GET(request: Request) {
  const auth = await requireUser(request);
  if (!auth) return Response.json({ error: "Não autorizado." }, { status: 401 });
  const admin = createAdminServerClient();
  const { data: profile } = await admin.from("profiles").select("is_admin").eq("id", auth.user.id).single();
  if (!profile?.is_admin) return Response.json({ error: "Acesso restrito." }, { status: 403 });
  const [users, waitlist, failedRuns, runs] = await Promise.all([
    admin.from("profiles").select("id", { count: "exact", head: true }),
    admin.from("waitlist").select("id", { count: "exact", head: true }),
    admin.from("ai_runs").select("id", { count: "exact", head: true }).eq("status", "failed"),
    admin.from("ai_runs").select("input_tokens, output_tokens, estimated_cost").limit(1000),
  ]);
  const usage = (runs.data ?? []).reduce((sum, item) => sum + (item.input_tokens ?? 0) + (item.output_tokens ?? 0), 0);
  const cost = (runs.data ?? []).reduce((sum, item) => sum + Number(item.estimated_cost ?? 0), 0);
  return Response.json({ users: users.count ?? 0, waitlist: waitlist.count ?? 0, failedRuns: failedRuns.count ?? 0, tokens: usage, estimatedCost: cost });
}
