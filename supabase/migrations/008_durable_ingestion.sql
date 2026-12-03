-- Requires 001, 003, 004, 005, 006. The service-role worker is a trusted component.
begin;
insert into storage.buckets(id,name,public,file_size_limit) values('ingestion-staging','ingestion-staging',false,10485760)
on conflict (id) do nothing;
do $$ begin
 if exists(select 1 from storage.buckets where id='ingestion-staging' and (public or file_size_limit is distinct from 10485760)) then
   raise exception 'Existing ingestion-staging bucket must be private with a 10 MB limit';
 end if;
end $$;
create policy "members upload own ingestion objects" on storage.objects for insert to authenticated
with check(bucket_id='ingestion-staging' and (storage.foldername(name))[2]=auth.uid()::text and
 case when (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
 then public.is_workspace_member(((storage.foldername(name))[1])::uuid) else false end);
create policy "members delete own ingestion objects" on storage.objects for delete to authenticated
using(bucket_id='ingestion-staging' and (storage.foldername(name))[2]=auth.uid()::text and
 case when (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
 then public.is_workspace_member(((storage.foldername(name))[1])::uuid) else false end);
create policy "members read own ingestion objects" on storage.objects for select to authenticated
using(bucket_id='ingestion-staging' and (storage.foldername(name))[2]=auth.uid()::text and
 case when (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
 then public.is_workspace_member(((storage.foldername(name))[1])::uuid) else false end);

create table public.ingestion_jobs (
 id uuid primary key default gen_random_uuid(), workspace_id uuid not null references public.workspaces(id) on delete cascade,
 owner_id uuid not null references auth.users(id) on delete cascade,
 document_id uuid not null references public.documents(id) on delete cascade,
 version integer not null, filename text not null, content_hash text not null,
 object_path text not null, content_type text not null default 'application/octet-stream',
 status text not null default 'queued' check(status in ('queued','processing','ready','failed')),
 attempts integer not null default 0, available_at timestamptz not null default now(),
 lease_token uuid, lease_until timestamptz, storage_removed_at timestamptz, error text, created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 unique(document_id, version), foreign key(document_id,version) references public.document_versions(document_id,version) on delete cascade
);
create index ingestion_jobs_claim_idx on public.ingestion_jobs(status,available_at,lease_until);
alter table public.ingestion_jobs enable row level security;
create policy "owners read workspace jobs" on public.ingestion_jobs for select to authenticated
using(owner_id=auth.uid() and public.is_workspace_member(workspace_id));
revoke all on public.ingestion_jobs from public,anon,authenticated;
grant select on public.ingestion_jobs to authenticated;
-- Keep job references until the worker has cleaned the staged original file.
drop policy "workspace members delete own documents" on public.documents;
create policy "workspace members delete clean documents" on public.documents for delete to authenticated
using(owner_id=auth.uid() and public.is_workspace_member(workspace_id) and not exists (
  select 1 from public.ingestion_jobs j where j.document_id=documents.id
  and (j.status in ('queued','processing') or j.storage_removed_at is null)
));
grant all on public.ingestion_jobs to service_role;
create table public.ingestion_staging_chunks (
 job_id uuid not null references public.ingestion_jobs(id) on delete cascade, lease_token uuid not null,
 chunk_index integer not null, content text not null, embedding extensions.vector(384) not null,
 primary key(job_id,lease_token,chunk_index)
);
alter table public.ingestion_staging_chunks enable row level security;
revoke all on public.ingestion_staging_chunks from public,anon,authenticated;
revoke all on public.ingestion_staging_chunks from service_role;

-- Enqueue is atomic with document/version allocation. Storage uploads are staged first;
-- a duplicate response means the caller should delete the newly staged object.
create function public.enqueue_ingestion(target_workspace uuid, filename text, file_hash text, object_path text, file_type text, target_document uuid default null)
returns table(job_id uuid, document_id uuid, version integer, duplicate boolean, job_status text)
language plpgsql security definer set search_path='' as $$
declare doc public.documents%rowtype; ver integer; pending public.document_versions%rowtype; jid uuid; begin
 if auth.uid() is null or not public.is_workspace_member(target_workspace) then raise exception 'Workspace access denied'; end if;
 if filename is null or length(filename) not between 1 and 1000 or file_hash !~ '^[0-9a-f]{64}$' or object_path is null or
    split_part(object_path,'/',1) <> target_workspace::text or split_part(object_path,'/',2) <> auth.uid()::text or
    split_part(object_path,'/',3) !~ '^[0-9a-f-]{36}$' or split_part(object_path,'/',4) <> '' then
   raise exception 'Invalid ingestion metadata';
 end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(target_workspace::text || ':' || auth.uid()::text || ':' || file_hash, 84733));
 if target_document is null then
   select * into doc from public.documents d where d.workspace_id=target_workspace and d.owner_id=auth.uid() and d.content_hash=file_hash for update;
   if found then
     if doc.status = 'ready' and not exists(select 1 from public.document_versions v where v.document_id=doc.id and v.version=doc.current_version and v.content_hash=file_hash) then
       raise exception 'This file is an older version of an existing document. Use the update action for that document.';
     end if;
     if doc.status = 'ready' then
       return query select null::uuid,doc.id,doc.current_version,true,'ready'::text; return;
     elsif doc.status <> 'failed' then
       select j.id,j.status,j.version into jid,job_status,ver from public.ingestion_jobs j where j.document_id=doc.id order by j.created_at desc limit 1;
       return query select jid,doc.id,coalesce(ver,doc.current_version),true,coalesce(job_status,doc.status); return;
     end if;
     -- Retry a failed first upload without deleting its audit trail or staged object references.
     update public.documents set status='processing',error=null where id=doc.id;
     select coalesce(max(v.version),0)+1 into ver from public.document_versions v where v.document_id=doc.id;
   else
     insert into public.documents(workspace_id,owner_id,name,content_hash) values(target_workspace,auth.uid(),filename,file_hash) returning * into doc;
     ver := 1;
   end if;
   insert into public.document_versions(document_id,version,content_hash,filename,status) values(doc.id,ver,file_hash,filename,'processing');
 else
   select * into doc from public.documents d where d.id=target_document and d.workspace_id=target_workspace and d.owner_id=auth.uid() for update;
   if not found or doc.status <> 'ready' then raise exception 'Ready document not found in this workspace'; end if;
   select * into pending from public.document_versions v where v.document_id=doc.id and v.status='processing' limit 1;
   if found then
     if pending.content_hash=file_hash then
       select j.id,j.status into jid,job_status from public.ingestion_jobs j where j.document_id=doc.id and j.version=pending.version;
       return query select jid,doc.id,pending.version,true,coalesce(job_status,'processing'); return;
     end if;
     raise exception 'A document update is already in progress';
   end if;
   if exists(select 1 from public.document_versions v where v.document_id=doc.id and v.version=doc.current_version and v.content_hash=file_hash) then
     return query select null::uuid,doc.id,doc.current_version,true,'ready'::text; return;
   end if;
   select coalesce(max(v.version),0)+1 into ver from public.document_versions v where v.document_id=doc.id;
   insert into public.document_versions(document_id,version,content_hash,filename,status) values(doc.id,ver,file_hash,filename,'processing');
 end if;
 insert into public.ingestion_jobs(workspace_id,owner_id,document_id,version,filename,content_hash,object_path,content_type)
 values(target_workspace,auth.uid(),doc.id,ver,filename,file_hash,object_path,left(coalesce(file_type,'application/octet-stream'),200)) returning id into jid;
 return query select jid,doc.id,ver,false,'queued'::text;
end $$;
revoke all on function public.enqueue_ingestion(uuid,text,text,text,text,uuid) from public,anon;
grant execute on function public.enqueue_ingestion(uuid,text,text,text,text,uuid) to authenticated;

create function public.claim_ingestion_job() returns setof public.ingestion_jobs
language plpgsql security definer set search_path='' as $$
declare job public.ingestion_jobs%rowtype; begin
 -- Expired attempts are terminal after three leases. The previously published revision remains active.
 for job in select * from public.ingestion_jobs j where j.status='processing' and j.lease_until < now() and j.attempts >= 3 for update skip locked loop
   update public.ingestion_jobs set status='failed',error='Ingestion worker stopped repeatedly.',lease_token=null,lease_until=null,updated_at=now() where id=job.id;
   update public.document_versions set status='failed' where document_id=job.document_id and version=job.version and status='processing';
   update public.documents set status='failed',error='Ingestion worker stopped repeatedly.' where id=job.document_id and status='processing';
   delete from public.ingestion_staging_chunks where job_id=job.id;
 end loop;
 select * into job from public.ingestion_jobs j where (j.status='queued' and j.available_at<=now()) or (j.status='processing' and j.lease_until<now() and j.attempts<3)
 order by j.created_at for update skip locked limit 1;
 if not found then return; end if;
 update public.ingestion_jobs set status='processing',attempts=attempts+1,lease_token=gen_random_uuid(),lease_until=now()+interval '2 minutes',updated_at=now() where id=job.id returning * into job;
 return next job;
end $$;
create function public.heartbeat_ingestion_job(target_job uuid, token uuid) returns boolean
language plpgsql security definer set search_path='' as $$
begin
 update public.ingestion_jobs j set lease_until=now()+interval '2 minutes',updated_at=now()
 where j.id=target_job and j.status='processing' and j.lease_token=token and j.lease_until>now()
   and exists(select 1 from public.workspace_members m where m.workspace_id=j.workspace_id and m.user_id=j.owner_id);
 return found;
end $$;
-- A stale worker must not write after its lease was replaced or its owner lost membership.
create function public.stage_ingestion_chunks(target_job uuid, token uuid, rows jsonb) returns void
language plpgsql security definer set search_path='' as $$
declare job public.ingestion_jobs%rowtype; begin
 select * into job from public.ingestion_jobs j where j.id=target_job and j.status='processing' and j.lease_token=token and j.lease_until>now() for update;
 if not found then raise exception 'Ingestion lease expired'; end if;
 if not exists(select 1 from public.workspace_members m where m.workspace_id=job.workspace_id and m.user_id=job.owner_id) then raise exception 'Workspace access revoked'; end if;
 if jsonb_typeof(rows) <> 'array' or jsonb_array_length(rows) not between 1 and 16 then raise exception 'Invalid ingestion batch'; end if;
 insert into public.ingestion_staging_chunks(job_id,lease_token,chunk_index,content,embedding)
 select job.id,token,(row->>'chunk_index')::integer,row->>'content',(row->>'embedding')::extensions.vector(384)
 from jsonb_array_elements(rows) row
 where (row->>'chunk_index')::integer >= 0 and length(row->>'content') between 1 and 420;
 if not found then raise exception 'Empty ingestion batch'; end if;
end $$;
create function public.finish_ingestion_job(target_job uuid, token uuid, expected_chunks integer) returns void
language plpgsql security definer set search_path='' as $$
declare job public.ingestion_jobs%rowtype; actual integer; begin
 select * into job from public.ingestion_jobs j where j.id=target_job and j.status='processing' and j.lease_token=token and j.lease_until>now() for update;
 if not found then raise exception 'Ingestion lease expired'; end if;
 if not exists(select 1 from public.workspace_members m where m.workspace_id=job.workspace_id and m.user_id=job.owner_id) then raise exception 'Workspace access revoked'; end if;
 if not exists(select 1 from public.documents d where d.id=job.document_id and d.workspace_id=job.workspace_id and d.owner_id=job.owner_id) then raise exception 'Document unavailable'; end if;
 select count(*) into actual from public.ingestion_staging_chunks s where s.job_id=job.id and s.lease_token=token;
 if expected_chunks<1 or actual<>expected_chunks or not exists(select 1 from public.ingestion_staging_chunks s where s.job_id=job.id and s.lease_token=token group by s.job_id having min(s.chunk_index)=0 and max(s.chunk_index)=expected_chunks-1) then raise exception 'Incomplete staged chunks'; end if;
 insert into public.document_chunks(document_id,version,chunk_index,content,embedding)
 select job.document_id,job.version,s.chunk_index,s.content,s.embedding from public.ingestion_staging_chunks s where s.job_id=job.id and s.lease_token=token order by s.chunk_index;
 update public.document_versions set status='ready',chunk_count=actual,completed_at=now() where document_id=job.document_id and version=job.version and status='processing';
 if not found then raise exception 'Pending document version unavailable'; end if;
 update public.documents set status='ready',error=null,current_version=job.version,chunk_count=actual,updated_at=now() where id=job.document_id;
 update public.ingestion_jobs set status='ready',error=null,lease_token=null,lease_until=null,updated_at=now() where id=job.id;
 delete from public.ingestion_staging_chunks where job_id=job.id;
end $$;
create function public.fail_ingestion_job(target_job uuid, token uuid, retryable boolean) returns void
language plpgsql security definer set search_path='' as $$
declare job public.ingestion_jobs%rowtype; begin
 select * into job from public.ingestion_jobs j where j.id=target_job and j.status='processing' and j.lease_token=token for update;
 if not found then return; end if;
 delete from public.ingestion_staging_chunks where job_id=job.id and lease_token=token;
 if retryable and job.attempts<3 then
   update public.ingestion_jobs set status='queued',available_at=now()+make_interval(secs=>job.attempts*10),lease_token=null,lease_until=null,error='Temporary ingestion error; retry scheduled.',updated_at=now() where id=job.id;
 else
   delete from public.ingestion_staging_chunks where job_id=job.id;
   update public.ingestion_jobs set status='failed',lease_token=null,lease_until=null,error='Ingestion failed. Check the file and worker configuration.',updated_at=now() where id=job.id;
   update public.document_versions set status='failed' where document_id=job.document_id and version=job.version and status='processing';
   update public.documents set status='failed',error='Ingestion failed. Check the file and worker configuration.' where id=job.document_id and status='processing';
 end if;
end $$;
revoke all on function public.claim_ingestion_job(),public.heartbeat_ingestion_job(uuid,uuid),public.stage_ingestion_chunks(uuid,uuid,jsonb),public.finish_ingestion_job(uuid,uuid,integer),public.fail_ingestion_job(uuid,uuid,boolean) from public,anon,authenticated;
grant execute on function public.claim_ingestion_job(),public.heartbeat_ingestion_job(uuid,uuid),public.stage_ingestion_chunks(uuid,uuid,jsonb),public.finish_ingestion_job(uuid,uuid,integer),public.fail_ingestion_job(uuid,uuid,boolean) to service_role;
commit;
