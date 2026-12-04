'use client';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Button } from '@/components/atoms/button';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { WorkspaceInvite } from '@/components/organisms/workspace-invite';
import { WorkspaceAnalytics } from '@/components/organisms/workspace-analytics';

type Member = {
  user_id: string;
  email: string | null;
  role: 'admin' | 'member';
  joined_at: string;
};
async function request(url: string, init?: RequestInit) {
  const response = await fetch(url, init);
  const body = await response.json();
  if (!response.ok) throw new Error(body.error || 'Request failed.');
  return body;
}
export function WorkspaceAdmin({ workspaceId }: { workspaceId: string }) {
  const client = useQueryClient();
  const [selected, setSelected] = useState<Member | null>(null);
  const members = useQuery<{ members: Member[]; currentUserId: string }>({
    queryKey: ['workspace-members', workspaceId],
    queryFn: () =>
      request(`/api/workspaces/members?workspaceId=${encodeURIComponent(workspaceId)}`),
  });
  const remove = useMutation({
    mutationFn: (userId: string) =>
      request('/api/workspaces/members', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ workspaceId, userId }),
      }),
    onSuccess: () => {
      setSelected(null);
      client.invalidateQueries({ queryKey: ['workspace-members', workspaceId] });
      toast.success('Member removed.');
    },
    onError: (error: Error) => toast.error(error.message),
  });
  return (
    <>
      <div className="page-heading">
        <div>
          <h1>Workspace administration</h1>
          <p>Invite members and manage workspace access.</p>
        </div>
      </div>
      <div className="settings-grid admin-grid">
        <WorkspaceInvite workspaceId={workspaceId} />
        <section className="panel setting-card admin-members">
          <h2>Members</h2>
          {members.isLoading ? (
            <div className="admin-member-skeleton" role="status" aria-label="Loading members">
              <span className="admin-skeleton-line" />
              <span className="admin-skeleton-line short" />
              <span className="admin-skeleton-line" />
              <span className="admin-skeleton-line short" />
            </div>
          ) : members.isError ? (
            <p className="error">Could not load members.</p>
          ) : (
            members.data?.members.map((member) => (
              <div className="setting-row" key={member.user_id}>
                <span>
                  {member.email || 'Member'} · {member.role}
                  <br />
                  <small>Member ID: {member.user_id}</small>
                </span>
                {member.user_id !== members.data?.currentUserId && (
                  <button className="text-link" onClick={() => setSelected(member)}>
                    Remove
                  </button>
                )}
              </div>
            ))
          )}
        </section>
      </div>
      <WorkspaceAnalytics workspaceId={workspaceId} />
      <AlertDialog
        open={Boolean(selected)}
        onOpenChange={(open) => {
          if (!open && !remove.isPending) setSelected(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogTitle className="dialog-title">Remove workspace member?</AlertDialogTitle>
          <AlertDialogDescription className="dialog-description">
            {selected?.email || 'This member'} will lose workspace access and document grants. Their
            owned documents remain in the workspace and require their membership to access.
          </AlertDialogDescription>
          <div className="dialog-actions">
            <AlertDialogCancel asChild>
              <Button variant="secondary" disabled={remove.isPending}>
                Cancel
              </Button>
            </AlertDialogCancel>
            <AlertDialogAction asChild>
              <Button
                className="button-danger"
                disabled={remove.isPending}
                onClick={(event) => {
                  event.preventDefault();
                  if (selected) remove.mutate(selected.user_id);
                }}
              >
                {remove.isPending ? 'Removing…' : 'Remove member'}
              </Button>
            </AlertDialogAction>
          </div>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
