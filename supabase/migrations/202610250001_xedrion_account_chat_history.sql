-- Xedrion AI account-owned chat history
create table if not exists public.xedrion_chats (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null default 'New chat',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists xedrion_chats_user_updated_idx on public.xedrion_chats(user_id, updated_at desc);
create table if not exists public.xedrion_chat_messages (
  id uuid primary key default gen_random_uuid(),
  chat_id uuid not null references public.xedrion_chats(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('user','assistant')),
  content text not null,
  sources jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists xedrion_chat_messages_chat_created_idx on public.xedrion_chat_messages(chat_id, created_at);
alter table public.xedrion_chats enable row level security;
alter table public.xedrion_chat_messages enable row level security;
drop policy if exists "Users manage their own Xedrion chats" on public.xedrion_chats;
create policy "Users manage their own Xedrion chats" on public.xedrion_chats for all to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);
drop policy if exists "Users manage their own Xedrion chat messages" on public.xedrion_chat_messages;
create policy "Users manage their own Xedrion chat messages" on public.xedrion_chat_messages for all to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);
grant select, insert, update, delete on public.xedrion_chats to authenticated;
grant select, insert, update, delete on public.xedrion_chat_messages to authenticated;
