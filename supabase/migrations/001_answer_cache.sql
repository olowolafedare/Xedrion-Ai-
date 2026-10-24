create table if not exists public.answer_cache (
  query_key text primary key,
  query_text text not null,
  answer text not null,
  sources jsonb not null default '[]'::jsonb,
  hits bigint not null default 0,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);

create index if not exists answer_cache_expires_at_idx on public.answer_cache (expires_at);
create index if not exists answer_cache_hits_idx on public.answer_cache (hits desc);

alter table public.answer_cache enable row level security;
-- This table is accessed only by the server using SUPABASE_SERVICE_ROLE_KEY.
-- Never expose the service-role key in browser code.

create or replace function public.increment_answer_cache_hit(query_key_input text)
returns void
language sql
security definer
set search_path = public
as $$
  update public.answer_cache set hits = hits + 1 where query_key = query_key_input;
$$;

revoke all on function public.increment_answer_cache_hit(text) from public, anon, authenticated;
grant execute on function public.increment_answer_cache_hit(text) to service_role;