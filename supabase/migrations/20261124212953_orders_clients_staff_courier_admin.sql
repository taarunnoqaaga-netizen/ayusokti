-- Recovered from Supabase migration history on 2026-12-30.
-- The one-time admin bootstrap token hash is redacted where present.
create table if not exists public.clients (
  id uuid primary key default gen_random_uuid(),
  full_name text not null,
  phone text not null unique,
  email text,
  last_address text,
  notes text not null default '',
  tags text[] not null default '{}',
  total_orders integer not null default 0,
  total_spent numeric(12,2) not null default 0,
  last_order_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.orders
  add column if not exists customer_id uuid references public.clients(id) on delete set null,
  add column if not exists invoice text unique,
  add column if not exists product_name text not null default 'Luxiva Herbal Wellness',
  add column if not exists unit_price numeric(12,2) not null default 1500,
  add column if not exists shipping_charge numeric(12,2) not null default 80,
  add column if not exists subtotal numeric(12,2) not null default 1500,
  add column if not exists total numeric(12,2) not null default 1580,
  add column if not exists district text,
  add column if not exists thana text,
  add column if not exists area text,
  add column if not exists internal_note text not null default '',
  add column if not exists source text not null default 'website',
  add column if not exists assigned_to uuid references auth.users(id) on delete set null,
  add column if not exists payment_status text not null default 'unpaid',
  add column if not exists courier_provider text,
  add column if not exists courier_consignment_id text,
  add column if not exists courier_tracking_code text,
  add column if not exists courier_status text,
  add column if not exists courier_booked_at timestamptz,
  add column if not exists courier_response jsonb,
  add column if not exists last_contacted_at timestamptz,
  add column if not exists follow_up_at timestamptz,
  add column if not exists archived_at timestamptz,
  add column if not exists updated_at timestamptz not null default now();

alter table public.orders drop constraint if exists orders_status_check;
alter table public.orders add constraint orders_status_check
  check (status in ('new','confirmed','processing','booked','shipped','delivered','cancelled','returned','hold'));

alter table public.orders drop constraint if exists orders_payment_status_check;
alter table public.orders add constraint orders_payment_status_check
  check (payment_status in ('unpaid','paid','partial','refunded'));

create index if not exists orders_status_created_idx on public.orders(status, created_at desc);
create index if not exists orders_phone_idx on public.orders(phone);
create index if not exists orders_invoice_idx on public.orders(invoice);
create index if not exists orders_courier_tracking_idx on public.orders(courier_tracking_code);
create index if not exists clients_last_order_idx on public.clients(last_order_at desc);

create table if not exists public.order_events (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  actor_user_id uuid references auth.users(id) on delete set null,
  event_type text not null,
  description text not null default '',
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists order_events_order_created_idx on public.order_events(order_id, created_at desc);

create table if not exists public.staff_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  username text not null unique check (username ~ '^[a-zA-Z0-9_.-]{3,32}$'),
  display_name text not null default '',
  role text not null default 'subadmin' check (role in ('admin','subadmin')),
  permissions jsonb not null default '[]'::jsonb,
  is_active boolean not null default true,
  created_by uuid references auth.users(id) on delete set null,
  last_login_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_user_id uuid references auth.users(id) on delete set null,
  actor_username text not null default '',
  action text not null,
  entity_type text not null default '',
  entity_id text not null default '',
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists audit_logs_created_idx on public.audit_logs(created_at desc);

create table if not exists public.admin_bootstrap_tokens (
  id text primary key,
  token_hash text not null,
  expires_at timestamptz not null,
  used_at timestamptz
);
insert into public.admin_bootstrap_tokens(id, token_hash, expires_at, used_at)
values ('initial-admin', 'REDACTED_BOOTSTRAP_TOKEN_HASH', now() + interval '7 days', null)
on conflict (id) do update
set token_hash = excluded.token_hash, expires_at = excluded.expires_at, used_at = null;

create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  description text not null default '',
  price numeric(12,2) not null default 1500 check (price >= 0),
  stock integer not null default 0 check (stock >= 0),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
insert into public.products(name,slug,description,price,stock,is_active)
values ('Luxiva Herbal Wellness','luxiva-herbal-wellness','Herbal wellness product',1500,0,true)
on conflict (slug) do nothing;

create or replace function public.sync_order_client()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  normalized_phone text;
  new_client_id uuid;
begin
  normalized_phone := regexp_replace(new.phone, '[^0-9]', '', 'g');
  if length(normalized_phone) >= 10 then
    insert into public.clients(full_name, phone, last_address, total_orders, total_spent, last_order_at)
    values (trim(new.customer_name), normalized_phone, trim(new.address), 1,
            coalesce(new.quantity,1) * coalesce(new.unit_price,1500) + coalesce(new.shipping_charge,80), now())
    on conflict (phone) do update set
      full_name = excluded.full_name,
      last_address = excluded.last_address,
      total_orders = public.clients.total_orders + 1,
      total_spent = public.clients.total_spent + excluded.total_spent,
      last_order_at = now(),
      updated_at = now()
    returning id into new_client_id;
    new.customer_id := new_client_id;
  end if;

  if new.invoice is null or new.invoice = '' then
    new.invoice := 'LX-' || to_char(now(), 'YYMMDD') || '-' ||
      upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6));
  end if;
  new.subtotal := coalesce(new.unit_price,1500) * coalesce(new.quantity,1);
  new.total := new.subtotal + coalesce(new.shipping_charge,80);
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists orders_sync_client_before_insert on public.orders;
create trigger orders_sync_client_before_insert
before insert on public.orders
for each row execute function public.sync_order_client();

create or replace function public.log_new_order()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.order_events(order_id, event_type, description, details)
  values (new.id, 'created', 'Order received from ' || coalesce(new.source,'website'),
    jsonb_build_object('invoice', new.invoice, 'quantity', new.quantity, 'total', new.total));
  return new;
end;
$$;
drop trigger if exists orders_log_created on public.orders;
create trigger orders_log_created after insert on public.orders
for each row execute function public.log_new_order();

alter table public.clients enable row level security;
alter table public.order_events enable row level security;
alter table public.staff_profiles enable row level security;
alter table public.audit_logs enable row level security;
alter table public.admin_bootstrap_tokens enable row level security;
alter table public.products enable row level security;

revoke all on public.clients from anon, authenticated;
revoke all on public.order_events from anon, authenticated;
revoke all on public.staff_profiles from anon, authenticated;
revoke all on public.audit_logs from anon, authenticated;
revoke all on public.admin_bootstrap_tokens from anon, authenticated;
revoke all on public.products from anon, authenticated;
grant all on public.clients to service_role;
grant all on public.order_events to service_role;
grant all on public.staff_profiles to service_role;
grant all on public.audit_logs to service_role;
grant all on public.admin_bootstrap_tokens to service_role;
grant all on public.products to service_role;
grant all on public.orders to service_role;
revoke all on public.orders from anon, authenticated;
grant insert on public.orders to anon, authenticated;

create or replace function public.set_steadfast_credentials(p_api_key text, p_secret_key text)
returns void
language plpgsql
security definer
set search_path = public, vault, auth
as $$
declare
  caller uuid := auth.uid();
  profile public.staff_profiles%rowtype;
  api_id uuid;
  secret_id uuid;
begin
  if caller is null then raise exception 'Authentication required'; end if;
  select * into profile from public.staff_profiles where user_id = caller and is_active = true;
  if not found or (profile.role <> 'admin' and not (profile.permissions ? 'courier.settings')) then
    raise exception 'Missing permission: courier.settings';
  end if;
  if coalesce(length(trim(p_api_key)),0) < 8 or coalesce(length(trim(p_secret_key)),0) < 8 then
    raise exception 'Invalid Steadfast credentials';
  end if;

  select id into api_id from vault.secrets where name = 'steadfast_api_key' limit 1;
  if api_id is null then
    select (vault.create_secret(trim(p_api_key),'steadfast_api_key','Luxiva Steadfast API key')).id into api_id;
  else
    perform vault.update_secret(api_id,trim(p_api_key),'steadfast_api_key','Luxiva Steadfast API key');
  end if;

  select id into secret_id from vault.secrets where name = 'steadfast_secret_key' limit 1;
  if secret_id is null then
    select (vault.create_secret(trim(p_secret_key),'steadfast_secret_key','Luxiva Steadfast secret key')).id into secret_id;
  else
    perform vault.update_secret(secret_id,trim(p_secret_key),'steadfast_secret_key','Luxiva Steadfast secret key');
  end if;
end;
$$;
revoke all on function public.set_steadfast_credentials(text,text) from public, anon;
grant execute on function public.set_steadfast_credentials(text,text) to authenticated;

create or replace function public.get_steadfast_credentials()
returns table(api_key text, secret_key text)
language sql
security definer
set search_path = public, vault
as $$
  select
    (select decrypted_secret from vault.decrypted_secrets where name='steadfast_api_key' order by created_at desc limit 1),
    (select decrypted_secret from vault.decrypted_secrets where name='steadfast_secret_key' order by created_at desc limit 1);
$$;
revoke all on function public.get_steadfast_credentials() from public, anon, authenticated;
grant execute on function public.get_steadfast_credentials() to service_role;
