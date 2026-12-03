-- Apply after 001, 003 and 004. BM25 scores are computed per accessible, current-version corpus.
-- This uses PostgreSQL's English lexemes and positional counts, without an extra extension.
begin;
create or replace function public.search_chunks_lexical(
  search_text text,
  query_embedding extensions.vector(384),
  match_count integer default 10
)
returns table(id uuid, document_id uuid, name text, chunk_index integer, content text,
              similarity float, version integer, updated_at timestamptz, lexical_rank float)
language sql stable security invoker set search_path = '' as $$
  with query_terms as materialized (
    select term
    from unnest(tsvector_to_array(to_tsvector('english'::regconfig, left(coalesce(search_text, ''), 2000)))) as t(term)
    limit 32
  ), query as (
    select to_tsquery('simple'::regconfig, coalesce(string_agg(quote_literal(term), ' | '), '')) as terms
    from query_terms
  ),
  -- Eligible candidates can use the GIN expression index created by migration 004.
  candidates as materialized (
    select c.id
    from public.document_chunks c
    join public.documents d on d.id = c.document_id
    cross join query q
    where d.status = 'ready' and c.version = d.current_version
      and numnode(q.terms) > 0
      and to_tsvector('english'::regconfig, c.content) @@ q.terms
  ),
  -- Corpus statistics are calculated only from rows visible to the current user.
  corpus_vectors as materialized (
    select c.id, to_tsvector('english'::regconfig, c.content) as tokens
    from public.document_chunks c
    join public.documents d on d.id = c.document_id
    where d.status = 'ready' and c.version = d.current_version
  ), corpus as materialized (
    select cv.id, cv.tokens,
      coalesce((select sum(cardinality(token.positions)) from unnest(cv.tokens) as token), 0)::float as doc_length
    from corpus_vectors cv
  ), corpus_stats as (
    select count(*)::float as doc_count, avg(doc_length)::float as avg_length from corpus
  ), term_stats as (
    select qt.term, count(c.id)::float as doc_frequency
    from query_terms qt
    left join corpus c on qt.term = any(tsvector_to_array(c.tokens))
    group by qt.term
  ), scores as (
    -- BM25 with k1=1.2 and b=0.75. PostgreSQL position counts supply term frequency.
    select candidate.id,
      sum(
        ln(1.0 + (stats.doc_count - term.doc_frequency + 0.5) / (term.doc_frequency + 0.5)) *
        ((cardinality(token.positions)::float * 2.2) /
         (cardinality(token.positions)::float + 1.2 *
          (0.25 + 0.75 * corpus.doc_length / nullif(stats.avg_length, 0))))
      )::float as bm25
    from candidates candidate
    join corpus on corpus.id = candidate.id
    cross join corpus_stats stats
    cross join lateral unnest(corpus.tokens) as token
    join term_stats term on term.term = token.lexeme
    group by candidate.id
  )
  select c.id, d.id, d.name, c.chunk_index, c.content,
    (1 - (c.embedding operator(extensions.<=>) query_embedding))::float,
    c.version, d.updated_at, scores.bm25
  from scores
  join public.document_chunks c on c.id = scores.id
  join public.documents d on d.id = c.document_id
  order by scores.bm25 desc, c.id
  limit least(greatest(coalesce(match_count, 10), 1), 10);
$$;
commit;
