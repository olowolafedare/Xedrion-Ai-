-- Xedrion AI answer cache
-- Run in the Supabase SQL Editor for the project connected to Xedrion AI.
create table if not exists public.answer_cache (
  query_key text primary key,
  query_text text not null,
  answer text not null,
  sources jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  hits bigint not null default 0 check (hits >= 0)
);

create index if not exists answer_cache_expires_at_idx
  on public.answer_cache (expires_at);

alter table public.answer_cache enable row level security;

-- The application accesses this table only from the server using the Supabase
-- service-role key. Do not add public/anon policies for cached answers.
revoke all on table public.answer_cache from anon, authenticated;
grant select, insert, update, delete on table public.answer_cache to service_role;

create or replace function public.increment_answer_cache_hit(query_key_input text)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.answer_cache
     set hits = hits + 1
   where query_key = query_key_input
     and expires_at > now();
$$;

revoke all on function public.increment_answer_cache_hit(text) from public, anon, authenticated;
grant execute on function public.increment_answer_cache_hit(text) to service_role;
