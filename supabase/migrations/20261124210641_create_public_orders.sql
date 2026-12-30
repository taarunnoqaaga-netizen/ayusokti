-- Recovered from Supabase migration history on 2026-12-30.
-- The one-time admin bootstrap token hash is redacted where present.
create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  customer_name text not null check (char_length(trim(customer_name)) between 2 and 120),
  phone text not null check (char_length(trim(phone)) between 8 and 24),
  address text not null check (char_length(trim(address)) between 8 and 1000),
  quantity integer not null default 1 check (quantity between 1 and 10),
  payment_method text not null default 'cash_on_delivery'
    check (payment_method in ('cash_on_delivery', 'other')),
  status text not null default 'new'
    check (status in ('new', 'confirmed', 'processing', 'shipped', 'cancelled')),
  created_at timestamptz not null default now()
);

alter table public.orders enable row level security;

revoke all on table public.orders from anon, authenticated;
grant insert on table public.orders to anon, authenticated;

drop policy if exists "Public can submit orders" on public.orders;
create policy "Public can submit orders"
  on public.orders
  for insert
  to anon, authenticated
  with check (true);

create index if not exists orders_created_at_idx
  on public.orders (created_at desc);
