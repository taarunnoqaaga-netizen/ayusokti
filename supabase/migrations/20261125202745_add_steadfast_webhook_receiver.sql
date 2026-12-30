-- Recovered from Supabase migration history on 2026-12-30.
-- The one-time admin bootstrap token hash is redacted where present.
create table if not exists public.steadfast_webhook_events (
  id uuid primary key default gen_random_uuid(),
  event_key text not null unique,
  notification_type text not null,
  invoice text,
  consignment_id text,
  payload jsonb not null default '{}'::jsonb,
  received_at timestamptz not null default now()
);
alter table public.steadfast_webhook_events enable row level security;
revoke all on table public.steadfast_webhook_events from anon, authenticated;
grant all on table public.steadfast_webhook_events to service_role;

revoke all on function public.get_steadfast_credentials() from public, anon, authenticated;
grant execute on function public.get_steadfast_credentials() to service_role;

revoke all on function public.set_steadfast_credentials(text, text) from public, anon, authenticated;
grant execute on function public.set_steadfast_credentials(text, text) to service_role;
