-- Apply after 006. Tokens are generated server-side; only their hashes are stored.
begin;
create table public.workspace_invitations (
 id uuid primary key default gen_random_uuid(),
 workspace_id uuid not null references public.workspaces(id) on delete cascade,
 email text not null check(length(email) between 3 and 320),
 token_hash text not null unique check(token_hash ~ '^[0-9a-f]{64}$'),
 created_by uuid not null references auth.users(id),
 created_at timestamptz not null default now(),
 expires_at timestamptz not null default now() + interval '7 days',
 revoked_at timestamptz,
 accepted_at timestamptz,
 accepted_by uuid references auth.users(id)
);
alter table public.workspace_invitations enable row level security;
-- No direct table grants: the narrow functions below enforce admin/email checks.
revoke all on public.workspace_invitations from public, anon, authenticated;

create function public.issue_workspace_invitation(target_workspace uuid, recipient_email text, invite_hash text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare invite_id uuid; normalized text := lower(trim(recipient_email)); begin
 if auth.uid() is null or not public.is_workspace_admin(target_workspace) then raise exception 'Workspace administrator required'; end if;
 if normalized is null or length(normalized) not between 3 and 320 or normalized !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' or invite_hash !~ '^[0-9a-f]{64}$' then raise exception 'Invalid invitation'; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(target_workspace::text || ':' || normalized, 84732));
 insert into public.workspace_invitations(workspace_id,email,token_hash,created_by) values(target_workspace,normalized,invite_hash,auth.uid()) returning id into invite_id;
 return invite_id;
end $$;
create function public.revoke_workspace_invitation(invite_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
 update public.workspace_invitations set revoked_at=now() where id=invite_id and public.is_workspace_admin(workspace_id) and accepted_at is null;
end $$;
create function public.accept_workspace_invitation(invite_hash text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare invitation public.workspace_invitations%rowtype; account_email text;
begin
 if auth.uid() is null or invite_hash !~ '^[0-9a-f]{64}$' then raise exception 'Invalid or expired invitation'; end if;
 select lower(email) into account_email from auth.users where id=auth.uid() and email_confirmed_at is not null;
 select * into invitation from public.workspace_invitations where token_hash=invite_hash for update;
 if not found or invitation.revoked_at is not null or invitation.expires_at <= now() or account_email is null or account_email <> invitation.email or not exists (select 1 from public.workspace_members m where m.workspace_id=invitation.workspace_id and m.user_id=invitation.created_by and m.role='admin') then raise exception 'Invalid or expired invitation'; end if;
 if invitation.accepted_at is not null then
   if invitation.accepted_by = auth.uid() and public.is_workspace_member(invitation.workspace_id) then return invitation.workspace_id; end if;
   raise exception 'Invalid or expired invitation';
 end if;
 insert into public.workspace_members(workspace_id,user_id,role) values(invitation.workspace_id,auth.uid(),'member') on conflict(workspace_id,user_id) do nothing;
 update public.workspace_invitations set accepted_at=now(), accepted_by=auth.uid() where id=invitation.id;
 return invitation.workspace_id;
end $$;
revoke all on function public.issue_workspace_invitation(uuid,text,text), public.revoke_workspace_invitation(uuid), public.accept_workspace_invitation(text) from public,anon;
grant execute on function public.issue_workspace_invitation(uuid,text,text), public.revoke_workspace_invitation(uuid), public.accept_workspace_invitation(text) to authenticated;

-- Only administrators can see workspace member emails or revoke membership.
create function public.list_workspace_members(target_workspace uuid)
returns table(user_id uuid, role text, email text, joined_at timestamptz)
language plpgsql security definer set search_path = '' as $$
begin
 if auth.uid() is null or not public.is_workspace_admin(target_workspace) then raise exception 'Workspace administrator required'; end if;
 return query select m.user_id,m.role,u.email::text,m.created_at from public.workspace_members m
 join auth.users u on u.id=m.user_id where m.workspace_id=target_workspace order by m.created_at,m.user_id;
end $$;
create function public.remove_workspace_member(target_workspace uuid, target_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
 if auth.uid() is null or not public.is_workspace_admin(target_workspace) then raise exception 'Workspace administrator required'; end if;
 if target_user=auth.uid() or exists(select 1 from public.workspaces w where w.id=target_workspace and w.created_by=target_user) then raise exception 'The workspace creator and current administrator cannot be removed'; end if;
 perform 1 from public.workspace_members m where m.workspace_id=target_workspace and m.user_id=target_user for update;
 if not found then raise exception 'Member not found'; end if;
 -- Remove both grants received by the member and grants on documents they own.
 delete from public.document_access a where exists(select 1 from public.documents d where d.id=a.document_id and d.workspace_id=target_workspace and (a.user_id=target_user or d.owner_id=target_user));
 update public.workspace_invitations i set revoked_at=now() where i.workspace_id=target_workspace and i.accepted_at is null and i.revoked_at is null and i.email=(select lower(u.email) from auth.users u where u.id=target_user);
 delete from public.workspace_members where workspace_id=target_workspace and user_id=target_user;
end $$;
revoke all on function public.list_workspace_members(uuid),public.remove_workspace_member(uuid,uuid) from public,anon;
grant execute on function public.list_workspace_members(uuid),public.remove_workspace_member(uuid,uuid) to authenticated;
commit;
