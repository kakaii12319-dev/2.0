-- Novo AI Studio: perfis, carteira de créditos e histórico.
-- Execute este arquivo no SQL Editor do seu projeto Supabase.

create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  credits integer not null default 30 check (credits >= 0),
  plan text not null default 'free' check (plan in ('free', 'starter', 'pro', 'studio')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.credit_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  amount integer not null,
  reason text not null,
  reference_id uuid,
  created_at timestamptz not null default now()
);

create table if not exists public.generations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  mode text not null check (mode in ('text', 'image', 'avatar', 'story')),
  prompt text not null,
  aspect_ratio text not null default '16:9',
  duration_seconds integer not null default 5 check (duration_seconds between 1 and 60),
  status text not null default 'queued' check (status in ('queued', 'processing', 'completed', 'failed')),
  provider text,
  provider_job_id text,
  output_url text,
  error_message text,
  credits_charged integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists generations_user_created_idx on public.generations(user_id, created_at desc);
create index if not exists credit_transactions_user_created_idx on public.credit_transactions(user_id, created_at desc);

alter table public.profiles enable row level security;
alter table public.credit_transactions enable row level security;
alter table public.generations enable row level security;

drop policy if exists "Users can read own profile" on public.profiles;
create policy "Users can read own profile" on public.profiles for select using (auth.uid() = id);
drop policy if exists "Users can update own profile name" on public.profiles;
create policy "Users can update own profile name" on public.profiles for update using (auth.uid() = id) with check (auth.uid() = id);

drop policy if exists "Users can read own credit history" on public.credit_transactions;
create policy "Users can read own credit history" on public.credit_transactions for select using (auth.uid() = user_id);

drop policy if exists "Users can read own generations" on public.generations;
create policy "Users can read own generations" on public.generations for select using (auth.uid() = user_id);
drop policy if exists "Users can create own generations" on public.generations;
create policy "Users can create own generations" on public.generations for insert with check (auth.uid() = user_id);
drop policy if exists "Users can update own generations" on public.generations;
create policy "Users can update own generations" on public.generations for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name, credits, plan)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'full_name', ''), 30, 'free')
  on conflict (id) do nothing;

  insert into public.credit_transactions (user_id, amount, reason)
  values (new.id, 30, 'Créditos de boas-vindas')
  on conflict do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute procedure public.handle_new_user();

-- Débito atômico: evita saldo negativo e não confia no saldo enviado pelo navegador.
create or replace function public.spend_credits(p_amount integer, p_reason text, p_reference_id uuid default null)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  new_balance integer;
  current_user_id uuid := auth.uid();
begin
  if current_user_id is null then raise exception 'Autenticação necessária'; end if;
  if p_amount is null or p_amount <= 0 then raise exception 'Quantidade de créditos inválida'; end if;

  update public.profiles
  set credits = credits - p_amount, updated_at = now()
  where id = current_user_id and credits >= p_amount
  returning credits into new_balance;

  if new_balance is null then raise exception 'Créditos insuficientes'; end if;

  insert into public.credit_transactions(user_id, amount, reason, reference_id)
  values (current_user_id, -p_amount, coalesce(p_reason, 'Geração de conteúdo'), p_reference_id);

  return new_balance;
end;
$$;

revoke all on function public.spend_credits(integer, text, uuid) from public;
grant execute on function public.spend_credits(integer, text, uuid) to authenticated;
