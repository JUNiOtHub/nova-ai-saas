-- Premium workspace preferences and cross-device favorites.
alter table public.profiles
  add column dashboard_card_order text[] not null default array['tasks','chats','documents'],
  add column sound_enabled boolean not null default false,
  add column reduced_motion boolean not null default false,
  add column focus_mode boolean not null default false;

alter table public.profiles add constraint profiles_dashboard_card_order_check
  check (
    cardinality(dashboard_card_order) = 3
    and dashboard_card_order @> array['tasks','chats','documents']::text[]
  );

create table public.favorites (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  entity_type text not null check (entity_type in ('chat', 'task', 'document')),
  entity_id uuid not null,
  created_at timestamptz not null default now(),
  unique (user_id, entity_type, entity_id)
);

create index favorites_user_created_idx on public.favorites (user_id, created_at desc);
alter table public.favorites enable row level security;

create policy favorites_select_own on public.favorites for select to authenticated
using ((select auth.uid()) = user_id);
create policy favorites_insert_own on public.favorites for insert to authenticated
with check ((select auth.uid()) = user_id);
create policy favorites_update_own on public.favorites for update to authenticated
using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy favorites_delete_own on public.favorites for delete to authenticated
using ((select auth.uid()) = user_id);

grant select, insert, update, delete on public.favorites to authenticated;
grant update (dashboard_card_order, sound_enabled, reduced_motion, focus_mode)
  on public.profiles to authenticated;
grant all privileges on public.favorites to service_role;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
    and not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'favorites'
    ) then
    alter publication supabase_realtime add table public.favorites;
  end if;
end $$;

notify pgrst, 'reload schema';
