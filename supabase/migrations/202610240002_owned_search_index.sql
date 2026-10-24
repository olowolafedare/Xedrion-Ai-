-- Xedrion AI owned search index (Postgres full-text search).
-- Run in the Xedrion AI Supabase project's SQL Editor.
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

create index if not exists web_pages_search_document_idx
  on public.web_pages using gin (search_document);
create index if not exists web_pages_domain_idx
  on public.web_pages (domain);
create index if not exists web_pages_fetched_at_idx
  on public.web_pages (fetched_at desc);

alter table public.web_pages enable row level security;
revoke all on table public.web_pages from anon, authenticated;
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
    left(
      coalesce(nullif(p.description, ''), nullif(p.content, ''), p.title),
      420
    ) as snippet,
    ts_rank_cd(p.search_document, websearch_to_tsquery('simple', search_query)) as rank,
    p.fetched_at
  from public.web_pages p
  where p.search_document @@ websearch_to_tsquery('simple', search_query)
  order by rank desc, p.fetched_at desc
  limit greatest(1, least(coalesce(result_limit, 8), 20));
$$;

revoke all on function public.search_web_pages(text, integer) from public, anon, authenticated;
grant execute on function public.search_web_pages(text, integer) to service_role;
