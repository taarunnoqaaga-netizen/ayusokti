-- Recovered from Supabase migration history on 2026-12-30.
create or replace function public.partner_join(p_name text default null,p_bkash text default null)
returns public.partners
language plpgsql
security invoker
set search_path=public,auth
as $$
declare
 u uuid:=auth.uid();
 profile public.customer_profiles%rowtype;
 r public.partners;
 v_bkash text:=null;
begin
 if u is null then raise exception 'Please sign in first'; end if;
 if nullif(trim(coalesce(p_bkash,'')),'') is not null then
  v_bkash:=regexp_replace(p_bkash,'[^0-9]','','g');
  if left(v_bkash,3)='880' and length(v_bkash)=13 then v_bkash:='0'||substr(v_bkash,4); end if;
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
end $$;

create or replace function public.partner_request_withdrawal(p_amount numeric,p_bkash text)
returns uuid
language plpgsql
security invoker
set search_path=public
as $$
declare
 u uuid:=auth.uid();
 v_available numeric;
 v_request uuid;
 v_bkash text;
begin
 if u is null then raise exception 'Please sign in'; end if;
 perform pg_advisory_xact_lock(hashtext(u::text));
 if not exists(select 1 from public.partners where id=u) then raise exception 'Partner account not found'; end if;
 v_bkash:=regexp_replace(coalesce(p_bkash,''),'[^0-9]','','g');
 if left(v_bkash,3)='880' and length(v_bkash)=13 then v_bkash:='0'||substr(v_bkash,4); end if;
 if v_bkash !~ '^01[3-9][0-9]{8}$' then raise exception 'সঠিক ১১ সংখ্যার বাংলাদেশি বিকাশ নম্বর লিখুন।'; end if;
 select
  coalesce((select sum(commission_amount) from public.partner_commissions where partner_id=u and status='available'),0)
  - coalesce((select sum(amount) from public.partner_withdrawals where partner_id=u and status in ('pending','approved','paid')),0)
 into v_available;
 if p_amount is null or p_amount<=0 or p_amount>v_available then raise exception 'Insufficient available commission'; end if;
 insert into public.partner_withdrawals(partner_id,amount,bkash_number)
 values(u,round(p_amount,2),v_bkash) returning id into v_request;
 update public.partners set bkash_number=v_bkash,updated_at=now() where id=u;
 return v_request;
end $$;
