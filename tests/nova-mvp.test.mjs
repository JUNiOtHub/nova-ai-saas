import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import test from "node:test";

async function worker() {
  const workerUrl = new URL("../dist/server/index.js", import.meta.url);
  workerUrl.searchParams.set("test", `${process.pid}-${Date.now()}`);
  return (await import(workerUrl.href)).default;
}

const env = { ASSETS: { fetch: async () => new Response("Not found", { status: 404 }) } };
const context = { waitUntil() {}, passThroughOnException() {} };

test("renders the public Nova experience and functional application routes", async () => {
  const app = await worker();
  for (const path of ["/", "/auth", "/onboarding", "/dashboard", "/waitlist"]) {
    const response = await app.fetch(new Request(`http://localhost${path}`, { headers: { accept: "text/html" } }), env, context);
    assert.equal(response.status, 200, `${path} should render`);
    assert.match(response.headers.get("content-type") ?? "", /^text\/html/);
  }
});

test("protects the AI endpoint when no authenticated session is supplied", async () => {
  const app = await worker();
  const response = await app.fetch(new Request("http://localhost/api/nova", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ message: "Olá" }) }), env, context);
  assert.equal(response.status, 401);
  assert.match(await response.text(), /Sessão inválida|expirada/);
});

test("protects Google connection setup when no authenticated session is supplied", async () => {
  const app = await worker();
  const response = await app.fetch(new Request("http://localhost/api/integrations/google/connect", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ service: "gmail" }) }), env, context);
  assert.equal(response.status, 401);
});

test("migration contains the complete MVP security and realtime foundation", async () => {
  const migrationDir = new URL("../supabase/migrations/", import.meta.url);
  const migrationFiles = (await readdir(migrationDir)).filter(name => name.endsWith(".sql")).sort();
  assert.equal(migrationFiles.length, 6);
  const sql = (await Promise.all(migrationFiles.map(name => readFile(new URL(name, migrationDir), "utf8")))).join("\n");
  for (const table of ["profiles", "waitlist", "workspaces", "chats", "chat_messages", "tasks", "reminders", "calendar_events", "documents", "notifications", "memories", "integrations", "ai_runs", "audit_logs"]) {
    assert.match(sql, new RegExp(`create table(?: if not exists)? public\\.${table} \\(`));
    assert.match(sql, new RegExp(`alter table public\\.${table} enable row level security`));
  }
  for (const table of ["plans", "subscriptions", "payment_customers", "payment_transactions", "payment_events", "usage_records", "billing_audit_logs"]) {
    assert.match(sql, new RegExp(`create table(?: if not exists)? public\\.${table} \\(`));
    assert.match(sql, new RegExp(`alter table public\\.${table} enable row level security`));
  }
  assert.match(sql, /create table public\.favorites \(/);
  assert.match(sql, /alter table public\.favorites enable row level security/);
  assert.match(sql, /unique \(provider, provider_event_id\)/);
  assert.match(sql, /subscriptions_select_own/);
  assert.match(sql, /record_ai_credit_usage/);
  assert.match(sql, /insert into storage\.buckets/);
  assert.match(sql, /supabase_realtime/);
  assert.match(sql, /auth\.uid\(\)/);
  assert.match(sql, /revoke all on function private\.handle_new_user/);
  assert.match(sql, /grant all privileges on all tables in schema public to service_role/);
  assert.match(sql, /from auth\.users as users/);
  assert.match(sql, /create or replace function private\.enforce_user_relationships/);
  for (const table of ["chats", "chat_messages", "tasks", "notifications", "documents", "calendar_events"]) {
    assert.match(sql, new RegExp(`['\"]${table}['\"]`));
  }
});

test("all Supabase table queries are backed by the migration schema", async () => {
  const migrationDir = new URL("../supabase/migrations/", import.meta.url);
  const migrationFiles = (await readdir(migrationDir)).filter(name => name.endsWith(".sql"));
  const sql = (await Promise.all(migrationFiles.map(name => readFile(new URL(name, migrationDir), "utf8")))).join("\n");
  const schemaTables = new Set([...sql.matchAll(/create table(?: if not exists)? public\.([a-z_]+)\s*\(/g)].map(match => match[1]));
  const sourceFiles = [
    new URL("../app/api/nova/route.ts", import.meta.url),
    new URL("../app/api/waitlist/route.ts", import.meta.url),
    new URL("../app/api/admin/summary/route.ts", import.meta.url),
    new URL("../app/onboarding/page.tsx", import.meta.url),
    new URL("../components/dashboard/NovaDashboard.tsx", import.meta.url),
  ];
  const source = (await Promise.all(sourceFiles.map(file => readFile(file, "utf8")))).join("\n");
  const queriedTables = new Set([...source.matchAll(/\.from\(["']([a-z_]+)["']\)/g)].map(match => match[1]));
  for (const table of queriedTables) assert.ok(schemaTables.has(table), `missing migration table for query: ${table}`);
});

test("Supabase CLI project and verification files are present", async () => {
  const config = await readFile(new URL("../supabase/config.toml", import.meta.url), "utf8");
  const verify = await readFile(new URL("../supabase/verify.sql", import.meta.url), "utf8");
  const readme = await readFile(new URL("../README_SUPABASE.md", import.meta.url), "utf8");
  assert.match(config, /\[db\.migrations\][\s\S]*enabled = true/);
  assert.match(verify, /Missing public tables/);
  assert.match(readme, /supabase db push/);
});

test("example environment never contains secret values", async () => {
  const envExample = await readFile(new URL("../.env.example", import.meta.url), "utf8");
  for (const name of ["SUPABASE_SECRET_KEY", "SUPABASE_SERVICE_ROLE_KEY", "OPENROUTER_API_KEY", "OPENAI_API_KEY", "GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET", "INTEGRATION_ENCRYPTION_KEY", "STRIPE_SECRET_KEY", "STRIPE_WEBHOOK_SECRET", "PAYPAL_CLIENT_SECRET"]) {
    assert.match(envExample, new RegExp(`^${name}=$`, "m"));
  }
  assert.doesNotMatch(envExample, /(?:sk-|sb_secret_|eyJ)[A-Za-z0-9_-]{12,}/);
});
