-- Recovered from Supabase migration history on 2026-12-30.
alter table public.partner_withdrawals
  add column if not exists approved_at timestamptz,
  add column if not exists approved_by uuid references auth.users(id);

create or replace function public.partner_request_withdrawal(p_amount numeric, p_bkash text)
returns uuid
language plpgsql
set search_path to 'public'
as $function$
declare
  u uuid := auth.uid();
  v_available numeric := 0;
  v_request uuid;
  v_bkash text;
  v_amount numeric(12,2);
begin
  if u is null then raise exception 'Please sign in'; end if;

  perform pg_advisory_xact_lock(hashtext(u::text));

  if not exists(select 1 from public.partners where id = u) then
    raise exception 'Partner account not found';
  end if;

  v_bkash := regexp_replace(coalesce(p_bkash,''),'[^0-9]','','g');
  if left(v_bkash,3)='880' and length(v_bkash)=13 then
    v_bkash := '0'||substr(v_bkash,4);
  end if;
  if v_bkash !~ '^01[3-9][0-9]{8}$' then
    raise exception 'সঠিক ১১ সংখ্যার বাংলাদেশি বিকাশ নম্বর লিখুন।';
  end if;

  v_amount := round(p_amount,2);
  if v_amount is null or v_amount < 1 then
    raise exception 'ন্যূনতম ১ টাকা উত্তোলনের অনুরোধ করতে হবে।';
  end if;

  select
    coalesce((select sum(commission_amount)
      from public.partner_commissions
      where partner_id=u and status='available'),0)
    - coalesce((select sum(amount)
      from public.partner_withdrawals
      where partner_id=u and status in ('pending','approved','paid')),0)
  into v_available;

  if v_amount > v_available then
    raise exception 'উত্তোলনযোগ্য ব্যালেন্স অপর্যাপ্ত। বর্তমান ব্যালেন্স: ৳ %', to_char(greatest(v_available,0),'FM999999990.00');
  end if;

  insert into public.partner_withdrawals(partner_id,amount,bkash_number,status)
  values(u,v_amount,v_bkash,'pending')
  returning id into v_request;

  update public.partners
  set bkash_number=v_bkash,updated_at=now()
  where id=u;

  return v_request;
end
$function$;

create or replace function public.partner_dashboard_data()
returns jsonb
language plpgsql
set search_path to 'public'
as $function$
declare
  u uuid := auth.uid();
  p public.partners;
  v_available numeric := 0;
  v_pending numeric := 0;
  v_total numeric := 0;
  v_reserved numeric := 0;
  v_paid numeric := 0;
  v_rejected numeric := 0;
begin
  if u is null then raise exception 'Please sign in'; end if;
  select * into p from public.partners where id=u;
  if not found then return jsonb_build_object('is_partner',false); end if;

  select
    coalesce(sum(commission_amount) filter(where status='available'),0),
    coalesce(sum(commission_amount) filter(where status='pending'),0),
    coalesce(sum(commission_amount) filter(where status='available'),0)
  into v_available,v_pending,v_total
  from public.partner_commissions
  where partner_id=u;

  select
    coalesce(sum(amount) filter(where status in ('pending','approved')),0),
    coalesce(sum(amount) filter(where status='paid'),0),
    coalesce(sum(amount) filter(where status='rejected'),0)
  into v_reserved,v_paid,v_rejected
  from public.partner_withdrawals
  where partner_id=u;

  return jsonb_build_object(
    'is_partner',true,
    'partner',to_jsonb(p),
    'available_balance',greatest(v_available-v_reserved-v_paid,0),
    'pending_commission',v_pending,
    'total_commission',v_total,
    'reserved_withdrawal',v_reserved,
    'paid_withdrawal',v_paid,
    'rejected_withdrawal',v_rejected,
    'referral_orders',(select count(*) from public.partner_commissions where partner_id=u and status<>'reversed'),
    'commissions',(
      select coalesce(jsonb_agg(to_jsonb(c) order by c.created_at desc),'[]'::jsonb)
      from (select * from public.partner_commissions where partner_id=u order by created_at desc limit 100)c
    ),
    'withdrawals',(
      select coalesce(jsonb_agg(to_jsonb(w) order by w.requested_at desc),'[]'::jsonb)
      from (select * from public.partner_withdrawals where partner_id=u order by requested_at desc limit 50)w
    )
  );
end
$function$;

do $$
begin
  if exists(select 1 from pg_publication where pubname='supabase_realtime')
     and not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='partner_withdrawals') then
    execute 'alter publication supabase_realtime add table public.partner_withdrawals';
  end if;
end
$$;
