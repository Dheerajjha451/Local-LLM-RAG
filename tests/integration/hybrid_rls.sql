-- Run only against a disposable Supabase test database after migrations 001, 003, 004, 005, 006, 007, 008 and 009.
-- Requires a privileged connection that can create auth.users and SET ROLE authenticated.
-- The transaction rolls back all fixture records, even when assertions pass.
\set ON_ERROR_STOP on
begin;
select set_config('rag_test.owner', gen_random_uuid()::text, true),
       set_config('rag_test.reader', gen_random_uuid()::text, true),
       set_config('rag_test.other', gen_random_uuid()::text, true),
       set_config('rag_test.doc', gen_random_uuid()::text, true),
       set_config('rag_test.private_doc', gen_random_uuid()::text, true);
insert into auth.users (id, email, email_confirmed_at) values
  (current_setting('rag_test.owner')::uuid, 'owner-' || current_setting('rag_test.owner') || '@example.test', now()),
  (current_setting('rag_test.reader')::uuid, 'reader-' || current_setting('rag_test.reader') || '@example.test', now()),
  (current_setting('rag_test.other')::uuid, 'other-' || current_setting('rag_test.other') || '@example.test', now());
set local role authenticated;
select set_config('request.jwt.claim.sub', current_setting('rag_test.owner'), true),
       set_config('request.jwt.claims', json_build_object('sub', current_setting('rag_test.owner'), 'role', 'authenticated')::text, true);
select set_config('rag_test.workspace', public.create_workspace('RLS test')::text, true);
select public.issue_workspace_invitation(current_setting('rag_test.workspace')::uuid, 'reader-' || current_setting('rag_test.reader') || '@example.test', repeat('a', 64));
select set_config('request.jwt.claim.sub', current_setting('rag_test.reader'), true);
select public.accept_workspace_invitation(repeat('a', 64));
select set_config('request.jwt.claim.sub', current_setting('rag_test.owner'), true);
insert into public.documents (id, workspace_id, owner_id, name, content_hash, status, current_version)
values (current_setting('rag_test.doc')::uuid, current_setting('rag_test.workspace')::uuid, auth.uid(), 'shared', gen_random_uuid()::text, 'ready', 2),
       (current_setting('rag_test.private_doc')::uuid, current_setting('rag_test.workspace')::uuid, auth.uid(), 'private', gen_random_uuid()::text, 'ready', 1);
insert into public.document_versions (document_id, version, content_hash, filename, status)
values (current_setting('rag_test.doc')::uuid, 1, 'old', 'shared', 'ready'),
       (current_setting('rag_test.doc')::uuid, 2, 'new', 'shared', 'ready'),
       (current_setting('rag_test.private_doc')::uuid, 1, 'private', 'private', 'ready');
insert into public.document_chunks (document_id, version, chunk_index, content, embedding)
values (current_setting('rag_test.doc')::uuid, 1, 0, 'obsoletekeyword', ('[' || array_to_string(array_fill('0.1'::text, array[384]), ',') || ']')::extensions.vector),
       (current_setting('rag_test.doc')::uuid, 2, 0, 'quasar quasar quasar', ('[' || array_to_string(array_fill('0.1'::text, array[384]), ',') || ']')::extensions.vector),
       (current_setting('rag_test.private_doc')::uuid, 1, 0, 'quasar private', ('[' || array_to_string(array_fill('0.1'::text, array[384]), ',') || ']')::extensions.vector);
insert into public.document_access(document_id, user_id) values (current_setting('rag_test.doc')::uuid, current_setting('rag_test.reader')::uuid);
select set_config('request.jwt.claim.sub', current_setting('rag_test.reader'), true),
       set_config('request.jwt.claims', json_build_object('sub', current_setting('rag_test.reader'), 'role', 'authenticated')::text, true);
do $$ declare v extensions.vector(384) := ('[' || array_to_string(array_fill('0.1'::text, array[384]), ',') || ']')::extensions.vector; begin
  if (select count(*) from public.search_chunks_lexical('quasar', v, current_setting('rag_test.workspace')::uuid, 10)) <> 1 then raise exception 'BM25 access isolation failed'; end if;
  if exists (select 1 from public.search_chunks_lexical('obsoletekeyword', v, current_setting('rag_test.workspace')::uuid, 10)) then raise exception 'Old version leaked to BM25'; end if;
  if (select count(*) from public.match_chunks(v, current_setting('rag_test.workspace')::uuid, 10, 0.2)) <> 1 then raise exception 'Vector access or version filtering failed'; end if;
end $$;
select set_config('request.jwt.claim.sub', current_setting('rag_test.other'), true),
       set_config('request.jwt.claims', json_build_object('sub', current_setting('rag_test.other'), 'role', 'authenticated')::text, true);
do $$ declare v extensions.vector(384) := ('[' || array_to_string(array_fill('0.1'::text, array[384]), ',') || ']')::extensions.vector; begin
  if exists (select 1 from public.search_chunks_lexical('quasar', v, current_setting('rag_test.workspace')::uuid, 10)) then raise exception 'BM25 returned inaccessible data'; end if;
  if exists (select 1 from public.match_chunks(v, current_setting('rag_test.workspace')::uuid, 10, 0.2)) then raise exception 'Vector search returned inaccessible data'; end if;
end $$;
-- The outsider cannot record a workspace event or read its analytics.
do $$ begin
  begin perform public.record_question_event(current_setting('rag_test.workspace')::uuid, 'billing', 'retrieved'); raise exception 'outsider event accepted';
  exception when raise_exception then if sqlerrm='outsider event accepted' then raise; end if; end;
  begin perform * from public.workspace_question_analytics(current_setting('rag_test.workspace')::uuid); raise exception 'outsider analytics access';
  exception when raise_exception then if sqlerrm='outsider analytics access' then raise; end if; end;
end $$;
select set_config('request.jwt.claim.sub', current_setting('rag_test.reader'), true);
select public.record_question_event(current_setting('rag_test.workspace')::uuid, 'billing', 'retrieved');
do $$ begin
  begin perform * from public.workspace_question_analytics(current_setting('rag_test.workspace')::uuid); raise exception 'member analytics access';
  exception when raise_exception then if sqlerrm='member analytics access' then raise; end if; end;
end $$;
select set_config('request.jwt.claim.sub', current_setting('rag_test.owner'), true);
do $$ begin
 if (select coalesce(sum(total), 0) from public.workspace_question_analytics(current_setting('rag_test.workspace')::uuid)) <> 1 then raise exception 'question aggregate mismatch'; end if;
 if (select coalesce(sum(total), 0) from public.workspace_document_taxonomy(current_setting('rag_test.workspace')::uuid)) <> 2 then raise exception 'document taxonomy aggregate mismatch'; end if;
end $$;
rollback;
