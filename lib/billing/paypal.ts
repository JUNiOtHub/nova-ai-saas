const endpoints = {
  sandbox: "https://api-m.sandbox.paypal.com",
  live: "https://api-m.paypal.com",
} as const;

function environment() {
  return process.env.PAYPAL_ENV === "live" ? "live" : "sandbox";
}

export function paypalBaseUrl() {
  return endpoints[environment()];
}

export async function paypalAccessToken() {
  const clientId = process.env.PAYPAL_CLIENT_ID;
  const secret = process.env.PAYPAL_CLIENT_SECRET;
  if (!clientId || !secret) throw new Error("PayPal ainda não foi configurado no servidor.");
  const response = await fetch(`${paypalBaseUrl()}/v1/oauth2/token`, {
    method: "POST",
    headers: {
      Authorization: `Basic ${Buffer.from(`${clientId}:${secret}`).toString("base64")}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: "grant_type=client_credentials",
    cache: "no-store",
  });
  const body = await response.json() as { access_token?: string; error_description?: string };
  if (!response.ok || !body.access_token) throw new Error(body.error_description ?? "Não foi possível autenticar no PayPal.");
  return body.access_token;
}

export async function paypalRequest<T>(path: string, init: RequestInit = {}) {
  const token = await paypalAccessToken();
  const response = await fetch(`${paypalBaseUrl()}${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", ...(init.headers ?? {}) },
    cache: "no-store",
  });
  if (response.status === 204) return null as T;
  const body = await response.json() as T & { message?: string; details?: Array<{ description?: string }> };
  if (!response.ok) throw new Error(body.details?.[0]?.description ?? body.message ?? `PayPal respondeu com HTTP ${response.status}.`);
  return body;
}
