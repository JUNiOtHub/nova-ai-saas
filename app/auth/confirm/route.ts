import { createServerClient } from "@supabase/ssr";
import type { EmailOtpType } from "@supabase/supabase-js";
import { NextRequest, NextResponse } from "next/server";
import { getServerConfig } from "@/lib/supabase/server";

const allowedTypes = new Set<EmailOtpType>(["email", "signup", "recovery", "invite", "email_change"]);

export async function GET(request: NextRequest) {
  const tokenHash = request.nextUrl.searchParams.get("token_hash");
  const rawType = request.nextUrl.searchParams.get("type") as EmailOtpType | null;
  const type = rawType && allowedTypes.has(rawType) ? rawType : null;
  const destination = type === "recovery" ? "/auth?mode=update" : "/dashboard";
  let response = NextResponse.redirect(new URL(destination, request.url));

  if (!tokenHash || !type) {
    return NextResponse.redirect(new URL("/auth?error=invalid_confirmation_link", request.url));
  }

  const { url, publishableKey } = getServerConfig();
  const supabase = createServerClient(url, publishableKey, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(cookiesToSet, headersToSet) {
        response = NextResponse.redirect(new URL(destination, request.url));
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        Object.entries(headersToSet ?? {}).forEach(([name, value]) => response.headers.set(name, value));
      },
    },
  });

  const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type });
  if (error) return NextResponse.redirect(new URL("/auth?error=confirmation_failed", request.url));

  response.headers.set("Cache-Control", "private, no-store");
  return response;
}
