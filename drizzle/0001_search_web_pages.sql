-- Custom SQL migration file, put your code below! --


-- Custom Drizzle migration: full-text search over the owned web index.
-- Create the migration file with:  npx drizzle-kit generate --custom --name=search_web_pages
-- then paste this content into the generated drizzle/XXXX_search_web_pages.sql file.
CREATE OR REPLACE FUNCTION public.search_web_pages(search_query text, result_limit integer DEFAULT 8)
RETURNS TABLE (
  url text,
  title text,
  description text,
  snippet text,
  rank real,
  fetched_at timestamptz
)
LANGUAGE sql
STABLE
AS $$
  SELECT
    p.url,
    p.title,
    p.description,
    left(coalesce(nullif(p.description, ''), nullif(p.content, ''), p.title), 420) AS snippet,
    ts_rank_cd(p.search_document, websearch_to_tsquery('simple', search_query)) AS rank,
    p.fetched_at
  FROM public.web_pages p
  WHERE p.search_document @@ websearch_to_tsquery('simple', search_query)
  ORDER BY rank DESC, p.fetched_at DESC
  LIMIT greatest(1, least(coalesce(result_limit, 8), 20));
$$;
