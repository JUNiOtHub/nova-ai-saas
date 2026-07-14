-- Read-only post-deployment verification for the Nova AI schema.
do $$
declare
  expected_tables text[] := array[
    'profiles','waitlist','workspaces','chats','chat_messages','tasks','reminders',
    'calendar_events','documents','notifications','memories','integrations','ai_runs','audit_logs',
    'plans','subscriptions','payment_customers','payment_transactions','payment_events',
    'usage_records','billing_audit_logs','favorites'
  ];
  expected_realtime text[] := array[
    'chats','chat_messages','tasks','notifications','documents','calendar_events',
    'subscriptions','payment_transactions','usage_records','favorites','integrations'
  ];
  missing_tables text[];
  missing_rls text[];
  missing_realtime text[];
begin
  select array_agg(name order by name) into missing_tables
  from unnest(expected_tables) as name
  where not exists (
    select 1 from information_schema.tables
    where table_schema = 'public' and table_name = name
  );

  select array_agg(name order by name) into missing_rls
  from unnest(expected_tables) as name
  where not exists (
    select 1 from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relname = name and c.relrowsecurity
  );

  select array_agg(name order by name) into missing_realtime
  from unnest(expected_realtime) as name
  where not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = name
  );

  if missing_tables is not null then
    raise exception 'Missing public tables: %', array_to_string(missing_tables, ', ');
  end if;
  if missing_rls is not null then
    raise exception 'Tables without RLS: %', array_to_string(missing_rls, ', ');
  end if;
  if missing_realtime is not null then
    raise exception 'Missing Realtime tables: %', array_to_string(missing_realtime, ', ');
  end if;
  if not exists (select 1 from storage.buckets where id = 'documents' and public = false) then
    raise exception 'Private documents storage bucket is missing';
  end if;
end $$;

select table_name
from information_schema.tables
where table_schema = 'public' and table_type = 'BASE TABLE'
order by table_name;

select event_object_schema as schema_name, event_object_table as table_name, trigger_name
from information_schema.triggers
where event_object_schema in ('auth', 'public')
order by event_object_schema, event_object_table, trigger_name;

select routine_schema, routine_name
from information_schema.routines
where routine_schema = 'private'
order by routine_name;

select schemaname, tablename, policyname, cmd
from pg_policies
where schemaname in ('public', 'storage')
order by schemaname, tablename, policyname;

select schemaname, tablename
from pg_publication_tables
where pubname = 'supabase_realtime' and schemaname = 'public'
order by tablename;
