import { NextRequest, NextResponse } from "next/server";
import {
  createOAuthState,
  createPkce,
  googleConfig,
  googleServices,
  type GoogleService,
} from "@/lib/integrations/google";
import { requireUser } from "@/lib/supabase/server";

export async function POST(request: NextRequest) {
  const auth = await requireUser(request);
  if (!auth)
    return NextResponse.json(
      { error: "Sessão inválida ou expirada." },
      { status: 401 },
    );
  try {
    const body = (await request.json()) as { service?: GoogleService };
    if (!body.service || !(body.service in googleServices))
      return NextResponse.json(
        { error: "Serviço Google inválido." },
        { status: 400 },
      );
    const config = googleConfig(new URL(request.url).origin);
    const state = createOAuthState(auth.user.id, body.service);
    const pkce = createPkce();
    const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
    url.search = new URLSearchParams({
      client_id: config.clientId,
      redirect_uri: config.redirectUri,
      response_type: "code",
      scope: googleServices[body.service].scopes.join(" "),
      access_type: "offline",
      prompt: "consent",
      include_granted_scopes: "true",
      state: state.nonce,
      code_challenge: pkce.challenge,
      code_challenge_method: "S256",
    }).toString();
    const response = NextResponse.json({ url: url.toString() });
    const cookieOptions = {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax" as const,
      path: "/api/integrations/google",
      maxAge: 600,
    };
    response.cookies.set("nova_google_oauth", state.token, cookieOptions);
    response.cookies.set("nova_google_pkce", pkce.verifier, cookieOptions);
    return response;
  } catch (cause) {
    return NextResponse.json(
      {
        error:
          cause instanceof Error
            ? cause.message
            : "Não foi possível iniciar a conexão.",
      },
      { status: 503 },
    );
  }
}
