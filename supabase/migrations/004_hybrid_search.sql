-- Apply after 001_initial.sql and 003_document_versions.sql.
-- Full text and vector searches run separately and use the caller's RLS policies.
begin;
create index document_chunks_content_fts_idx on public.document_chunks
  using gin (to_tsvector('english'::regconfig, content));

create function public.search_chunks_lexical(
  search_text text,
  query_embedding extensions.vector(384),
  match_count integer default 10
)
returns table(id uuid, document_id uuid, name text, chunk_index integer, content text,
              similarity float, version integer, updated_at timestamptz, lexical_rank float)
language sql stable security invoker set search_path = '' as $$
  with query as (
    -- OR the normalized terms so natural language questions need not match every word.
    select to_tsquery('english'::regconfig,
      replace(plainto_tsquery('english'::regconfig, left(search_text, 2000))::text, ' & ', ' | ')) as terms
  )
  select c.id, d.id, d.name, c.chunk_index, c.content,
    (1 - (c.embedding operator(extensions.<=>) query_embedding))::float,
    c.version, d.updated_at,
    ts_rank_cd(to_tsvector('english'::regconfig, c.content), q.terms)::float
  from public.document_chunks c
  join public.documents d on d.id = c.document_id
  cross join query q
  where d.status = 'ready' and c.version = d.current_version
    and numnode(q.terms) > 0 and to_tsvector('english'::regconfig, c.content) @@ q.terms
  order by ts_rank_cd(to_tsvector('english'::regconfig, c.content), q.terms) desc, c.id
  limit least(greatest(match_count, 1), 10);
$$;
revoke all on function public.search_chunks_lexical(text, extensions.vector, integer) from public, anon;
grant execute on function public.search_chunks_lexical(text, extensions.vector, integer) to authenticated;
commit;
