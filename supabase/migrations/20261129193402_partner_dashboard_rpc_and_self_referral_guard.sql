-- Recovered from Supabase migration history on 2026-12-30.
create or replace function public.partner_apply_order_referral()
returns trigger language plpgsql security definer set search_path=public as $$
declare p public.partners; product_base numeric; order_phone text; partner_phone text;
begin
 if nullif(trim(new.referral_code),'') is null then return new; end if;
 select * into p from public.partners where upper(partner_code)=upper(trim(new.referral_code)) and status='active';
 if not found then new.referral_code:=null; return new; end if;
 order_phone:=regexp_replace(coalesce(new.phone,''),'\\D','','g');
 partner_phone:=regexp_replace(coalesce(p.phone,''),'\\D','','g');
 if new.customer_id=p.id or (order_phone<>'' and partner_phone<>'' and (order_phone=partner_phone or order_phone=right(partner_phone,11) or partner_phone=right(order_phone,11))) then
  new.referral_code:=null; return new;
 end if;
 product_base:=greatest(coalesce(new.subtotal,0),coalesce(new.unit_price,0)*greatest(coalesce(new.quantity,1),1),0);
 new.partner_id:=p.id;
 new.partner_discount:=round(product_base*0.20,2);
 new.partner_commission:=round(product_base*0.20,2);
 new.total:=greatest(coalesce(new.total,product_base)-new.partner_discount,0);
 return new;
end $$;
create or replace function public.partner_dashboard_data()
returns jsonb language plpgsql security definer set search_path=public as $$
declare u uuid:=auth.uid(); p public.partners; available numeric; pending numeric; paid numeric;
begin
 if u is null then raise exception 'Please sign in'; end if;
 select * into p from public.partners where id=u;
 if not found then return jsonb_build_object('is_partner',false); end if;
 select coalesce(sum(commission_amount) filter(where status='available'),0),
        coalesce(sum(commission_amount) filter(where status='pending'),0)
 into available,pending from public.partner_commissions where partner_id=u;
 select coalesce(sum(amount) filter(where status in ('pending','approved','paid')),0)
 into paid from public.partner_withdrawals where partner_id=u;
 return jsonb_build_object('is_partner',true,'partner',to_jsonb(p),
 'available_balance',greatest(available-paid,0),'pending_commission',pending,
 'commissions',(select coalesce(jsonb_agg(to_jsonb(c) order by c.created_at desc),'[]'::jsonb) from (select * from public.partner_commissions where partner_id=u order by created_at desc limit 100)c),
 'withdrawals',(select coalesce(jsonb_agg(to_jsonb(w) order by w.requested_at desc),'[]'::jsonb) from (select * from public.partner_withdrawals where partner_id=u order by requested_at desc limit 50)w));
end $$;
grant execute on function public.partner_dashboard_data() to authenticated;
