-- Recovered from Supabase migration history on 2026-12-30.
create or replace function public.partner_request_withdrawal(p_amount numeric,p_bkash text)
returns uuid language plpgsql security definer set search_path=public as $$
declare u uuid:=auth.uid(); avail numeric; wid uuid;
begin
 if u is null then raise exception 'Please sign in'; end if;
 select coalesce(sum(c.commission_amount),0)-coalesce((select sum(w.amount) from public.partner_withdrawals w where w.partner_id=u and w.status in ('pending','approved','paid')),0)
 into avail from public.partner_commissions c where c.partner_id=u and c.status='available';
 if p_amount<=0 or p_amount>avail then raise exception 'Insufficient available commission'; end if;
 if length(trim(coalesce(p_bkash,'')))<8 then raise exception 'Enter a valid bKash number'; end if;
 insert into public.partner_withdrawals(partner_id,amount,bkash_number) values(u,p_amount,trim(p_bkash)) returning id into wid;
 return wid;
end $$;
create or replace function public.partner_admin_process_withdrawal(p_id uuid,p_status text,p_note text default null)
returns boolean language plpgsql security definer set search_path=public as $$
begin
 if not exists(select 1 from public.staff_profiles where user_id=auth.uid() and is_active and role in ('admin','super_admin')) then raise exception 'Admin access required'; end if;
 if p_status not in ('paid','rejected') then raise exception 'Invalid status'; end if;
 update public.partner_withdrawals set status=p_status,admin_note=p_note,processed_at=now(),processed_by=auth.uid() where id=p_id and status='pending';
 if not found then raise exception 'Request not pending'; end if;
 return true;
end $$;
create or replace function public.partner_apply_order_referral()
returns trigger language plpgsql security definer set search_path=public as $$
declare p public.partners; product_base numeric;
begin
 if nullif(trim(new.referral_code),'') is null then return new; end if;
 select * into p from public.partners where upper(partner_code)=upper(trim(new.referral_code)) and status='active';
 if not found then new.referral_code:=null; return new; end if;
 if new.customer_id=p.id then new.referral_code:=null; return new; end if;
 product_base:=greatest(coalesce(new.subtotal,0),0);
 if product_base<=0 then product_base:=greatest(coalesce(new.unit_price,0)*greatest(coalesce(new.quantity,1),1),0); end if;
 new.partner_id:=p.id;
 new.partner_discount:=round(product_base*0.20,2);
 new.partner_commission:=round(product_base*0.20,2);
 new.total:=greatest(coalesce(new.total,0)-new.partner_discount,0);
 return new;
end $$;
drop trigger if exists orders_partner_referral_before_insert on public.orders;
create trigger orders_partner_referral_before_insert before insert on public.orders for each row execute function public.partner_apply_order_referral();
create or replace function public.partner_create_order_commission()
returns trigger language plpgsql security definer set search_path=public as $$
begin
 if new.partner_id is not null and new.partner_commission>0 then
  insert into public.partner_commissions(partner_id,order_id,order_total,commission_amount,status)
  values(new.partner_id,new.id,new.total,new.partner_commission,'pending')
  on conflict(order_id) do nothing;
 end if;
 return new;
end $$;
drop trigger if exists orders_partner_commission_after_insert on public.orders;
create trigger orders_partner_commission_after_insert after insert on public.orders for each row execute function public.partner_create_order_commission();
create or replace function public.partner_release_commission_on_delivery()
returns trigger language plpgsql security definer set search_path=public as $$
begin
 if lower(coalesce(new.status,'')) in ('delivered','complete','completed') and lower(coalesce(old.status,'')) not in ('delivered','complete','completed') then
  update public.partner_commissions set status='available' where order_id=new.id and status='pending';
 elsif lower(coalesce(new.status,'')) in ('cancelled','canceled','returned','refunded') then
  update public.partner_commissions set status='reversed' where order_id=new.id and status in ('pending','available');
 end if;
 return new;
end $$;
drop trigger if exists orders_partner_release_after_update on public.orders;
create trigger orders_partner_release_after_update after update of status on public.orders for each row execute function public.partner_release_commission_on_delivery();
