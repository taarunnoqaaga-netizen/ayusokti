-- Recovered from Supabase migration history on 2026-12-30.
create or replace function public.partner_apply_order_referral()
returns trigger language plpgsql security definer set search_path=public as $$
declare p public.partners; product_base numeric; order_phone text; partner_phone text;
begin
 if nullif(trim(new.referral_code),'') is null then return new; end if;
 select * into p from public.partners where upper(partner_code)=upper(trim(new.referral_code)) and status='active';
 if not found then new.referral_code:=null; return new; end if;
 order_phone:=regexp_replace(coalesce(new.phone,''), E'\\\\D','','g');
 partner_phone:=regexp_replace(coalesce(p.phone,''), E'\\\\D','','g');
 if new.customer_id=p.id or (order_phone<>'' and partner_phone<>'' and (order_phone=partner_phone or order_phone=right(partner_phone,11) or partner_phone=right(order_phone,11))) then
  new.referral_code:=null; return new;
 end if;
 product_base:=greatest(coalesce(new.subtotal,0),coalesce(new.unit_price,0)*greatest(coalesce(new.quantity,1),1),0);
 new.partner_id:=p.id; new.partner_discount:=round(product_base*0.20,2); new.partner_commission:=round(product_base*0.20,2);
 new.total:=greatest(coalesce(new.total,product_base)-new.partner_discount,0);
 return new;
end $$;
