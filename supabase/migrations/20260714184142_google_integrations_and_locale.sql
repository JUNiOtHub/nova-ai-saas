-- Google workspace connections with non-secret status metadata.
alter table public.integrations
  add column account_email text,
  add column scopes text[] not null default '{}'::text[],
  add column expires_at timestamptz;

create policy integrations_insert_own on public.integrations for insert to authenticated
with check ((select auth.uid()) = user_id);
create policy integrations_update_own on public.integrations for update to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);
create policy integrations_delete_own on public.integrations for delete to authenticated
using ((select auth.uid()) = user_id);

revoke select on public.integrations from authenticated;
grant select (
  id, user_id, provider, status, last_error, connected_at, created_at, updated_at,
  account_email, scopes, expires_at
) on public.integrations to authenticated;
grant insert, update, delete on public.integrations to authenticated;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
    and not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'integrations'
    ) then
    alter publication supabase_realtime add table public.integrations;
  end if;
end $$;

notify pgrst, 'reload schema';
