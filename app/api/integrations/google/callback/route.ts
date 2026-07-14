import { createServerClient } from "@supabase/ssr";
import { NextRequest, NextResponse } from "next/server";
import {
  encryptGoogleCredentials,
  googleConfig,
  verifyOAuthState,
} from "@/lib/integrations/google";
import { getServerConfig } from "@/lib/supabase/server";

function destination(request: NextRequest, value: string) {
  return new URL(`/dashboard?view=settings&integration=${value}`, request.url);
}

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");
  const state = request.nextUrl.searchParams.get("state");
  const stateToken = request.cookies.get("nova_google_oauth")?.value;
  const verifier = request.cookies.get("nova_google_pkce")?.value;
  if (request.nextUrl.searchParams.get("error"))
    return NextResponse.redirect(destination(request, "cancelled"));
  try {
    if (!code || !state || !stateToken || !verifier)
      throw new Error("invalid_state");
    const signedState = verifyOAuthState(stateToken, state);
    if (!signedState) throw new Error("invalid_state");
    const { url, publishableKey } = getServerConfig();
    const response = NextResponse.redirect(destination(request, "connected"));
    const supabase = createServerClient(url, publishableKey, {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (cookies) =>
          cookies.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options),
          ),
      },
    });
    const { data, error: userError } = await supabase.auth.getUser();
    if (userError || !data.user || data.user.id !== signedState.userId)
      throw new Error("invalid_session");
    const config = googleConfig(new URL(request.url).origin);
    const tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        Accept: "application/json",
      },
      body: new URLSearchParams({
        code,
        client_id: config.clientId,
        client_secret: config.clientSecret,
        redirect_uri: config.redirectUri,
        grant_type: "authorization_code",
        code_verifier: verifier,
      }),
      cache: "no-store",
    });
    const tokens = (await tokenResponse.json()) as {
      access_token?: string;
      refresh_token?: string;
      expires_in?: number;
      scope?: string;
      token_type?: string;
      id_token?: string;
      error_description?: string;
    };
    if (!tokenResponse.ok || !tokens.access_token)
      throw new Error(tokens.error_description ?? "token_exchange_failed");
    const accountResponse = await fetch(
      "https://openidconnect.googleapis.com/v1/userinfo",
      {
        headers: { Authorization: `Bearer ${tokens.access_token}` },
        cache: "no-store",
      },
    );
    const account = accountResponse.ok
      ? ((await accountResponse.json()) as { email?: string })
      : {};
    const expiresAt = new Date(
      Date.now() + (tokens.expires_in ?? 3600) * 1000,
    ).toISOString();
    const encrypted = encryptGoogleCredentials(tokens, config.encryptionKey);
    const { error } = await supabase
      .from("integrations")
      .upsert(
        {
          user_id: data.user.id,
          provider: signedState.service,
          status: "connected",
          encrypted_credentials: encrypted,
          account_email: account.email ?? data.user.email ?? null,
          scopes: tokens.scope?.split(" ") ?? [],
          expires_at: expiresAt,
          connected_at: new Date().toISOString(),
          last_error: null,
        },
        { onConflict: "user_id,provider" },
      );
    if (error) throw error;
    response.cookies.set("nova_google_oauth", "", {
      path: "/api/integrations/google",
      maxAge: 0,
    });
    response.cookies.set("nova_google_pkce", "", {
      path: "/api/integrations/google",
      maxAge: 0,
    });
    response.headers.set("Cache-Control", "private, no-store");
    return response;
  } catch {
    return NextResponse.redirect(destination(request, "failed"));
  }
}
