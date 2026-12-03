create extension if not exists vector with schema extensions;
create extension if not exists pgcrypto with schema extensions;

create table public.documents (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  name text not null, content_hash text not null,
  status text not null default 'processing' check (status in ('processing','ready','failed')),
  error text, chunk_count integer not null default 0, created_at timestamptz not null default now(),
  unique(owner_id, content_hash)
);
create table public.document_access (
  document_id uuid not null references public.documents(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(), primary key(document_id,user_id)
);
create table public.document_chunks (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.documents(id) on delete cascade,
  chunk_index integer not null, content text not null,
  embedding extensions.vector(384) not null,
  unique(document_id,chunk_index)
);
create index chunks_embedding_hnsw on public.document_chunks using hnsw (embedding extensions.vector_cosine_ops);
create index document_access_user on public.document_access(user_id);
-- These narrow predicates avoid recursive RLS policies. Identity always comes from the JWT.
create function public.owns_document(doc_id uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.documents where id = doc_id and owner_id = auth.uid());
$$;
create function public.has_document_access(doc_id uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.document_access where document_id = doc_id and user_id = auth.uid());
$$;
revoke all on function public.owns_document(uuid), public.has_document_access(uuid) from public, anon;
grant execute on function public.owns_document(uuid), public.has_document_access(uuid) to authenticated;
alter table public.documents enable row level security;
alter table public.document_access enable row level security;
alter table public.document_chunks enable row level security;
create policy "read own or shared documents" on public.documents for select to authenticated using (owner_id = auth.uid() or public.has_document_access(id));
create policy "insert own documents" on public.documents for insert to authenticated with check (owner_id = auth.uid());
create policy "update own documents" on public.documents for update to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy "delete own documents" on public.documents for delete to authenticated using (owner_id = auth.uid());
create policy "read own grants or grants on owned documents" on public.document_access for select to authenticated using (user_id = auth.uid() or public.owns_document(document_id));
create policy "owners grant access" on public.document_access for insert to authenticated with check (public.owns_document(document_id));
create policy "owners revoke access" on public.document_access for delete to authenticated using (public.owns_document(document_id));
create policy "read accessible chunks" on public.document_chunks for select to authenticated using (exists (select 1 from public.documents d where d.id = document_id and d.status = 'ready'));
create policy "owners insert chunks" on public.document_chunks for insert to authenticated with check (public.owns_document(document_id));
create policy "owners delete chunks" on public.document_chunks for delete to authenticated using (public.owns_document(document_id));
create or replace function public.match_chunks(query_embedding extensions.vector(384), match_count integer default 5, min_similarity float default 0.25)
returns table(id uuid, document_id uuid, name text, chunk_index integer, content text, similarity float)
language sql stable security invoker set search_path = '' as $$
  select c.id, d.id, d.name, c.chunk_index, c.content, (1 - (c.embedding operator(extensions.<=>) query_embedding))::float
  from public.document_chunks c join public.documents d on d.id = c.document_id
  where d.status = 'ready' and 1 - (c.embedding operator(extensions.<=>) query_embedding) >= min_similarity
  order by c.embedding operator(extensions.<=>) query_embedding limit least(greatest(match_count, 1), 10);
$$;
revoke all on function public.match_chunks(extensions.vector, integer, float) from public, anon;
grant execute on function public.match_chunks(extensions.vector, integer, float) to authenticated;
