'use client';
import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Button } from '@/components/atoms/button';
import { useWorkspace } from '@/store/workspace';

export function CreateWorkspace() {
  const [name, setName] = useState('');
  const queryClient = useQueryClient();
  const selectWorkspace = useWorkspace((state) => state.selectWorkspace);
  const create = useMutation({
    mutationFn: async () => {
      const response = await fetch('/api/workspaces', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || 'Could not create workspace.');
      return body as { workspaceId: string };
    },
    onSuccess: async (data) => {
      await queryClient.invalidateQueries({ queryKey: ['workspaces'] });
      selectWorkspace(data.workspaceId);
      setName('');
      toast.success('Workspace created.');
    },
    onError: (error: Error) => toast.error(error.message),
  });
  return (
    <section className="panel setting-card workspace-create">
      <h2>Create a workspace</h2>
      <p>You will be its administrator.</p>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (!create.isPending) create.mutate();
        }}
      >
        <label htmlFor="workspace-name">Workspace name</label>
        <input
          id="workspace-name"
          required
          maxLength={100}
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="Workspace name"
        />
        <Button disabled={create.isPending}>
          {create.isPending ? 'Creating…' : 'Create workspace'}
        </Button>
      </form>
    </section>
  );
}
