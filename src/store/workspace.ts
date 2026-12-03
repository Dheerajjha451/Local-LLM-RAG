import { create } from 'zustand';

type WorkspaceState = { workspaceId: string | null; selectWorkspace: (id: string | null) => void };
/** Selection is a UI hint only. APIs must independently check membership. */
export const useWorkspace = create<WorkspaceState>((set) => ({
  workspaceId: null,
  selectWorkspace: (workspaceId) => set({ workspaceId }),
}));
