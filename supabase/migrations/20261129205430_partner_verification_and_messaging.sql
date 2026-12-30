-- Recovered from Supabase migration history on 2026-12-30.
alter table public.partners
  add column if not exists verified_at timestamptz,
  add column if not exists verified_by uuid references auth.users(id);

alter table public.partners alter column status set default 'pending';

update public.partners
set verified_at = coalesce(verified_at, created_at)
where status = 'active' and verified_at is null;

revoke insert, update on public.partners from anon, authenticated;
grant select on public.partners to authenticated;
grant insert (id, full_name, phone, bkash_number) on public.partners to authenticated;
grant update (full_name, phone, bkash_number, updated_at) on public.partners to authenticated;

create table if not exists public.partner_messages (
  id uuid primary key default gen_random_uuid(),
  partner_id uuid not null references public.partners(id) on delete cascade,
  broadcast_id uuid,
  sender_role text not null check (sender_role in ('partner','admin')),
  sender_id uuid not null references auth.users(id) on delete cascade,
  message text not null check (length(btrim(message)) between 1 and 4000),
  created_at timestamptz not null default now(),
  read_at timestamptz
);

create index if not exists partner_messages_partner_created_idx
  on public.partner_messages(partner_id, created_at desc);
create index if not exists partner_messages_unread_idx
  on public.partner_messages(partner_id, sender_role, read_at)
  where read_at is null;

alter table public.partner_messages enable row level security;
revoke all on public.partner_messages from anon, authenticated;
grant select on public.partner_messages to authenticated;
drop policy if exists "partners read own messages" on public.partner_messages;
create policy "partners read own messages"
  on public.partner_messages for select to authenticated
  using (partner_id = (select auth.uid()));

do $$
begin
  if exists(select 1 from pg_publication where pubname='supabase_realtime')
     and not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='partner_messages') then
    execute 'alter publication supabase_realtime add table public.partner_messages';
  end if;
end
$$;

create or replace function public.partner_join(p_name text default null, p_bkash text default null)
returns public.partners
language plpgsql
set search_path to 'public','auth'
as $function$
declare
  u uuid := auth.uid();
  profile public.customer_profiles%rowtype;
  r public.partners;
  v_bkash text := null;
begin
  if u is null then raise exception 'Please sign in first'; end if;
  if nullif(trim(coalesce(p_bkash,'')),'') is not null then
    v_bkash := regexp_replace(p_bkash,'[^0-9]','','g');
    if left(v_bkash,3)='880' and length(v_bkash)=13 then v_bkash := '0'||substr(v_bkash,4); end if;
    if v_bkash !~ '^01[3-9][0-9]{8}$' then raise exception 'সঠিক ১১ সংখ্যার বাংলাদেশি বিকাশ নম্বর লিখুন।'; end if;
  end if;
  select * into profile from public.customer_profiles where id=u;
  if not found then raise exception 'Customer profile not found'; end if;

  insert into public.partners(id,full_name,phone,bkash_number)
  values(u,coalesce(nullif(trim(p_name),''),profile.full_name),profile.phone,v_bkash)
  on conflict(id) do update set
    full_name=coalesce(nullif(trim(p_name),''),excluded.full_name,partners.full_name),
    phone=excluded.phone,
    bkash_number=coalesce(v_bkash,partners.bkash_number),
    updated_at=now()
  returning * into r;
  return r;
end
$function$;

create or replace function public.partner_apply_order_referral()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  p public.partners;
  product_base numeric;
  order_phone text;
  partner_phone text;
begin
  if nullif(trim(new.referral_code),'') is null then return new; end if;
  select * into p from public.partners
  where upper(partner_code)=upper(trim(new.referral_code))
    and status='active'
    and verified_at is not null;
  if not found then
    new.referral_code:=null;
    new.partner_id:=null;
    new.partner_discount:=0;
    new.partner_commission:=0;
    return new;
  end if;

  order_phone:=regexp_replace(coalesce(new.phone,''),'[^0-9]','','g');
  partner_phone:=regexp_replace(coalesce(p.phone,''),'[^0-9]','','g');
  product_base:=greatest(coalesce(new.subtotal,0),coalesce(new.unit_price,0)*greatest(coalesce(new.quantity,1),1),0);

  if order_phone<>'' and partner_phone<>'' and right(order_phone,11)=right(partner_phone,11) then
    new.partner_id:=null;
    new.partner_discount:=round(product_base*0.20,2);
    new.partner_commission:=0;
    new.total:=greatest(coalesce(new.total,product_base+coalesce(new.shipping_charge,0))-new.partner_discount,0);
    if new.customer_id is not null then
      update public.clients set total_spent=greatest(total_spent-new.partner_discount,0),updated_at=now() where id=new.customer_id;
    end if;
    return new;
  end if;

  new.partner_id:=p.id;
  new.partner_discount:=0;
  new.partner_commission:=round(product_base*0.20,2);
  return new;
end
$function$;

create or replace function public.partner_create_order_commission()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
begin
  if new.partner_id is not null and coalesce(new.partner_commission,0)>0
     and exists(select 1 from public.partners p where p.id=new.partner_id and p.status='active' and p.verified_at is not null) then
    insert into public.partner_commissions(
      partner_id,order_id,order_total,commission_amount,status,order_status,courier_status
    ) values(
      new.partner_id,new.id,new.total,new.partner_commission,'pending',new.status,new.courier_status
    ) on conflict(order_id) do nothing;
  end if;
  return new;
end
$function$;

revoke all on function public.partner_apply_order_referral() from public, anon, authenticated;
grant execute on function public.partner_apply_order_referral() to service_role;
revoke all on function public.partner_create_order_commission() from public, anon, authenticated;
grant execute on function public.partner_create_order_commission() to service_role;
