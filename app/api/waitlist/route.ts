import { createAdminServerClient } from "@/lib/supabase/server";

type Payload = { name?: string; email?: string; profession?: string; company?: string; teamSize?: string; mainChallenge?: string; country?: string; language?: string };

export async function GET() {
  try {
    const { count, error } = await createAdminServerClient().from("waitlist").select("id", { count: "exact", head: true }).neq("status", "removed");
    if (error) throw error;
    return Response.json({ count: count ?? 0 });
  } catch { return Response.json({ error: "Não foi possível consultar a lista." }, { status: 503 }); }
}

export async function POST(request: Request) {
  let payload: Payload;
  try { payload = await request.json() as Payload; } catch { return Response.json({ error: "Dados inválidos." }, { status: 400 }); }
  const name = payload.name?.trim() ?? ""; const email = payload.email?.trim().toLowerCase() ?? "";
  if (name.length < 2 || !/^\S+@\S+\.\S+$/.test(email)) return Response.json({ error: "Informe nome e e-mail válidos." }, { status: 400 });
  try {
    const supabase = createAdminServerClient();
    const { data: existing, error: readError } = await supabase.from("waitlist").select("position, referral_code").eq("email", email).maybeSingle();
    if (readError) throw readError;
    if (existing) return Response.json({ ...existing, existing: true });
    const { data, error } = await supabase.from("waitlist").insert({ name, email, profession: payload.profession?.trim() || null, company: payload.company?.trim() || null, team_size: payload.teamSize?.trim() || null, main_challenge: payload.mainChallenge?.trim() || null, country: payload.country?.trim() || null, preferred_language: payload.language?.trim() || null, status: "pending", source: "landing" }).select("position, referral_code").single();
    if (error) {
      if (error.code === "23505") { const { data: duplicate } = await supabase.from("waitlist").select("position, referral_code").eq("email", email).single(); return Response.json({ ...duplicate, existing: true }); }
      throw error;
    }
    return Response.json(data, { status: 201 });
  } catch { return Response.json({ error: "Não foi possível salvar sua vaga agora." }, { status: 503 }); }
}
