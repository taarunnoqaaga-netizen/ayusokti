-- Recovered from Supabase migration history on 2026-12-30.
create or replace function private.sync_client_spend_on_order_total_change()
returns trigger
language plpgsql
security definer
set search_path=public,private
as $$
declare v_delta numeric;
begin
  if new.customer_id is not null and new.total is distinct from old.total then
    v_delta := coalesce(new.total,0) - coalesce(old.total,0);
    update public.clients
    set total_spent=greatest(coalesce(total_spent,0)+v_delta,0),
        updated_at=now()
    where id=new.customer_id;
  end if;
  return new;
end;
$$;
drop trigger if exists orders_client_spend_after_total_update on public.orders;
create trigger orders_client_spend_after_total_update
after update of total on public.orders
for each row execute function private.sync_client_spend_on_order_total_change();
