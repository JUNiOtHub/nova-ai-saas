-- Nova AI billing foundation. Financial truth is server-managed and users only
-- receive a read-only view of their own subscriptions, usage and transactions.

create type public.billing_provider as enum ('internal', 'stripe', 'paypal');
create type public.billing_interval as enum ('monthly', 'yearly');
create type public.subscription_status as enum (
  'pending', 'trialing', 'active', 'past_due', 'suspended',
  'cancelled', 'expired', 'incomplete'
);
create type public.payment_transaction_status as enum (
  'pending', 'paid', 'failed', 'refunded', 'voided'
);

create table public.plans (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code in ('free', 'professional', 'business')),
  name text not null,
  description text not null default '',
  currency text not null default 'BRL' check (currency ~ '^[A-Z]{3}$'),
  monthly_price_cents integer not null default 0 check (monthly_price_cents >= 0),
  yearly_price_cents integer not null default 0 check (yearly_price_cents >= 0),
  monthly_ai_credits integer not null check (monthly_ai_credits >= 0),
  storage_mb integer not null check (storage_mb >= 0),
  seats integer not null default 1 check (seats > 0),
  features jsonb not null default '[]'::jsonb check (jsonb_typeof(features) = 'array'),
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.payment_customers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  workspace_id uuid references public.workspaces(id) on delete cascade,
  provider public.billing_provider not null check (provider <> 'internal'),
  provider_customer_id text not null,
  email text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (provider, provider_customer_id),
  unique (user_id, provider)
);

create table public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  workspace_id uuid references public.workspaces(id) on delete cascade,
  plan_id uuid not null references public.plans(id),
  provider public.billing_provider not null default 'internal',
  status public.subscription_status not null default 'pending',
  billing_interval public.billing_interval not null default 'monthly',
  provider_customer_id text,
  provider_subscription_id text,
  provider_price_id text,
  amount_cents integer not null default 0 check (amount_cents >= 0),
  currency text not null default 'BRL' check (currency ~ '^[A-Z]{3}$'),
  trial_source text check (trial_source is null or trial_source = 'early_waitlist'),
  trial_started_at timestamptz,
  trial_ends_at timestamptz,
  current_period_started_at timestamptz,
  current_period_ends_at timestamptz,
  cancel_at_period_end boolean not null default false,
  cancelled_at timestamptz,
  ended_at timestamptz,
  metadata jsonb not null default '{}'::jsonb check (jsonb_typeof(metadata) = 'object'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (provider, provider_subscription_id),
  check (provider <> 'internal' or provider_subscription_id is null),
  check (trial_ends_at is null or trial_started_at is null or trial_ends_at > trial_started_at)
);

create table public.payment_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  subscription_id uuid references public.subscriptions(id) on delete set null,
  provider public.billing_provider not null check (provider <> 'internal'),
  provider_transaction_id text not null,
  provider_invoice_id text,
  status public.payment_transaction_status not null default 'pending',
  amount_cents integer not null check (amount_cents >= 0),
  currency text not null check (currency ~ '^[A-Z]{3}$'),
  description text,
  invoice_url text,
  receipt_url text,
  paid_at timestamptz,
  failed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (provider, provider_transaction_id)
);

create table public.payment_events (
  id uuid primary key default gen_random_uuid(),
  provider public.billing_provider not null check (provider <> 'internal'),
  provider_event_id text not null,
  event_type text not null,
  payload jsonb not null,
  status text not null default 'received' check (status in ('received', 'processed', 'ignored', 'failed')),
  error_message text,
  received_at timestamptz not null default now(),
  processed_at timestamptz,
  unique (provider, provider_event_id)
);

create table public.usage_records (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  subscription_id uuid references public.subscriptions(id) on delete set null,
  metric text not null check (metric in ('ai_credits', 'storage_bytes', 'seats')),
  quantity bigint not null default 0 check (quantity >= 0),
  period_started_at timestamptz not null,
  period_ends_at timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, metric, period_started_at),
  check (period_ends_at > period_started_at)
);

create table public.billing_audit_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete set null,
  subscription_id uuid references public.subscriptions(id) on delete set null,
  actor_type text not null check (actor_type in ('system', 'webhook', 'admin', 'user')),
  action text not null,
  provider public.billing_provider,
  metadata jsonb not null default '{}'::jsonb check (jsonb_typeof(metadata) = 'object'),
  created_at timestamptz not null default now()
);

create index plans_active_order_idx on public.plans (is_active, sort_order);
create index payment_customers_user_idx on public.payment_customers (user_id, provider);
create index subscriptions_user_status_idx on public.subscriptions (user_id, status, updated_at desc);
create index subscriptions_workspace_idx on public.subscriptions (workspace_id, updated_at desc);
create index transactions_user_created_idx on public.payment_transactions (user_id, created_at desc);
create index transactions_subscription_idx on public.payment_transactions (subscription_id, created_at desc);
create index payment_events_status_idx on public.payment_events (status, received_at);
create index usage_user_period_idx on public.usage_records (user_id, period_started_at desc);
create index billing_audit_user_created_idx on public.billing_audit_logs (user_id, created_at desc);
create unique index subscriptions_early_trial_once_idx
  on public.subscriptions (user_id) where trial_source = 'early_waitlist';
create unique index subscriptions_one_entitled_idx
  on public.subscriptions (user_id)
  where status in ('trialing', 'active', 'past_due');

insert into public.plans
  (code, name, description, monthly_price_cents, yearly_price_cents, monthly_ai_credits, storage_mb, seats, features, sort_order)
values
  ('free', 'Free', 'Para conhecer a Nova e organizar o essencial.', 0, 0, 100, 250, 1,
    '["100 créditos de IA por mês", "250 MB de documentos", "Tarefas e conversas"]'::jsonb, 10),
  ('professional', 'Professional', 'Para profissionais que querem uma assistente executiva diária.', 5900, 59000, 5000, 10240, 1,
    '["5.000 créditos de IA por mês", "10 GB de documentos", "Histórico e automações avançadas"]'::jsonb, 20),
  ('business', 'Business', 'Para equipes e operações com maior volume.', 14900, 149000, 20000, 51200, 5,
    '["20.000 créditos de IA por mês", "50 GB de documentos", "Até 5 pessoas", "Prioridade de processamento"]'::jsonb, 30)
on conflict (code) do update set
  name = excluded.name,
  description = excluded.description,
  monthly_price_cents = excluded.monthly_price_cents,
  yearly_price_cents = excluded.yearly_price_cents,
  monthly_ai_credits = excluded.monthly_ai_credits,
  storage_mb = excluded.storage_mb,
  seats = excluded.seats,
  features = excluded.features,
  sort_order = excluded.sort_order,
  updated_at = now();

create or replace function private.prepare_subscription_entitlement()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status in ('trialing', 'active', 'past_due') then
    update public.subscriptions
      set status = case when provider = 'internal' then 'expired'::public.subscription_status else 'cancelled'::public.subscription_status end,
          ended_at = coalesce(ended_at, now()),
          updated_at = now()
      where user_id = new.user_id
        and id <> new.id
        and status in ('trialing', 'active', 'past_due');
  end if;
  return new;
end;
$$;
revoke all on function private.prepare_subscription_entitlement() from public, anon, authenticated;

create or replace function private.sync_subscription_entitlement()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  selected_plan public.plans%rowtype;
begin
  if new.status in ('trialing', 'active', 'past_due') then
    select * into selected_plan from public.plans where id = new.plan_id;
    update public.profiles
      set plan = selected_plan.code,
          monthly_credit_limit = selected_plan.monthly_ai_credits,
          updated_at = now()
      where id = new.user_id;
  elsif tg_op = 'UPDATE' and new.provider <> 'internal' and old.status in ('trialing', 'active', 'past_due') then
    select * into selected_plan from public.plans where code = 'free';
    update public.profiles
      set plan = selected_plan.code,
          monthly_credit_limit = selected_plan.monthly_ai_credits,
          updated_at = now()
      where id = new.user_id
        and not exists (
          select 1 from public.subscriptions s
          where s.user_id = new.user_id and s.id <> new.id
            and s.status in ('trialing', 'active', 'past_due')
        );
    update public.subscriptions
      set status = 'active', ended_at = null, updated_at = now()
      where user_id = new.user_id and provider = 'internal' and status <> 'active'
        and not exists (
          select 1 from public.subscriptions s
          where s.user_id = new.user_id and s.id <> new.id
            and s.status in ('trialing', 'active', 'past_due')
        );
  end if;
  return new;
end;
$$;
revoke all on function private.sync_subscription_entitlement() from public, anon, authenticated;

create or replace function private.audit_subscription_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.billing_audit_logs (user_id, subscription_id, actor_type, action, provider, metadata)
  values (
    new.user_id,
    new.id,
    'system',
    case when tg_op = 'INSERT' then 'subscription.created' else 'subscription.status_changed' end,
    new.provider,
    jsonb_build_object('status', new.status, 'previous_status', case when tg_op = 'UPDATE' then old.status::text else null end)
  );
  return new;
end;
$$;
revoke all on function private.audit_subscription_change() from public, anon, authenticated;

create or replace function private.record_ai_credit_usage()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  month_start timestamptz;
  month_end timestamptz;
  entitled_subscription uuid;
  credits bigint;
begin
  if new.status = 'completed' and (tg_op = 'INSERT' or old.status is distinct from 'completed') then
    month_start := date_trunc('month', coalesce(new.created_at, now()));
    month_end := month_start + interval '1 month';
    credits := ceil((coalesce(new.input_tokens, 0) + coalesce(new.output_tokens, 0))::numeric / 1000)::bigint;
    select id into entitled_subscription from public.subscriptions
      where user_id = new.user_id and status in ('trialing', 'active', 'past_due')
      order by updated_at desc limit 1;
    insert into public.usage_records (user_id, subscription_id, metric, quantity, period_started_at, period_ends_at)
    values (new.user_id, entitled_subscription, 'ai_credits', credits, month_start, month_end)
    on conflict (user_id, metric, period_started_at) do update
      set quantity = public.usage_records.quantity + excluded.quantity,
          subscription_id = excluded.subscription_id,
          updated_at = now();
  end if;
  return new;
end;
$$;
revoke all on function private.record_ai_credit_usage() from public, anon, authenticated;

create trigger prepare_subscription_entitlement
before insert or update of status on public.subscriptions
for each row execute function private.prepare_subscription_entitlement();
create trigger sync_subscription_entitlement
after insert or update of status, plan_id on public.subscriptions
for each row execute function private.sync_subscription_entitlement();
create trigger audit_subscription_change
after insert or update of status on public.subscriptions
for each row execute function private.audit_subscription_change();
create trigger record_ai_credit_usage
after insert or update of status on public.ai_runs
for each row execute function private.record_ai_credit_usage();

do $$
declare table_name text;
begin
  foreach table_name in array array['plans','payment_customers','subscriptions','payment_transactions','usage_records']
  loop
    execute format('create trigger set_%I_updated_at before update on public.%I for each row execute function private.set_updated_at()', table_name, table_name);
  end loop;
end $$;

-- Give existing accounts a real Free subscription and preserve the same rule
-- for accounts created after this migration.
insert into public.subscriptions (user_id, workspace_id, plan_id, provider, status, billing_interval)
select p.id, w.id, plan.id, 'internal', 'active', 'monthly'
from public.profiles p
join public.plans plan on plan.code = 'free'
left join lateral (
  select id from public.workspaces where owner_id = p.id order by created_at limit 1
) w on true
where not exists (select 1 from public.subscriptions s where s.user_id = p.id);

insert into public.usage_records (user_id, subscription_id, metric, quantity, period_started_at, period_ends_at)
select r.user_id, s.id, 'ai_credits',
  sum(ceil((coalesce(r.input_tokens, 0) + coalesce(r.output_tokens, 0))::numeric / 1000))::bigint,
  date_trunc('month', now()), date_trunc('month', now()) + interval '1 month'
from public.ai_runs r
left join lateral (
  select id from public.subscriptions where user_id = r.user_id
    and status in ('trialing', 'active', 'past_due') order by updated_at desc limit 1
) s on true
where r.status = 'completed' and r.created_at >= date_trunc('month', now())
group by r.user_id, s.id
on conflict (user_id, metric, period_started_at) do update
set quantity = excluded.quantity, subscription_id = excluded.subscription_id, updated_at = now();

create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  display_name text;
  personal_workspace_id uuid;
  free_plan_id uuid;
begin
  display_name := coalesce(
    nullif(new.raw_user_meta_data ->> 'name', ''),
    nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
    'Usuário'
  );
  insert into public.profiles (id, email, name)
  values (new.id, coalesce(new.email, ''), display_name)
  on conflict (id) do nothing;
  insert into public.workspaces (owner_id, name, type)
  values (new.id, display_name || ' - Workspace', 'personal')
  on conflict (owner_id) where type = 'personal' do nothing
  returning id into personal_workspace_id;
  if personal_workspace_id is null then
    select id into personal_workspace_id from public.workspaces
      where owner_id = new.id and type = 'personal' limit 1;
  end if;
  select id into free_plan_id from public.plans where code = 'free';
  insert into public.subscriptions (user_id, workspace_id, plan_id, provider, status)
  values (new.id, personal_workspace_id, free_plan_id, 'internal', 'active')
  on conflict do nothing;
  return new;
end;
$$;
revoke all on function private.handle_new_user() from public, anon, authenticated;

alter table public.plans enable row level security;
alter table public.payment_customers enable row level security;
alter table public.subscriptions enable row level security;
alter table public.payment_transactions enable row level security;
alter table public.payment_events enable row level security;
alter table public.usage_records enable row level security;
alter table public.billing_audit_logs enable row level security;

create policy plans_public_read on public.plans for select to anon, authenticated
using (is_active);
create policy payment_customers_select_own on public.payment_customers for select to authenticated
using ((select auth.uid()) = user_id);
create policy subscriptions_select_own on public.subscriptions for select to authenticated
using ((select auth.uid()) = user_id);
create policy payment_transactions_select_own on public.payment_transactions for select to authenticated
using ((select auth.uid()) = user_id);
create policy usage_records_select_own on public.usage_records for select to authenticated
using ((select auth.uid()) = user_id);

-- Explicit Data API exposure for the intentional read-only browser surface.
grant select on public.plans to anon, authenticated;
grant select on public.payment_customers, public.subscriptions,
  public.payment_transactions, public.usage_records to authenticated;
grant all privileges on public.plans, public.payment_customers, public.subscriptions,
  public.payment_transactions, public.payment_events, public.usage_records,
  public.billing_audit_logs to service_role;

do $$
declare table_name text;
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach table_name in array array['subscriptions','payment_transactions','usage_records']
    loop
      if not exists (
        select 1 from pg_publication_tables
        where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = table_name
      ) then
        execute format('alter publication supabase_realtime add table public.%I', table_name);
      end if;
      execute format('alter table public.%I replica identity full', table_name);
    end loop;
  end if;
end $$;

notify pgrst, 'reload schema';
