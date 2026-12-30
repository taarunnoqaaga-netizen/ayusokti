-- Recovered from Supabase migration history on 2026-12-30.
-- The one-time admin bootstrap token hash is redacted where present.
alter table public.customer_profiles
  add column if not exists location_latitude double precision,
  add column if not exists location_longitude double precision;

alter table public.orders
  add column if not exists delivery_latitude double precision,
  add column if not exists delivery_longitude double precision;

do $$
begin
  if not exists (select 1 from pg_constraint where conname='customer_profiles_location_pair_check') then
    alter table public.customer_profiles
      add constraint customer_profiles_location_pair_check
      check (
        (location_latitude is null and location_longitude is null)
        or (
          location_latitude between -90 and 90
          and location_longitude between -180 and 180
        )
      );
  end if;
  if not exists (select 1 from pg_constraint where conname='orders_delivery_location_pair_check') then
    alter table public.orders
      add constraint orders_delivery_location_pair_check
      check (
        (delivery_latitude is null and delivery_longitude is null)
        or (
          delivery_latitude between -90 and 90
          and delivery_longitude between -180 and 180
        )
      );
  end if;
end $$;
