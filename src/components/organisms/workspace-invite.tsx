'use client';
import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Button } from '@/components/atoms/button';

export function WorkspaceInvite({ workspaceId }: { workspaceId: string }) {
  const [email, setEmail] = useState('');
  const invite = useMutation({
    mutationFn: async (address: string) => {
      const response = await fetch('/api/workspaces/invitations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ workspaceId, email: address }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Could not send the invitation.');
    },
    onSuccess: () => {
      setEmail('');
      toast.success('Invitation email sent.');
    },
    onError: (error: Error) => toast.error(error.message),
  });
  return (
    <div className="panel setting-card">
      <h2>Invite a member</h2>
      <p>
        Send a sign-in link to add someone to this workspace. Documents remain private until shared.
      </p>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (!invite.isPending) invite.mutate(email.trim());
        }}
      >
        <label htmlFor="invite-email">Email address</label>
        <input
          id="invite-email"
          type="email"
          required
          maxLength={320}
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          placeholder="colleague@example.com"
        />
        <Button disabled={invite.isPending}>
          {invite.isPending ? 'Sending…' : 'Send invitation'}
        </Button>
      </form>
    </div>
  );
}
