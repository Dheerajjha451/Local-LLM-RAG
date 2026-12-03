-- Apply after 001_initial.sql. Existing documents become version 1.
begin;
alter table public.documents add column current_version integer not null default 1;
alter table public.documents add column updated_at timestamptz not null default now();
update public.documents set updated_at = created_at;
alter table public.document_chunks add column version integer not null default 1;
alter table public.document_chunks drop constraint document_chunks_document_id_chunk_index_key;
alter table public.document_chunks add constraint document_chunks_document_version_index_key unique(document_id, version, chunk_index);

create table public.document_versions (
  document_id uuid not null references public.documents(id) on delete cascade,
  version integer not null check (version > 0),
  content_hash text not null,
  filename text not null,
  status text not null check (status in ('processing','ready','failed')),
  chunk_count integer not null default 0,
  created_at timestamptz not null default now(),
  completed_at timestamptz,
  primary key(document_id, version)
);
insert into public.document_versions(document_id, version, content_hash, filename, status, chunk_count, created_at, completed_at)
select id, 1, content_hash, name, status, chunk_count, created_at,
  case when status = 'ready' then created_at end from public.documents;
alter table public.document_chunks add constraint document_chunks_version_fkey
  foreign key (document_id, version) references public.document_versions(document_id, version) on delete cascade;
alter table public.document_versions enable row level security;
create policy "read accessible versions" on public.document_versions for select to authenticated
  using (exists (select 1 from public.documents d where d.id = document_id));
create policy "owners insert versions" on public.document_versions for insert to authenticated
  with check (public.owns_document(document_id));
create policy "owners update versions" on public.document_versions for update to authenticated
  using (public.owns_document(document_id)) with check (public.owns_document(document_id));
create policy "owners delete versions" on public.document_versions for delete to authenticated
  using (public.owns_document(document_id));

-- Allocate revisions under a row lock; one pending update per document.
create function public.begin_document_version(doc_id uuid, new_hash text, new_filename text)
returns table(version integer, duplicate boolean) language plpgsql security invoker set search_path = '' as $$
declare doc public.documents%rowtype; next_version integer;
begin
  select * into doc from public.documents where id = doc_id and owner_id = auth.uid() for update;
  if not found then raise exception 'Document not found or access denied'; end if;
  if doc.status <> 'ready' then raise exception 'Only ready documents can be updated'; end if;
  if exists (select 1 from public.document_versions v where v.document_id = doc_id and v.status = 'processing') then
    raise exception 'A document update is already in progress';
  end if;
  if exists (select 1 from public.document_versions v where v.document_id = doc_id and v.version = doc.current_version and v.content_hash = new_hash) then
    return query select doc.current_version, true; return;
  end if;
  select coalesce(max(v.version), 0) + 1 into next_version from public.document_versions v where v.document_id = doc_id;
  insert into public.document_versions(document_id, version, content_hash, filename, status)
    values (doc_id, next_version, new_hash, new_filename, 'processing');
  return query select next_version, false;
end $$;

-- Atomically publish only a fully inserted version. Existing grants remain tied to the document.
create function public.complete_document_version(doc_id uuid, new_version integer, expected_chunks integer)
returns void language plpgsql security invoker set search_path = '' as $$
declare pending public.document_versions%rowtype; actual integer;
begin
  perform 1 from public.documents where id = doc_id and owner_id = auth.uid() for update;
  if not found then raise exception 'Document not found or access denied'; end if;
  select * into pending from public.document_versions where document_id = doc_id and version = new_version and status = 'processing' for update;
  if not found then raise exception 'Pending version not found'; end if;
  select count(*) into actual from public.document_chunks where document_id = doc_id and version = new_version;
  if expected_chunks < 1 or actual <> expected_chunks then raise exception 'Version chunks are incomplete'; end if;
  update public.document_versions set status = 'ready', chunk_count = actual, completed_at = now() where document_id = doc_id and version = new_version;
  update public.documents set current_version = new_version, updated_at = now(), chunk_count = actual where id = doc_id;
end $$;
revoke all on function public.begin_document_version(uuid,text,text), public.complete_document_version(uuid,integer,integer) from public, anon;
grant execute on function public.begin_document_version(uuid,text,text), public.complete_document_version(uuid,integer,integer) to authenticated;

-- Return only the current published version. RLS remains in force for all joins.
drop function public.match_chunks(extensions.vector, integer, float);
create function public.match_chunks(query_embedding extensions.vector(384), match_count integer default 5, min_similarity float default 0.25)
returns table(id uuid, document_id uuid, name text, chunk_index integer, content text, similarity float, version integer, updated_at timestamptz)
language sql stable security invoker set search_path = '' as $$
  select c.id, d.id, d.name, c.chunk_index, c.content, (1 - (c.embedding operator(extensions.<=>) query_embedding))::float, c.version, d.updated_at
  from public.document_chunks c join public.documents d on d.id = c.document_id
  where d.status = 'ready' and c.version = d.current_version and 1 - (c.embedding operator(extensions.<=>) query_embedding) >= min_similarity
  order by c.embedding operator(extensions.<=>) query_embedding limit least(greatest(match_count, 1), 10);
$$;
revoke all on function public.match_chunks(extensions.vector, integer, float) from public, anon;
grant execute on function public.match_chunks(extensions.vector, integer, float) to authenticated;
commit;
