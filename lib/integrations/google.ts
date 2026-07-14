import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  randomBytes,
  timingSafeEqual,
} from "node:crypto";

export type GoogleService =
  "google" | "gmail" | "google_calendar" | "google_drive";

export const googleServices: Record<
  GoogleService,
  { label: string; scopes: string[] }
> = {
  google: { label: "Google", scopes: ["openid", "email", "profile"] },
  gmail: {
    label: "Gmail",
    scopes: [
      "openid",
      "email",
      "profile",
      "https://www.googleapis.com/auth/gmail.readonly",
    ],
  },
  google_calendar: {
    label: "Google Calendar",
    scopes: [
      "openid",
      "email",
      "profile",
      "https://www.googleapis.com/auth/calendar.events",
    ],
  },
  google_drive: {
    label: "Google Drive",
    scopes: [
      "openid",
      "email",
      "profile",
      "https://www.googleapis.com/auth/drive.file",
    ],
  },
};

function secret(
  name:
    "GOOGLE_CLIENT_ID" | "GOOGLE_CLIENT_SECRET" | "INTEGRATION_ENCRYPTION_KEY",
) {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`Configuração pendente: ${name}`);
  return value;
}

export function googleConfig(origin: string) {
  const configuredBaseUrl =
    process.env.NEXT_PUBLIC_APP_URL?.trim() || process.env.SITE_URL?.trim();
  const baseUrl = (configuredBaseUrl || origin).replace(/\/$/, "");
  return {
    clientId: secret("GOOGLE_CLIENT_ID"),
    clientSecret: secret("GOOGLE_CLIENT_SECRET"),
    encryptionKey: secret("INTEGRATION_ENCRYPTION_KEY"),
    redirectUri: `${baseUrl}/api/integrations/google/callback`,
  };
}

export function createOAuthState(userId: string, service: GoogleService) {
  const nonce = randomBytes(24).toString("base64url");
  const payload = Buffer.from(
    JSON.stringify({
      nonce,
      userId,
      service,
      expires: Date.now() + 10 * 60_000,
    }),
  ).toString("base64url");
  const signature = createHmac("sha256", secret("GOOGLE_CLIENT_SECRET"))
    .update(payload)
    .digest("base64url");
  return { nonce, token: `${payload}.${signature}` };
}

export function verifyOAuthState(token: string, state: string) {
  const [payload, signature] = token.split(".");
  if (!payload || !signature) return null;
  const expected = createHmac("sha256", secret("GOOGLE_CLIENT_SECRET"))
    .update(payload)
    .digest();
  const actual = Buffer.from(signature, "base64url");
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected))
    return null;
  const value = JSON.parse(
    Buffer.from(payload, "base64url").toString("utf8"),
  ) as {
    nonce: string;
    userId: string;
    service: GoogleService;
    expires: number;
  };
  return value.nonce === state &&
    value.expires > Date.now() &&
    value.service in googleServices
    ? value
    : null;
}

export function createPkce() {
  const verifier = randomBytes(48).toString("base64url");
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  return { verifier, challenge };
}

export function encryptGoogleCredentials(value: object, encryptionKey: string) {
  const key = createHash("sha256").update(encryptionKey).digest();
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([
    cipher.update(JSON.stringify(value), "utf8"),
    cipher.final(),
  ]);
  return {
    version: 1,
    algorithm: "aes-256-gcm",
    iv: iv.toString("base64url"),
    tag: cipher.getAuthTag().toString("base64url"),
    data: encrypted.toString("base64url"),
  };
}

export function decryptGoogleCredentials(
  value: { iv: string; tag: string; data: string },
  encryptionKey: string,
) {
  const key = createHash("sha256").update(encryptionKey).digest();
  const decipher = createDecipheriv(
    "aes-256-gcm",
    key,
    Buffer.from(value.iv, "base64url"),
  );
  decipher.setAuthTag(Buffer.from(value.tag, "base64url"));
  return JSON.parse(
    Buffer.concat([
      decipher.update(Buffer.from(value.data, "base64url")),
      decipher.final(),
    ]).toString("utf8"),
  ) as { access_token?: string; refresh_token?: string };
}
