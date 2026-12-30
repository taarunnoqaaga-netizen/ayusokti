-- Recovered from Supabase migration history on 2026-12-30.
alter table public.partner_commissions
  add column if not exists order_status text,
  add column if not exists courier_status text;

update public.partner_commissions pc
set order_status = o.status,
    courier_status = o.courier_status,
    status = case
      when pc.status = 'reversed' then pc.status
      when lower(coalesce(o.status,'')) in ('delivered','complete','completed') then 'available'
      when lower(coalesce(o.status,'')) in ('cancelled','canceled','returned','refunded') then 'reversed'
      else pc.status
    end
from public.orders o
where o.id = pc.order_id;

create or replace function public.partner_create_order_commission()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
begin
  if new.partner_id is not null and coalesce(new.partner_commission,0) > 0 then
    insert into public.partner_commissions(
      partner_id, order_id, order_total, commission_amount, status, order_status, courier_status
    )
    values(
      new.partner_id, new.id, new.total, new.partner_commission, 'pending', new.status, new.courier_status
    )
    on conflict(order_id) do nothing;
  end if;
  return new;
end
$function$;

create or replace function public.partner_release_commission_on_delivery()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
begin
  update public.partner_commissions
  set order_status = new.status,
      courier_status = new.courier_status,
      status = case
        when lower(coalesce(new.status,'')) in ('delivered','complete','completed')
          and status = 'pending' then 'available'
        when lower(coalesce(new.status,'')) in ('cancelled','canceled','returned','refunded')
          and status in ('pending','available') then 'reversed'
        else status
      end
  where order_id = new.id
    and (
      order_status is distinct from new.status
      or courier_status is distinct from new.courier_status
      or (lower(coalesce(new.status,'')) in ('delivered','complete','completed') and status = 'pending')
      or (lower(coalesce(new.status,'')) in ('cancelled','canceled','returned','refunded') and status in ('pending','available'))
    );
  return new;
end
$function$;

drop trigger if exists orders_partner_release_after_update on public.orders;
create trigger orders_partner_release_after_update
after update of status, courier_status on public.orders
for each row execute function public.partner_release_commission_on_delivery();

create or replace function public.partner_dashboard_data()
returns jsonb
language plpgsql
set search_path to 'public'
as $function$
declare
  u uuid := auth.uid();
  p public.partners;
  v_available numeric;
  v_pending numeric;
  v_total numeric;
  v_withdrawn numeric;
begin
  if u is null then raise exception 'Please sign in'; end if;
  select * into p from public.partners where id = u;
  if not found then return jsonb_build_object('is_partner',false); end if;

  select
    coalesce(sum(commission_amount) filter(where status = 'available'),0),
    coalesce(sum(commission_amount) filter(where status = 'pending'),0),
    coalesce(sum(commission_amount) filter(where status = 'available'),0)
  into v_available, v_pending, v_total
  from public.partner_commissions
  where partner_id = u;

  select coalesce(sum(amount),0) into v_withdrawn
  from public.partner_withdrawals
  where partner_id = u and status in ('pending','approved','paid');

  return jsonb_build_object(
    'is_partner',true,
    'partner',to_jsonb(p),
    'available_balance',greatest(v_available-v_withdrawn,0),
    'pending_commission',v_pending,
    'total_commission',v_total,
    'referral_orders',(select count(*) from public.partner_commissions where partner_id = u and status <> 'reversed'),
    'commissions',(
      select coalesce(
        jsonb_agg(to_jsonb(c) order by c.created_at desc),
        '[]'::jsonb
      )
      from (
        select *
        from public.partner_commissions
        where partner_id = u
        order by created_at desc
        limit 100
      ) c
    ),
    'withdrawals',(
      select coalesce(
        jsonb_agg(to_jsonb(w) order by w.requested_at desc),
        '[]'::jsonb
      )
      from (
        select *
        from public.partner_withdrawals
        where partner_id = u
        order by requested_at desc
        limit 50
      ) w
    )
  );
end
$function$;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1 from pg_publication_tables
       where pubname = 'supabase_realtime'
         and schemaname = 'public'
         and tablename = 'partner_commissions'
     ) then
    execute 'alter publication supabase_realtime add table public.partner_commissions';
  end if;
end
$$;
