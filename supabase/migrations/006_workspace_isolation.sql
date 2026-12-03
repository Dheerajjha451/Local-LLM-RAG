-- Workspace boundaries for documents. Apply after migrations 001, 003, 004 and 005.
-- Existing owners get a personal workspace; existing recipients become members of that
-- workspace but still need their individual document grant to read content.
begin;
create table if not exists public.workspaces (
 id uuid primary key default gen_random_uuid(),
 name text not null check(length(trim(name)) between 1 and 100),
 created_by uuid not null references auth.users(id), created_at timestamptz not null default now()
);
create table if not exists public.workspace_members (
 workspace_id uuid not null references public.workspaces(id) on delete cascade,
 user_id uuid not null references auth.users(id) on delete cascade,
 role text not null check(role in ('admin','member')), created_at timestamptz not null default now(),
 primary key(workspace_id,user_id)
);
alter table public.workspaces enable row level security;
alter table public.workspace_members enable row level security;
grant select on public.workspaces, public.workspace_members to authenticated;
create or replace function public.is_workspace_member(target_workspace uuid) returns boolean
language sql stable security definer set search_path = '' as $$
 select exists(select 1 from public.workspace_members where workspace_id=target_workspace and user_id=auth.uid());
$$;
create or replace function public.is_workspace_admin(target_workspace uuid) returns boolean
language sql stable security definer set search_path = '' as $$
 select exists(select 1 from public.workspace_members where workspace_id=target_workspace and user_id=auth.uid() and role='admin');
$$;
create or replace function public.create_workspace(workspace_name text) returns uuid
language plpgsql security definer set search_path='' as $$
declare workspace uuid; begin
 if auth.uid() is null then raise exception 'Authentication required'; end if;
 if workspace_name is null or length(trim(workspace_name)) not between 1 and 100 then raise exception 'Invalid workspace name'; end if;
 insert into public.workspaces(name,created_by) values(trim(workspace_name),auth.uid()) returning id into workspace;
 insert into public.workspace_members(workspace_id,user_id,role) values(workspace,auth.uid(),'admin');
 return workspace;
end $$;
create function public.ensure_personal_workspace() returns uuid
language plpgsql security definer set search_path='' as $$
declare workspace uuid; begin
 if auth.uid() is null then raise exception 'Authentication required'; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(auth.uid()::text, 84731));
 select id into workspace from public.workspaces where created_by=auth.uid() and public.is_workspace_member(id) order by created_at,id limit 1;
 if workspace is null then workspace := public.create_workspace('My workspace'); end if;
 return workspace;
end $$;
revoke all on function public.is_workspace_member(uuid),public.is_workspace_admin(uuid),public.create_workspace(text),public.ensure_personal_workspace() from public,anon;
grant execute on function public.is_workspace_member(uuid),public.is_workspace_admin(uuid),public.create_workspace(text),public.ensure_personal_workspace() to authenticated;
drop policy if exists "members read workspace" on public.workspaces;
create policy "members read workspace" on public.workspaces for select to authenticated using(public.is_workspace_member(id));
drop policy if exists "members read membership" on public.workspace_members;
create policy "members read membership" on public.workspace_members for select to authenticated using(public.is_workspace_member(workspace_id));

insert into public.workspaces(name,created_by)
select 'My workspace', owners.owner_id from (select distinct owner_id from public.documents) owners
where not exists(select 1 from public.workspaces w where w.created_by=owners.owner_id);
insert into public.workspace_members(workspace_id,user_id,role)
select w.id,w.created_by,'admin' from public.workspaces w
on conflict(workspace_id,user_id) do nothing;
alter table public.documents add column workspace_id uuid references public.workspaces(id);
update public.documents d set workspace_id=(select w.id from public.workspaces w where w.created_by=d.owner_id order by w.created_at,w.id limit 1);
insert into public.workspace_members(workspace_id,user_id,role)
select distinct d.workspace_id,a.user_id,'member' from public.document_access a join public.documents d on d.id=a.document_id
on conflict(workspace_id,user_id) do nothing;
alter table public.documents alter column workspace_id set not null;
alter table public.documents drop constraint documents_owner_id_content_hash_key;
alter table public.documents add constraint documents_workspace_owner_hash_key unique(workspace_id,owner_id,content_hash);
create index documents_workspace_idx on public.documents(workspace_id);
create or replace function public.owns_document(doc_id uuid) returns boolean language sql stable security definer set search_path = '' as $$
 select exists(select 1 from public.documents d where d.id=doc_id and d.owner_id=auth.uid() and public.is_workspace_member(d.workspace_id));
$$;
drop policy "read own or shared documents" on public.documents;
create policy "workspace members read owned or granted documents" on public.documents for select to authenticated
using(public.is_workspace_member(workspace_id) and (owner_id=auth.uid() or public.has_document_access(id)));
drop policy "insert own documents" on public.documents;
create policy "workspace members insert own documents" on public.documents for insert to authenticated
with check(owner_id=auth.uid() and public.is_workspace_member(workspace_id));
drop policy "update own documents" on public.documents;
create policy "workspace members update own documents" on public.documents for update to authenticated
using(owner_id=auth.uid() and public.is_workspace_member(workspace_id))
with check(owner_id=auth.uid() and public.is_workspace_member(workspace_id));
drop policy "delete own documents" on public.documents;
create policy "workspace members delete own documents" on public.documents for delete to authenticated
using(owner_id=auth.uid() and public.is_workspace_member(workspace_id));
drop policy "read own grants or grants on owned documents" on public.document_access;
create policy "workspace members read accessible grants" on public.document_access for select to authenticated
using(exists(select 1 from public.documents d where d.id=document_access.document_id));
drop policy "owners grant access" on public.document_access;
create policy "owners grant access within workspace" on public.document_access for insert to authenticated
with check(public.owns_document(document_id) and exists(
 select 1 from public.documents d join public.workspace_members m on m.workspace_id=d.workspace_id
 where d.id=document_access.document_id and m.user_id=document_access.user_id
));

-- Old unscoped search entry points are removed, so callers must select a workspace.
drop function public.match_chunks(extensions.vector,integer,float);
drop function public.search_chunks_lexical(text,extensions.vector,integer);
create function public.match_chunks(query_embedding extensions.vector(384), target_workspace uuid, match_count integer default 5, min_similarity float default 0.25)
returns table(id uuid, document_id uuid, name text, chunk_index integer, content text, similarity float, version integer, updated_at timestamptz)
language sql stable security invoker set search_path = '' as $$
  select c.id, d.id, d.name, c.chunk_index, c.content, (1 - (c.embedding operator(extensions.<=>) query_embedding))::float, c.version, d.updated_at
  from public.document_chunks c join public.documents d on d.id = c.document_id
  where d.workspace_id = target_workspace and public.is_workspace_member(target_workspace) and d.status = 'ready' and c.version = d.current_version and 1 - (c.embedding operator(extensions.<=>) query_embedding) >= min_similarity
  order by c.embedding operator(extensions.<=>) query_embedding limit least(greatest(match_count, 1), 10);
$$;
create function public.search_chunks_lexical(
  search_text text,
  query_embedding extensions.vector(384),
  target_workspace uuid,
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
    where d.workspace_id = target_workspace and public.is_workspace_member(target_workspace) and d.status = 'ready' and c.version = d.current_version
      and numnode(q.terms) > 0
      and to_tsvector('english'::regconfig, c.content) @@ q.terms
  ),
  -- Corpus statistics are calculated only from rows visible to the current user.
  corpus_vectors as materialized (
    select c.id, to_tsvector('english'::regconfig, c.content) as tokens
    from public.document_chunks c
    join public.documents d on d.id = c.document_id
    where d.workspace_id = target_workspace and public.is_workspace_member(target_workspace) and d.status = 'ready' and c.version = d.current_version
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

revoke all on function public.match_chunks(extensions.vector,uuid,integer,float),public.search_chunks_lexical(text,extensions.vector,uuid,integer) from public,anon;
grant execute on function public.match_chunks(extensions.vector,uuid,integer,float),public.search_chunks_lexical(text,extensions.vector,uuid,integer) to authenticated;
commit;
