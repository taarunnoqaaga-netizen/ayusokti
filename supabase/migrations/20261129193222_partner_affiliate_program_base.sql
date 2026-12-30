-- Recovered from Supabase migration history on 2026-12-30.
create extension if not exists pgcrypto;
create table if not exists public.partners (
 id uuid primary key references auth.users(id) on delete cascade,
 partner_code text unique not null default upper(substr(encode(gen_random_bytes(8),'hex'),1,10)),
 full_name text,
 phone text,
 bkash_number text,
 status text not null default 'active' check (status in ('active','suspended','pending')),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create table if not exists public.partner_commissions (
 id uuid primary key default gen_random_uuid(),
 partner_id uuid not null references public.partners(id) on delete cascade,
 order_id uuid not null references public.orders(id) on delete cascade,
 order_total numeric(12,2) not null,
 commission_amount numeric(12,2) not null,
 status text not null default 'pending' check(status in ('pending','available','withdrawn','reversed')),
 created_at timestamptz not null default now(),
 unique(order_id)
);
create table if not exists public.partner_withdrawals (
 id uuid primary key default gen_random_uuid(),
 partner_id uuid not null references public.partners(id) on delete cascade,
 amount numeric(12,2) not null check(amount > 0),
 bkash_number text not null,
 status text not null default 'pending' check(status in ('pending','approved','paid','rejected')),
 admin_note text,
 requested_at timestamptz not null default now(),
 processed_at timestamptz,
 processed_by uuid references auth.users(id)
);
alter table public.orders add column if not exists referral_code text;
alter table public.orders add column if not exists partner_id uuid references public.partners(id);
alter table public.orders add column if not exists partner_discount numeric(12,2) not null default 0;
alter table public.orders add column if not exists partner_commission numeric(12,2) not null default 0;
create index if not exists partner_commissions_partner_status_idx on public.partner_commissions(partner_id,status);
create index if not exists partner_withdrawals_partner_status_idx on public.partner_withdrawals(partner_id,status);
alter table public.partners enable row level security;
alter table public.partner_commissions enable row level security;
alter table public.partner_withdrawals enable row level security;
drop policy if exists "partners read own profile" on public.partners;
create policy "partners read own profile" on public.partners for select to authenticated using (id=auth.uid());
drop policy if exists "partners update own payment details" on public.partners;
create policy "partners update own payment details" on public.partners for update to authenticated using (id=auth.uid()) with check (id=auth.uid());
drop policy if exists "partners read own commissions" on public.partner_commissions;
create policy "partners read own commissions" on public.partner_commissions for select to authenticated using (partner_id=auth.uid());
drop policy if exists "partners read own withdrawals" on public.partner_withdrawals;
create policy "partners read own withdrawals" on public.partner_withdrawals for select to authenticated using (partner_id=auth.uid());
create or replace function public.partner_join(p_name text default null, p_bkash text default null)
returns public.partners language plpgsql security definer set search_path=public,auth as $$
declare u uuid:=auth.uid(); r public.partners;
begin
 if u is null then raise exception 'Please sign in first'; end if;
 insert into public.partners(id,full_name,phone,bkash_number)
 values(u,nullif(trim(p_name),''),(select phone from public.customer_profiles where id=u),nullif(trim(p_bkash),''))
 on conflict(id) do update set full_name=coalesce(nullif(trim(p_name),''),partners.full_name), bkash_number=coalesce(nullif(trim(p_bkash),''),partners.bkash_number),updated_at=now()
 returning * into r;
 return r;
end $$;
create or replace function public.partner_request_withdrawal(p_amount numeric,p_bkash text)
returns uuid language plpgsql security definer set search_path=public as $$
declare u uuid:=auth.uid(); avail numeric; wid uuid;
begin
 if u is null then raise exception 'Please sign in'; end if;
 select coalesce(sum(commission_amount),0) into avail from public.partner_commissions where partner_id=u and status='available';
 if p_amount<=0 or p_amount>avail then raise exception 'Insufficient available commission'; end if;
 if length(trim(coalesce(p_bkash,'')))<8 then raise exception 'Enter a valid bKash number'; end if;
 insert into public.partner_withdrawals(partner_id,amount,bkash_number) values(u,p_amount,trim(p_bkash)) returning id into wid;
 update public.partner_commissions set status='withdrawn' where partner_id=u and status='available';
 return wid;
end $$;
create or replace function public.partner_admin_process_withdrawal(p_id uuid,p_status text,p_note text default null)
returns boolean language plpgsql security definer set search_path=public as $$
begin
 if not exists(select 1 from public.staff_profiles where user_id=auth.uid() and is_active and role in ('admin','super_admin')) then raise exception 'Admin access required'; end if;
 if p_status not in ('paid','rejected') then raise exception 'Invalid status'; end if;
 update public.partner_withdrawals set status=p_status,admin_note=p_note,processed_at=now(),processed_by=auth.uid() where id=p_id and status='pending';
 if not found then raise exception 'Request not pending'; end if;
 if p_status='rejected' then update public.partner_commissions set status='available' where partner_id=(select partner_id from public.partner_withdrawals where id=p_id) and status='withdrawn'; end if;
 return true;
end $$;
grant execute on function public.partner_join(text,text) to authenticated;
grant execute on function public.partner_request_withdrawal(numeric,text) to authenticated;
grant execute on function public.partner_admin_process_withdrawal(uuid,text,text) to authenticated;
