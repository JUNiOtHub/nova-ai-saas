-- Final hardening for Data API grants, ownership integrity, existing users,
-- auditability, and the exact Realtime surface consumed by the application.

-- Foreign-key and query indexes used by the dashboard and RLS checks.
create unique index if not exists workspaces_one_personal_owner_idx
  on public.workspaces (owner_id) where type = 'personal';
create index if not exists workspaces_owner_idx on public.workspaces (owner_id);
create index if not exists chats_workspace_idx on public.chats (workspace_id);
create index if not exists messages_user_created_idx on public.chat_messages (user_id, created_at);
create index if not exists tasks_workspace_idx on public.tasks (workspace_id);
create index if not exists tasks_parent_idx on public.tasks (parent_task_id);
create index if not exists reminders_user_scheduled_idx on public.reminders (user_id, scheduled_at);
create index if not exists reminders_task_idx on public.reminders (task_id);
create index if not exists calendar_user_start_idx on public.calendar_events (user_id, start_at);
create index if not exists documents_workspace_idx on public.documents (workspace_id);
create index if not exists memories_user_confirmed_idx on public.memories (user_id, confirmed);
create index if not exists ai_runs_chat_idx on public.ai_runs (chat_id);
create index if not exists audit_logs_user_created_idx on public.audit_logs (user_id, created_at desc);

-- Authentication bootstrap that also supports users without an email address.
create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  display_name text;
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
  on conflict (owner_id) where type = 'personal' do nothing;

  return new;
end;
$$;
revoke all on function private.handle_new_user() from public, anon, authenticated;

-- A first push can happen after accounts already exist. Backfill them without
-- forcing those users through onboarding again.
insert into public.profiles (id, email, name, onboarding_completed)
select
  users.id,
  coalesce(users.email, ''),
  coalesce(
    nullif(users.raw_user_meta_data ->> 'name', ''),
    nullif(split_part(coalesce(users.email, ''), '@', 1), ''),
    'Usuário'
  ),
  true
from auth.users as users
on conflict (id) do nothing;

insert into public.workspaces (owner_id, name, type)
select
  users.id,
  coalesce(
    nullif(users.raw_user_meta_data ->> 'name', ''),
    nullif(split_part(coalesce(users.email, ''), '@', 1), ''),
    'Usuário'
  ) || ' - Workspace',
  'personal'
from auth.users as users
where not exists (
  select 1 from public.workspaces as workspaces
  where workspaces.owner_id = users.id and workspaces.type = 'personal'
);

-- Enforce ownership across relationships even for writes performed outside
-- PostgREST. This prevents attaching a user's row to another user's resource.
create or replace function private.enforce_user_relationships()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_table_name = 'chats' then
    if new.workspace_id is not null and not exists (
      select 1 from public.workspaces w where w.id = new.workspace_id and w.owner_id = new.user_id
    ) then
      raise exception 'workspace does not belong to the row owner' using errcode = '23514';
    end if;
  elsif tg_table_name = 'chat_messages' then
    if not exists (
      select 1 from public.chats c where c.id = new.chat_id and c.user_id = new.user_id
    ) then
      raise exception 'chat does not belong to the message owner' using errcode = '23514';
    end if;
  elsif tg_table_name = 'tasks' then
    if new.workspace_id is not null and not exists (
      select 1 from public.workspaces w where w.id = new.workspace_id and w.owner_id = new.user_id
    ) then
      raise exception 'workspace does not belong to the task owner' using errcode = '23514';
    end if;
    if new.parent_task_id is not null and not exists (
      select 1 from public.tasks t where t.id = new.parent_task_id and t.user_id = new.user_id
    ) then
      raise exception 'parent task does not belong to the task owner' using errcode = '23514';
    end if;
  elsif tg_table_name = 'reminders' then
    if new.task_id is not null and not exists (
      select 1 from public.tasks t where t.id = new.task_id and t.user_id = new.user_id
    ) then
      raise exception 'task does not belong to the reminder owner' using errcode = '23514';
    end if;
  elsif tg_table_name = 'documents' then
    if new.workspace_id is not null and not exists (
      select 1 from public.workspaces w where w.id = new.workspace_id and w.owner_id = new.user_id
    ) then
      raise exception 'workspace does not belong to the document owner' using errcode = '23514';
    end if;
  end if;
  return new;
end;
$$;
revoke all on function private.enforce_user_relationships() from public, anon, authenticated;

drop trigger if exists enforce_chat_relationships on public.chats;
create trigger enforce_chat_relationships before insert or update on public.chats
for each row execute function private.enforce_user_relationships();
drop trigger if exists enforce_message_relationships on public.chat_messages;
create trigger enforce_message_relationships before insert or update on public.chat_messages
for each row execute function private.enforce_user_relationships();
drop trigger if exists enforce_task_relationships on public.tasks;
create trigger enforce_task_relationships before insert or update on public.tasks
for each row execute function private.enforce_user_relationships();
drop trigger if exists enforce_reminder_relationships on public.reminders;
create trigger enforce_reminder_relationships before insert or update on public.reminders
for each row execute function private.enforce_user_relationships();
drop trigger if exists enforce_document_relationships on public.documents;
create trigger enforce_document_relationships before insert or update on public.documents
for each row execute function private.enforce_user_relationships();

-- Complete task timestamps for both INSERT and UPDATE operations.
create or replace function private.task_completion_notification()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  should_notify boolean := false;
begin
  if new.status = 'completed' then
    if tg_op = 'INSERT' then
      should_notify := true;
    else
      should_notify := old.status is distinct from 'completed';
    end if;
  end if;

  if should_notify then
    new.completed_at := coalesce(new.completed_at, now());
    insert into public.notifications (user_id, type, title, message, action_url, priority)
    values (new.user_id, 'task_completed', 'Tarefa concluída', new.title, '/dashboard?view=tasks', 'low');
  elsif new.status <> 'completed' then
    new.completed_at := null;
  end if;
  return new;
end;
$$;
revoke all on function private.task_completion_notification() from public, anon, authenticated;
drop trigger if exists task_completion on public.tasks;
create trigger task_completion before insert or update on public.tasks
for each row execute function private.task_completion_notification();

-- Minimal audit metadata: no message bodies, extracted document text, or secrets.
create or replace function private.audit_user_mutation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_user uuid;
  target_id uuid;
begin
  if tg_op = 'DELETE' then
    target_user := old.user_id;
    target_id := old.id;
  else
    target_user := new.user_id;
    target_id := new.id;
  end if;

  insert into public.audit_logs (user_id, action, entity_type, entity_id, metadata)
  values (target_user, lower(tg_op), tg_table_name, target_id, jsonb_build_object('source', 'database_trigger'));

  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;
revoke all on function private.audit_user_mutation() from public, anon, authenticated;

drop trigger if exists audit_chats on public.chats;
create trigger audit_chats after insert or update or delete on public.chats
for each row execute function private.audit_user_mutation();
drop trigger if exists audit_tasks on public.tasks;
create trigger audit_tasks after insert or update or delete on public.tasks
for each row execute function private.audit_user_mutation();
drop trigger if exists audit_documents on public.documents;
create trigger audit_documents after insert or update or delete on public.documents
for each row execute function private.audit_user_mutation();
drop trigger if exists audit_integrations on public.integrations;
create trigger audit_integrations after insert or update or delete on public.integrations
for each row execute function private.audit_user_mutation();

-- Replace broad policies with explicit least-privilege policies.
drop policy if exists profiles_select_own on public.profiles;
drop policy if exists profiles_update_own on public.profiles;
drop policy if exists workspaces_own on public.workspaces;
drop policy if exists workspaces_select_own on public.workspaces;
drop policy if exists workspaces_insert_own on public.workspaces;
drop policy if exists workspaces_update_own on public.workspaces;
drop policy if exists workspaces_delete_own on public.workspaces;

create policy profiles_select_own on public.profiles for select to authenticated
using ((select auth.uid()) = id);
create policy profiles_update_own on public.profiles for update to authenticated
using ((select auth.uid()) = id) with check ((select auth.uid()) = id);
create policy workspaces_select_own on public.workspaces for select to authenticated
using ((select auth.uid()) = owner_id);
create policy workspaces_insert_own on public.workspaces for insert to authenticated
with check ((select auth.uid()) = owner_id);
create policy workspaces_update_own on public.workspaces for update to authenticated
using ((select auth.uid()) = owner_id) with check ((select auth.uid()) = owner_id);
create policy workspaces_delete_own on public.workspaces for delete to authenticated
using ((select auth.uid()) = owner_id);

do $$
declare
  table_name text;
begin
  foreach table_name in array array['chats','chat_messages','tasks','reminders','calendar_events','documents','memories']
  loop
    execute format('drop policy if exists %I_select_own on public.%I', table_name, table_name);
    execute format('drop policy if exists %I_insert_own on public.%I', table_name, table_name);
    execute format('drop policy if exists %I_update_own on public.%I', table_name, table_name);
    execute format('drop policy if exists %I_delete_own on public.%I', table_name, table_name);
    execute format('create policy %I_select_own on public.%I for select to authenticated using ((select auth.uid()) = user_id)', table_name, table_name);
    execute format('create policy %I_insert_own on public.%I for insert to authenticated with check ((select auth.uid()) = user_id)', table_name, table_name);
    execute format('create policy %I_update_own on public.%I for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)', table_name, table_name);
    execute format('create policy %I_delete_own on public.%I for delete to authenticated using ((select auth.uid()) = user_id)', table_name, table_name);
  end loop;
end $$;

drop policy if exists integrations_select_own on public.integrations;
drop policy if exists integrations_insert_own on public.integrations;
drop policy if exists integrations_update_own on public.integrations;
drop policy if exists integrations_delete_own on public.integrations;
create policy integrations_select_own on public.integrations for select to authenticated
using ((select auth.uid()) = user_id);

-- Explicit grants are required by the current Supabase Data API defaults.
revoke all privileges on all tables in schema public from anon, authenticated;
grant usage on schema public to anon, authenticated, service_role;

grant select on public.profiles to authenticated;
grant update (name, avatar_url, profession, company_name, preferred_language, timezone, working_hours,
  primary_goal, response_style, permission_mode, onboarding_completed, theme, accent_color, ui_density)
  on public.profiles to authenticated;
grant select, insert, update, delete on public.workspaces, public.chats, public.chat_messages,
  public.tasks, public.reminders, public.calendar_events, public.documents, public.memories
  to authenticated;
grant select, delete on public.notifications to authenticated;
grant update (read_at) on public.notifications to authenticated;
grant select (id, user_id, provider, status, last_error, connected_at, created_at, updated_at)
  on public.integrations to authenticated;

grant all privileges on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;

alter default privileges for role postgres in schema public
  revoke select, insert, update, delete on tables from anon, authenticated;
alter default privileges for role postgres in schema public
  revoke usage, select on sequences from anon, authenticated;
alter default privileges for role postgres in schema public
  revoke execute on functions from public, anon, authenticated;

-- Realtime contains exactly the tables consumed by NovaDashboard.
do $$
declare
  table_name text;
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach table_name in array array['chats','chat_messages','tasks','notifications','documents','calendar_events']
    loop
      if not exists (
        select 1 from pg_publication_tables
        where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = table_name
      ) then
        execute format('alter publication supabase_realtime add table public.%I', table_name);
      end if;
      execute format('alter table public.%I replica identity full', table_name);
    end loop;

    if exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'waitlist'
    ) then
      execute 'alter publication supabase_realtime drop table public.waitlist';
    end if;
  end if;
end $$;

notify pgrst, 'reload schema';
