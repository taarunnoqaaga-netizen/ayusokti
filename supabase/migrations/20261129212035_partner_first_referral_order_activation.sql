-- Recovered from Supabase migration history on 2026-12-30.
alter table public.partners
  add column if not exists commission_activated_at timestamptz;

-- Preserve activation for partners who already had a delivered referral order.
update public.partners p
set commission_activated_at = q.first_delivered_at
from (
  select partner_id, min(updated_at) as first_delivered_at
  from public.orders
  where partner_id is not null
    and lower(coalesce(status,'')) in ('delivered','complete','completed')
  group by partner_id
) q
where p.id = q.partner_id
  and p.commission_activated_at is null;

-- Orders placed before the referral programme was activated do not earn commission.
update public.orders o
set partner_commission = 0
from public.partners p
where p.id = o.partner_id
  and o.partner_id is not null
  and (p.commission_activated_at is null or o.created_at <= p.commission_activated_at)
  and coalesce(o.partner_commission,0) <> 0;

-- Remove any unpaid commission ledger entry for those qualifying/activation orders.
delete from public.partner_commissions c
using public.orders o, public.partners p
where c.order_id = o.id
  and o.partner_id = p.id
  and (p.commission_activated_at is null or o.created_at <= p.commission_activated_at)
  and c.status in ('pending','available');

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

  -- Lock the partner row so referral creation and first-delivery activation
  -- cannot race each other.
  select * into p
  from public.partners
  where upper(partner_code)=upper(trim(new.referral_code))
    and status='active'
    and verified_at is not null
  for update;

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

  -- A partner's own order keeps the existing 20% customer discount,
  -- but does not count as a referral qualification order.
  if order_phone<>'' and partner_phone<>'' and right(order_phone,11)=right(partner_phone,11) then
    new.partner_id:=null;
    new.partner_discount:=round(product_base*0.20,2);
    new.partner_commission:=0;
    new.total:=greatest(coalesce(new.total,product_base+coalesce(new.shipping_charge,0))-new.partner_discount,0);
    if new.customer_id is not null then
      update public.clients
      set total_spent=greatest(total_spent-new.partner_discount,0),updated_at=now()
      where id=new.customer_id;
    end if;
    return new;
  end if;

  new.partner_id:=p.id;
  new.partner_discount:=0;

  -- The first referral order is a qualification order only. Commission
  -- starts only on orders created after this partner's first delivery.
  if p.commission_activated_at is null then
    new.partner_commission:=0;
  else
    new.partner_commission:=round(product_base*0.20,2);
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
  -- The first delivered referral order activates commission for future orders.
  if new.partner_id is not null
     and lower(coalesce(new.status,'')) in ('delivered','complete','completed') then
    update public.partners
    set commission_activated_at = coalesce(commission_activated_at, now()),
        updated_at = now()
    where id = new.partner_id;
  end if;

  -- Retain the existing pending -> available / reversed commission workflow.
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
