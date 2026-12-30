-- Recovered from Supabase migration history on 2026-12-30.
alter table public.orders
  add column if not exists customer_profile_id uuid
  references public.customer_profiles(id) on delete set null;

create index if not exists orders_customer_profile_created_idx
  on public.orders(customer_profile_id, created_at desc)
  where archived_at is null;

create unique index if not exists customer_profiles_normalized_phone_uidx
  on public.customer_profiles (right(regexp_replace(phone, '[^0-9]', '', 'g'), 11))
  where length(right(regexp_replace(phone, '[^0-9]', '', 'g'), 11)) = 11;

update public.orders o
set customer_profile_id = p.id
from (
  select distinct on (right(regexp_replace(phone, '[^0-9]', '', 'g'), 11))
    id,
    right(regexp_replace(phone, '[^0-9]', '', 'g'), 11) as normalized_phone
  from public.customer_profiles
  where length(right(regexp_replace(phone, '[^0-9]', '', 'g'), 11)) = 11
  order by right(regexp_replace(phone, '[^0-9]', '', 'g'), 11), created_at asc, id
) p
where o.customer_profile_id is null
  and right(regexp_replace(o.phone, '[^0-9]', '', 'g'), 11) = p.normalized_phone;

create or replace function private.link_order_customer_profile()
returns trigger
language plpgsql
security definer
set search_path to 'public', 'private'
as $function$
declare
  v_phone text;
  v_profile_id uuid;
begin
  v_phone := right(regexp_replace(coalesce(new.phone, ''), '[^0-9]', '', 'g'), 11);
  if length(v_phone) = 11 and (
    tg_op = 'INSERT'
    or new.phone is distinct from old.phone
    or new.customer_profile_id is null
  ) then
    select id into v_profile_id
    from public.customer_profiles
    where right(regexp_replace(phone, '[^0-9]', '', 'g'), 11) = v_phone
    order by created_at asc, id
    limit 1;

    if v_profile_id is not null then
      new.customer_profile_id := v_profile_id;
    end if;
  end if;
  return new;
end
$function$;

drop trigger if exists orders_customer_profile_before_write on public.orders;
create trigger orders_customer_profile_before_write
before insert or update of phone on public.orders
for each row execute function private.link_order_customer_profile();

revoke all on function private.link_order_customer_profile() from public, anon, authenticated;
grant execute on function private.link_order_customer_profile() to service_role;
