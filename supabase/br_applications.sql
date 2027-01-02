-- Tabela das aplicações no Brasil (aba Carteira).
-- Rode no SQL Editor do Supabase.
create table if not exists public.br_applications (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  date text not null,
  institution text not null,
  amount_brl numeric not null,
  cdi_percent numeric not null default 102,
  created_at timestamptz not null default now()
);

alter table public.br_applications enable row level security;

drop policy if exists "br_applications_select_own" on public.br_applications;
drop policy if exists "br_applications_insert_own" on public.br_applications;
drop policy if exists "br_applications_update_own" on public.br_applications;
drop policy if exists "br_applications_delete_own" on public.br_applications;

create policy "br_applications_select_own" on public.br_applications
  for select using (auth.uid() = user_id);
create policy "br_applications_insert_own" on public.br_applications
  for insert with check (auth.uid() = user_id);
create policy "br_applications_update_own" on public.br_applications
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "br_applications_delete_own" on public.br_applications
  for delete using (auth.uid() = user_id);
