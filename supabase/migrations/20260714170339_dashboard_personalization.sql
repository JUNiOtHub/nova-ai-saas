alter table public.profiles
  add column if not exists theme text not null default 'system'
    check (theme in ('light', 'dark', 'system')),
  add column if not exists accent_color text not null default 'emerald'
    check (accent_color in ('emerald', 'violet', 'ocean', 'sunset', 'rose')),
  add column if not exists ui_density text not null default 'comfortable'
    check (ui_density in ('comfortable', 'compact'));

grant update (theme, accent_color, ui_density) on public.profiles to authenticated;
