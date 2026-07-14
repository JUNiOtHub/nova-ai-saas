import { createServerClient } from "@supabase/ssr";
import { NextRequest, NextResponse } from "next/server";
import { getServerConfig } from "@/lib/supabase/server";

function safeNext(value: string | null) {
  return value?.startsWith("/") && !value.startsWith("//") ? value : "/dashboard";
}

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");
  const next = safeNext(request.nextUrl.searchParams.get("next"));
  let response = NextResponse.redirect(new URL(next, request.url));

  if (!code) return NextResponse.redirect(new URL("/auth?error=missing_auth_code", request.url));

  const { url, publishableKey } = getServerConfig();
  const supabase = createServerClient(url, publishableKey, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(cookiesToSet, headersToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.redirect(new URL(next, request.url));
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        Object.entries(headersToSet ?? {}).forEach(([name, value]) => response.headers.set(name, value));
      },
    },
  });

  const { error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) {
    const reason = error.message.includes("code verifier") ? "pkce_verifier_missing" : "auth_callback_failed";
    return NextResponse.redirect(new URL(`/auth?error=${reason}`, request.url));
  }

  response.headers.set("Cache-Control", "private, no-store");
  return response;
}
