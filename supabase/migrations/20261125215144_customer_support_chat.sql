-- Recovered from Supabase migration history on 2026-12-30.
-- The one-time admin bootstrap token hash is redacted where present.
create table if not exists public.support_conversations (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references auth.users(id) on delete cascade,
  customer_name text not null,
  customer_phone text not null,
  status text not null default 'open' check (status in ('open','closed')),
  last_message_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists support_conversations_customer_idx on public.support_conversations(customer_id,last_message_at desc);
create index if not exists support_conversations_last_message_idx on public.support_conversations(last_message_at desc);
create table if not exists public.support_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.support_conversations(id) on delete cascade,
  sender_id uuid not null references auth.users(id) on delete cascade,
  sender_role text not null check (sender_role in ('customer','admin')),
  sender_name text not null,
  body text not null default '',
  file_path text,
  file_name text,
  file_type text,
  file_size bigint,
  read_at timestamptz,
  created_at timestamptz not null default now(),
  constraint support_messages_content_check check (length(trim(body)) > 0 or file_path is not null)
);
create index if not exists support_messages_conversation_idx on public.support_messages(conversation_id,created_at);
alter table public.support_conversations enable row level security;
alter table public.support_messages enable row level security;
revoke all on public.support_conversations from anon, authenticated;
revoke all on public.support_messages from anon, authenticated;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('support-chat','support-chat',false,20971520,array['image/jpeg','image/png','image/webp','image/gif','application/pdf','text/plain','application/zip','application/msword','application/vnd.openxmlformats-officedocument.wordprocessingml.document','application/vnd.ms-excel','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'])
on conflict (id) do update set public=false,file_size_limit=20971520,allowed_mime_types=excluded.allowed_mime_types;
