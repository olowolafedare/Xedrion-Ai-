-- Xedrion AI runtime schema.
-- User chat history is authenticated and owner-scoped. Operational tables are
-- service_role-only. Explicit grants are required for Supabase Data API access.

create table if not exists public.answer_cache (
  query_key text primary key,
  query_text text not null,
  answer text not null,
  sources jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  hits bigint not null default 0 check (hits >= 0)
);
create index if not exists answer_cache_expires_at_idx on public.answer_cache (expires_at);
create index if not exists answer_cache_hits_idx on public.answer_cache (hits desc);
alter table public.answer_cache enable row level security;
revoke all on table public.answer_cache from public, anon, authenticated;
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

create table if not exists public.web_pages (
  url text primary key,
  canonical_url text not null,
  title text not null default '',
  content text not null default '',
  description text not null default '',
  language text,
  domain text not null,
  fetched_at timestamptz not null default now(),
  last_status integer,
  content_hash text,
  search_document tsvector generated always as (
    setweight(to_tsvector('simple', coalesce(title, '')), 'A') ||
    setweight(to_tsvector('simple', coalesce(description, '')), 'B') ||
    setweight(to_tsvector('simple', coalesce(content, '')), 'C')
  ) stored
);
create index if not exists web_pages_search_document_idx on public.web_pages using gin (search_document);
create index if not exists web_pages_domain_idx on public.web_pages (domain);
create index if not exists web_pages_fetched_at_idx on public.web_pages (fetched_at desc);
alter table public.web_pages enable row level security;
revoke all on table public.web_pages from public, anon, authenticated;
grant select, insert, update, delete on table public.web_pages to service_role;

create or replace function public.search_web_pages(search_query text, result_limit integer default 8)
returns table (
  url text,
  title text,
  description text,
  snippet text,
  rank real,
  fetched_at timestamptz
)
language sql
stable
security invoker
set search_path = ''
as $$
  select
    p.url,
    p.title,
    p.description,
    left(coalesce(nullif(p.description, ''), nullif(p.content, ''), p.title), 420) as snippet,
    ts_rank_cd(p.search_document, websearch_to_tsquery('simple', search_query)) as rank,
    p.fetched_at
  from public.web_pages p
  where p.search_document @@ websearch_to_tsquery('simple', search_query)
  order by rank desc, p.fetched_at desc
  limit greatest(1, least(coalesce(result_limit, 8), 20));
$$;
revoke all on function public.search_web_pages(text, integer) from public, anon, authenticated;
grant execute on function public.search_web_pages(text, integer) to service_role;

create table if not exists public.xedrion_chats (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null default 'New chat',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint xedrion_chats_id_user_id_key unique (id, user_id)
);
create index if not exists xedrion_chats_user_updated_idx on public.xedrion_chats (user_id, updated_at desc);

create table if not exists public.xedrion_chat_messages (
  id uuid primary key default gen_random_uuid(),
  chat_id uuid not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('user', 'assistant')),
  content text not null,
  sources jsonb not null default '[]'::jsonb,
  image_url text,
  created_at timestamptz not null default now(),
  constraint xedrion_chat_messages_chat_user_fkey
    foreign key (chat_id, user_id)
    references public.xedrion_chats(id, user_id) on delete cascade
);
create index if not exists xedrion_chat_messages_chat_created_idx on public.xedrion_chat_messages (chat_id, created_at);
create index if not exists xedrion_chat_messages_user_idx on public.xedrion_chat_messages (user_id);
alter table public.xedrion_chats enable row level security;
alter table public.xedrion_chat_messages enable row level security;
drop policy if exists "Users manage their own Xedrion chats" on public.xedrion_chats;
create policy "Users manage their own Xedrion chats"
  on public.xedrion_chats for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
drop policy if exists "Users manage their own Xedrion chat messages" on public.xedrion_chat_messages;
create policy "Users manage their own Xedrion chat messages"
  on public.xedrion_chat_messages for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
revoke all on table public.xedrion_chats, public.xedrion_chat_messages from public, anon, service_role;
grant usage on schema public to authenticated, service_role;
grant select, insert, update, delete on public.xedrion_chats, public.xedrion_chat_messages to authenticated;

create table if not exists public.crawl_queue (
  id bigint generated by default as identity primary key,
  url text not null unique,
  status text not null default 'queued' check (status in ('queued', 'processing', 'done', 'failed')),
  priority integer not null default 100,
  attempts integer not null default 0,
  discovered_from text,
  next_crawl_at timestamptz not null default now(),
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists crawl_queue_work_idx on public.crawl_queue (status, priority, next_crawl_at, id);
create index if not exists crawl_queue_refresh_idx on public.crawl_queue (next_crawl_at);
alter table public.crawl_queue enable row level security;
revoke all on table public.crawl_queue from public, anon, authenticated;
grant select, insert, update, delete on public.crawl_queue to service_role;
grant usage, select on sequence public.crawl_queue_id_seq to service_role;

create table if not exists public.xedrion_ai_feedback (
  id uuid primary key default gen_random_uuid(),
  query_text text not null,
  answer_text text not null,
  rating text not null check (rating in ('helpful', 'needs_work')),
  feedback_note text,
  model_name text not null default 'unknown',
  task_type text not null default 'general'
    check (task_type in ('general', 'sports', 'file_analysis', 'coding', 'business', 'other')),
  review_status text not null default 'pending'
    check (review_status in ('pending', 'approved', 'rejected')),
  created_at timestamptz not null default now(),
  evaluated_at timestamptz
);
create index if not exists xedrion_ai_feedback_review_idx
  on public.xedrion_ai_feedback (review_status, evaluated_at, created_at);
alter table public.xedrion_ai_feedback enable row level security;
revoke all on table public.xedrion_ai_feedback from public, anon, authenticated;
grant select, insert, update, delete on public.xedrion_ai_feedback to service_role;

create table if not exists public.xedrion_ai_feedback_evaluations (
  id uuid primary key default gen_random_uuid(),
  feedback_count integer not null check (feedback_count >= 0),
  model_name text not null,
  summary text not null,
  recommended_changes jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists xedrion_ai_feedback_evaluations_created_idx
  on public.xedrion_ai_feedback_evaluations (created_at desc);
alter table public.xedrion_ai_feedback_evaluations enable row level security;
revoke all on table public.xedrion_ai_feedback_evaluations from public, anon, authenticated;
grant select, insert, update, delete on public.xedrion_ai_feedback_evaluations to service_role;
