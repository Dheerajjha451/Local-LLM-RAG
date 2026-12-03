-- Upgrade databases that applied an earlier version of migration 009.
-- This changes allowed categories and functions; it does not delete question events.
begin;
alter table public.question_events drop constraint if exists question_events_topic_check;
alter table public.question_events add constraint question_events_topic_check
  check (topic in ('account','billing','support','policy','product','career','education','healthcare','engineering','other'));

create or replace function public.set_ingestion_topics(target_job uuid, token uuid, topics text[]) returns void
language plpgsql security definer set search_path='' as $$
declare job public.ingestion_jobs%rowtype; begin
 select * into job from public.ingestion_jobs j where j.id=target_job and j.status='processing' and j.lease_token=token and j.lease_until>now() for update;
 if not found or not exists(select 1 from public.workspace_members m where m.workspace_id=job.workspace_id and m.user_id=job.owner_id) then raise exception 'Ingestion lease or workspace access lost'; end if;
 if topics is null or cardinality(topics) not between 1 and 10 or exists(select 1 from unnest(topics) t where t is null or t not in ('account','billing','support','policy','product','career','education','healthcare','engineering','other')) then raise exception 'Invalid taxonomy'; end if;
 update public.document_versions v set topics=set_ingestion_topics.topics where v.document_id=job.document_id and v.version=job.version and v.status='processing';
 if not found then raise exception 'Pending document version unavailable'; end if;
end $$;
revoke all on function public.set_ingestion_topics(uuid,uuid,text[]) from public,anon,authenticated;
grant execute on function public.set_ingestion_topics(uuid,uuid,text[]) to service_role;

create or replace function public.record_question_event(target_workspace uuid, question_topic text, retrieval_outcome text) returns void
language plpgsql security definer set search_path='' as $$ begin
 if auth.uid() is null or not public.is_workspace_member(target_workspace) then raise exception 'Workspace access denied'; end if;
 if question_topic is null or question_topic not in ('account','billing','support','policy','product','career','education','healthcare','engineering','other') or retrieval_outcome is null or retrieval_outcome not in ('retrieved','no_evidence','conversational') then raise exception 'Invalid event'; end if;
 insert into public.question_events(workspace_id,actor_id,topic,outcome) values(target_workspace,auth.uid(),question_topic,retrieval_outcome);
end $$;
revoke all on function public.record_question_event(uuid,text,text) from public,anon;
grant execute on function public.record_question_event(uuid,text,text) to authenticated;
notify pgrst, 'reload schema';
commit;
