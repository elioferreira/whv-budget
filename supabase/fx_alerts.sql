-- Tabela do alerta de cotação NZD -> BRL (aba Carteira).
-- Rode no SQL Editor do Supabase.
create table if not exists public.fx_alerts (
  user_id uuid primary key references auth.users(id) on delete cascade,
  target numeric not null default 0,
  direction text not null default 'above' check (direction in ('above', 'below')),
  start_rate numeric,
  active boolean not null default true,
  updated_at timestamptz not null default now()
);

alter table public.fx_alerts enable row level security;
drop policy if exists "fx_alerts_select_own" on public.fx_alerts;
drop policy if exists "fx_alerts_insert_own" on public.fx_alerts;
drop policy if exists "fx_alerts_update_own" on public.fx_alerts;
drop policy if exists "fx_alerts_delete_own" on public.fx_alerts;

create policy "fx_alerts_select_own" on public.fx_alerts
  for select using (auth.uid() = user_id);
create policy "fx_alerts_insert_own" on public.fx_alerts
  for insert with check (auth.uid() = user_id);
create policy "fx_alerts_update_own" on public.fx_alerts
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "fx_alerts_delete_own" on public.fx_alerts
  for delete using (auth.uid() = user_id);
