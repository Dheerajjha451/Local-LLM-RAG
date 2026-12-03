-- Requires migrations 001 and 003 through 008. No question or answer text is stored.
begin;
alter table public.document_versions add column topics text[] not null default array['other']::text[];

-- A worker may label only its own current lease. A pending version stays invisible until publication.
create function public.set_ingestion_topics(target_job uuid, token uuid, topics text[]) returns void
language plpgsql security definer set search_path='' as $$
declare job public.ingestion_jobs%rowtype; begin
 select * into job from public.ingestion_jobs j where j.id=target_job and j.status='processing' and j.lease_token=token and j.lease_until>now() for update;
 if not found or not exists(select 1 from public.workspace_members m where m.workspace_id=job.workspace_id and m.user_id=job.owner_id) then raise exception 'Ingestion lease or workspace access lost'; end if;
 if topics is null or cardinality(topics) not between 1 and 10 or exists(select 1 from unnest(topics) t where t not in ('account','billing','support','policy','product','career','education','healthcare','engineering','other')) then raise exception 'Invalid taxonomy'; end if;
 update public.document_versions v set topics=set_ingestion_topics.topics where v.document_id=job.document_id and v.version=job.version and v.status='processing';
 if not found then raise exception 'Pending version unavailable'; end if;
end $$;
revoke all on function public.set_ingestion_topics(uuid,uuid,text[]) from public,anon,authenticated;
grant execute on function public.set_ingestion_topics(uuid,uuid,text[]) to service_role;

create table public.question_events (
 id bigint generated always as identity primary key,
 workspace_id uuid not null references public.workspaces(id) on delete cascade,
 actor_id uuid not null references auth.users(id) on delete cascade,
 topic text not null check(topic in ('account','billing','support','policy','product','career','education','healthcare','engineering','other')),
 outcome text not null check(outcome in ('retrieved','no_evidence','conversational')),
 created_at timestamptz not null default now()
);
create index question_events_workspace_time on public.question_events(workspace_id,created_at desc);
alter table public.question_events enable row level security;
revoke all on public.question_events from public,anon,authenticated;
create function public.record_question_event(target_workspace uuid, question_topic text, retrieval_outcome text) returns void
language plpgsql security definer set search_path='' as $$ begin
 if auth.uid() is null or not public.is_workspace_member(target_workspace) then raise exception 'Workspace access denied'; end if;
 if question_topic not in ('account','billing','support','policy','product','career','education','healthcare','engineering','other') or retrieval_outcome not in ('retrieved','no_evidence','conversational') then raise exception 'Invalid event'; end if;
 insert into public.question_events(workspace_id,actor_id,topic,outcome) values(target_workspace,auth.uid(),question_topic,retrieval_outcome);
end $$;
create function public.workspace_question_analytics(target_workspace uuid) returns table(topic text, outcome text, total bigint)
language plpgsql stable security definer set search_path='' as $$ begin
 if auth.uid() is null or not public.is_workspace_admin(target_workspace) then raise exception 'Workspace administrator required'; end if;
 return query select e.topic,e.outcome,count(*) from public.question_events e where e.workspace_id=target_workspace and e.created_at >= now()-interval '30 days' group by e.topic,e.outcome order by e.topic,e.outcome;
end $$;
-- Run as invoker: administrators see only categories of documents they can themselves read.
create function public.workspace_document_taxonomy(target_workspace uuid) returns table(topic text, total bigint)
language plpgsql stable security invoker set search_path='' as $$ begin
 if auth.uid() is null or not public.is_workspace_admin(target_workspace) then raise exception 'Workspace administrator required'; end if;
 return query select t.topic,count(*) from public.documents d join public.document_versions v on v.document_id=d.id and v.version=d.current_version cross join lateral unnest(v.topics) t(topic) where d.workspace_id=target_workspace and d.status='ready' group by t.topic order by t.topic;
end $$;
revoke all on function public.record_question_event(uuid,text,text),public.workspace_question_analytics(uuid),public.workspace_document_taxonomy(uuid) from public,anon;
grant execute on function public.record_question_event(uuid,text,text),public.workspace_question_analytics(uuid),public.workspace_document_taxonomy(uuid) to authenticated;
-- The trusted worker enforces bounded retention for aggregate events.
create function public.purge_old_question_events() returns bigint
language plpgsql security definer set search_path='' as $$
declare removed bigint; begin
 delete from public.question_events where created_at < now() - interval '90 days';
 get diagnostics removed = row_count;
 return removed;
end $$;
revoke all on function public.purge_old_question_events() from public,anon,authenticated;
grant execute on function public.purge_old_question_events() to service_role;
commit;
