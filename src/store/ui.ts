import { create } from 'zustand';
type UI = {
  section: 'overview' | 'sources' | 'playground' | 'docs' | 'settings' | 'admin';
  setSection: (section: UI['section']) => void;
};
export const useUI = create<UI>((set) => ({
  section: 'overview',
  setSection: (section) => set({ section }),
}));
