-- Foundation only: this migration does not migrate documents or enable tenant isolation.
-- Do not enable workspace analytics or invitation delivery until the application enforces
-- workspace membership throughout ingestion, retrieval, sharing, and event recording.
create table public.workspaces (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 1 and 100),
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now()
);

create table public.workspace_members (
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('admin', 'member')),
  created_at timestamptz not null default now(),
  primary key (workspace_id, user_id)
);

alter table public.workspaces enable row level security;
alter table public.workspace_members enable row level security;

create function public.is_workspace_member(target_workspace uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.workspace_members where workspace_id = target_workspace and user_id = auth.uid());
$$;

create function public.is_workspace_admin(target_workspace uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.workspace_members where workspace_id = target_workspace and user_id = auth.uid() and role = 'admin');
$$;

create function public.create_workspace(workspace_name text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare result_id uuid;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  if workspace_name is null or length(trim(workspace_name)) not between 1 and 100 then raise exception 'Workspace name must be between 1 and 100 characters'; end if;
  insert into public.workspaces(name, created_by) values (trim(workspace_name), auth.uid()) returning id into result_id;
  insert into public.workspace_members(workspace_id, user_id, role) values (result_id, auth.uid(), 'admin');
  return result_id;
end;
$$;

revoke all on function public.is_workspace_member(uuid), public.is_workspace_admin(uuid), public.create_workspace(text) from public, anon;
grant execute on function public.is_workspace_member(uuid), public.is_workspace_admin(uuid), public.create_workspace(text) to authenticated;
create policy "members read workspace" on public.workspaces for select to authenticated using (public.is_workspace_member(id));
create policy "members read membership" on public.workspace_members for select to authenticated using (public.is_workspace_member(workspace_id));
