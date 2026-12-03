'use client';

import {
  QueryClient,
  QueryClientProvider,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import {
  Activity,
  BookOpen,
  CircleHelp,
  Database,
  FileText,
  Fingerprint,
  Layers3,
  LayoutGrid,
  LockKeyhole,
  LogOut,
  MessageSquareText,
  Plus,
  Menu,
  X,
  Search,
  Settings,
  ShieldCheck,
  UsersRound,
} from 'lucide-react';
import { Button } from '@/components/atoms/button';
import { Badge } from '@/components/atoms/badge';
import { DocumentRows } from '@/components/molecules/document-rows';
import { StatCard } from '@/components/molecules/stat-card';
import { DeleteSourceDialog } from '@/components/organisms/delete-source-dialog';
import { AssistantChat } from '@/components/organisms/assistant-chat';
import { WorkspaceAdmin } from '@/components/organisms/workspace-admin';
import { CreateWorkspace } from '@/components/organisms/create-workspace';
import { ArchitectureGuide } from '@/components/organisms/architecture-guide';
import { browserClient } from '@/lib/supabase/browser';
import { ACCEPTED_FILES } from '@/constants';
import { useUI } from '@/store/ui';
import { useWorkspace } from '@/store/workspace';
import type { Document } from '@/types';

type WorkspaceInfo = { id: string; name: string; role: 'admin' | 'member' };
type DocumentsResponse = { documents: Document[]; userId: string; email: string | null };

async function api(url: string, init?: RequestInit) {
  const response = await fetch(url, init);
  const body = await response.json();
  if (!response.ok) throw new Error(body.error || 'Request failed');
  return body;
}

function EmptyDocuments({ onAdd, disabled }: { onAdd: () => void; disabled: boolean }) {
  return (
    <div className="empty-source">
      <div className="empty-icon">
        <FileText size={23} />
        <span>
          <Plus size={13} />
        </span>
      </div>
      <h3>No documents yet</h3>
      <p>Upload a document to make it searchable.</p>
      <Button variant="secondary" onClick={onAdd} disabled={disabled}>
        <Plus size={15} /> Add document
      </Button>
    </div>
  );
}

function Dashboard() {
  const router = useRouter();
  const { section, setSection } = useUI();
  const { workspaceId, selectWorkspace } = useWorkspace();
  const workspaceQuery = useQuery<{ workspaces: WorkspaceInfo[] }>({
    queryKey: ['workspaces'],
    queryFn: () => api('/api/workspaces'),
    retry: false,
  });
  const workspaces = workspaceQuery.data?.workspaces;
  const selectedWorkspace = workspaces?.find((workspace) => workspace.id === workspaceId);
  useEffect(() => {
    if (workspaces && !selectedWorkspace) selectWorkspace(workspaces[0]?.id ?? null);
  }, [workspaces, selectedWorkspace, selectWorkspace]);
  const queryClient = useQueryClient();
  const fileRef = useRef<HTMLInputElement>(null);
  const updateFileRef = useRef<HTMLInputElement>(null);
  const updateTargetRef = useRef<string | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [shareDoc, setShareDoc] = useState<Document | null>(null);
  const [deleteDoc, setDeleteDoc] = useState<Document | null>(null);
  const [shareId, setShareId] = useState('');
  const [search, setSearch] = useState('');
  const docs = useQuery<DocumentsResponse>({
    queryKey: ['documents', selectedWorkspace?.id],
    queryFn: () => api(`/api/documents?workspaceId=${encodeURIComponent(selectedWorkspace!.id)}`),
    enabled: Boolean(selectedWorkspace),
    retry: false,
    refetchInterval: 5_000,
  });
  const documents = docs.data?.documents || [];
  const userEmail = docs.data?.email || '';
  const isSigned = Boolean(docs.data);
  const initial = userEmail.slice(0, 1).toUpperCase() || '?';
  const ready = documents.filter((document) => document.status === 'ready');
  const filtered = documents.filter((document) =>
    document.name.toLowerCase().includes(search.toLowerCase()),
  );
  const addDocument = () => fileRef.current?.click();
  useEffect(() => {
    if (selectedWorkspace && selectedWorkspace.role !== 'admin' && section === 'admin')
      setSection('overview');
  }, [selectedWorkspace, section, setSection]);
  const nav = [
    { id: 'overview' as const, label: 'Home', icon: LayoutGrid },
    { id: 'sources' as const, label: 'Documents', icon: Database },
    { id: 'playground' as const, label: 'Ask', icon: MessageSquareText },
    { id: 'docs' as const, label: 'Documentation', icon: FileText },
    ...(selectedWorkspace?.role === 'admin'
      ? [{ id: 'admin' as const, label: 'Administration', icon: UsersRound }]
      : []),
    { id: 'settings' as const, label: 'Settings', icon: Settings },
  ];

  const upload = useMutation({
    mutationFn: async ({ file, documentId }: { file: File; documentId?: string }) => {
      const form = new FormData();
      if (!selectedWorkspace) throw new Error('Select a workspace.');
      form.append('file', file);
      form.append('workspaceId', selectedWorkspace.id);
      if (documentId) form.append('documentId', documentId);
      return api('/api/documents', { method: 'POST', body: form });
    },
    onMutate: () => ({ toastId: toast.loading('Adding document…') }),
    onSuccess: (data, _, context) => {
      toast.success(
        data.duplicate
          ? data.document?.status === 'ready'
            ? 'Document is already indexed.'
            : 'This document is already queued or processing.'
          : data.updated
            ? 'New version queued for processing.'
            : 'Document queued for processing.',
        { id: context.toastId },
      );
      queryClient.invalidateQueries({ queryKey: ['documents'] });
    },
    onError: (error: Error, _, context) => {
      toast.error(error.message, { id: context?.toastId });
      queryClient.invalidateQueries({ queryKey: ['documents'] });
    },
  });
  const remove = useMutation({
    mutationFn: (id: string) =>
      api(
        `/api/documents?id=${encodeURIComponent(id)}&workspaceId=${encodeURIComponent(selectedWorkspace!.id)}`,
        { method: 'DELETE' },
      ),
    onSuccess: () => {
      setDeleteDoc(null);
      queryClient.invalidateQueries({ queryKey: ['documents'] });
      toast.success('Document deleted.');
    },
    onError: (error: Error) => toast.error(error.message),
  });

  async function share(revoke = false) {
    if (!shareDoc) return;
    try {
      await api(`/api/documents/${shareDoc.id}/access`, {
        method: revoke ? 'DELETE' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: shareId, workspaceId: selectedWorkspace?.id }),
      });
      toast.success(revoke ? 'Access removed.' : 'Access granted.');
      setShareDoc(null);
      setShareId('');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not update access.');
    }
  }
  async function signOut() {
    const { error } = await browserClient().auth.signOut();
    if (error) {
      toast.error(error.message);
      return;
    }
    selectWorkspace(null);
    queryClient.clear();
    router.replace('/sign-in');
    router.refresh();
  }

  return (
    <div className="app-shell">
      <aside className={menuOpen ? 'sidebar mobile-open' : 'sidebar'}>
        <div className="brand">
          <div className="brand-mark">
            <Layers3 size={21} />
          </div>
          <div>
            <b>
              context<span>.</span>
            </b>
            <small>DOCUMENTS</small>
          </div>
        </div>
        <div className="workspace-select">
          <div className="workspace-icon">{initial}</div>
          <div>
            <label htmlFor="workspace-selection" className="sr-only">
              Workspace
            </label>
            <select
              id="workspace-selection"
              value={selectedWorkspace?.id || ''}
              onChange={(event) => selectWorkspace(event.target.value)}
              disabled={!workspaces?.length}
            >
              {!selectedWorkspace && (
                <option value="">
                  {workspaceQuery.isError ? 'Workspace unavailable' : 'Loading workspace…'}
                </option>
              )}
              {workspaces?.map((workspace) => (
                <option key={workspace.id} value={workspace.id}>
                  {workspace.name}
                </option>
              ))}
            </select>
            <small>{selectedWorkspace?.role === 'admin' ? 'Administrator' : 'Member'}</small>
          </div>
        </div>
        <nav>
          {nav.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              className={`nav-item ${section === id ? 'active' : ''}`}
              onClick={() => {
                setSection(id);
                setMenuOpen(false);
              }}
            >
              <Icon size={18} />
              {label}
              {id === 'sources' && documents.length > 0 && <span>{documents.length}</span>}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="profile">
            <div className="avatar">{initial}</div>
            <div>
              <b title={userEmail || undefined}>{userEmail || 'Sign in'}</b>
            </div>
            {isSigned && (
              <button title="Sign out" className="icon-button" onClick={signOut}>
                <LogOut size={16} />
              </button>
            )}
          </div>
        </div>
      </aside>
      <main className={section === 'playground' && isSigned ? 'main chat-layout' : 'main'}>
        <header className="topbar">
          <button
            className="mobile-menu-button icon-button"
            aria-label={menuOpen ? 'Close navigation' : 'Open navigation'}
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen(!menuOpen)}
          >
            {menuOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
          {section === 'playground' ? (
            <div id="chat-navigation-header" className="chat-navigation-header" />
          ) : (
            <b>{nav.find((item) => item.id === section)?.label}</b>
          )}
          <div className="top-actions">
            <button className="icon-button" title="Settings" onClick={() => setSection('settings')}>
              <CircleHelp size={18} />
            </button>
            <div className="avatar small">{initial}</div>
          </div>
        </header>
        <div className="content">
          {section === 'overview' && (
            <>
              <div className="page-heading">
                <div>
                  <h1>{isSigned ? 'Your documents' : 'Documents'}</h1>
                  <p>
                    {isSigned
                      ? 'Add a document or search what is already indexed.'
                      : 'Sign in to get started.'}
                  </p>
                </div>
                <Button onClick={addDocument} disabled={!isSigned || upload.isPending}>
                  <Plus size={17} /> Add document
                </Button>
              </div>
              <div className="stats-grid">
                <StatCard
                  label="Documents"
                  value={documents.length}
                  detail="In this workspace"
                  icon={BookOpen}
                />
                <StatCard
                  label="Chunks"
                  value={documents.reduce((sum, document) => sum + document.chunk_count, 0)}
                  detail="Ready for search"
                  icon={Layers3}
                />
                <StatCard
                  label="Available"
                  value={ready.length}
                  detail="Indexed documents"
                  icon={Activity}
                />
                <StatCard
                  label="Access"
                  value="Private"
                  detail="Document permissions"
                  icon={ShieldCheck}
                />
              </div>
              <section className="panel sources-panel">
                <div className="panel-heading">
                  <div>
                    <h2>Recent documents</h2>
                  </div>
                  <button className="text-link" onClick={() => setSection('sources')}>
                    View all
                  </button>
                </div>
                {documents.length ? (
                  <DocumentRows
                    documents={documents.slice(0, 4)}
                    userId={docs.data?.userId}
                    onShare={setShareDoc}
                    onDelete={setDeleteDoc}
                    updating={upload.isPending}
                    onUpdate={(document) => {
                      updateTargetRef.current = document.id;
                      updateFileRef.current?.click();
                    }}
                  />
                ) : (
                  <EmptyDocuments onAdd={addDocument} disabled={!isSigned} />
                )}
              </section>
            </>
          )}
          {section === 'sources' && (
            <>
              <div className="page-heading">
                <div>
                  <h1>Documents</h1>
                  <p>
                    {documents.length} document{documents.length === 1 ? '' : 's'}
                  </p>
                </div>
                <Button onClick={addDocument} disabled={!isSigned || upload.isPending}>
                  <Plus size={17} /> Add document
                </Button>
              </div>
              <section className="panel full-panel">
                <div className="list-toolbar">
                  <h2>All documents</h2>
                  <label className="search">
                    <Search size={16} />
                    <input
                      placeholder="Search documents"
                      value={search}
                      onChange={(event) => setSearch(event.target.value)}
                    />
                  </label>
                </div>
                {filtered.length ? (
                  <DocumentRows
                    documents={filtered}
                    userId={docs.data?.userId}
                    onShare={setShareDoc}
                    onDelete={setDeleteDoc}
                    updating={upload.isPending}
                    onUpdate={(document) => {
                      updateTargetRef.current = document.id;
                      updateFileRef.current?.click();
                    }}
                  />
                ) : (
                  <EmptyDocuments onAdd={addDocument} disabled={!isSigned} />
                )}
              </section>
            </>
          )}
          {section === 'playground' && selectedWorkspace && (
            <AssistantChat
              key={`${docs.data?.userId}-${selectedWorkspace.id}`}
              signedIn={isSigned}
              workspaceId={selectedWorkspace.id}
            />
          )}
          {section === 'settings' && (
            <>
              <div className="page-heading">
                <div>
                  <h1>Settings</h1>
                  <p>Workspace defaults and local model information.</p>
                </div>
              </div>
              <div className="settings-grid">
                <div className="panel setting-card">
                  <Fingerprint size={22} />
                  <h2>Document access</h2>
                  <p>Documents are private by default. Owners can grant access to another user.</p>
                  <div className="setting-row">
                    <span>Security</span>
                    <Badge tone="success">Row-level security</Badge>
                  </div>
                </div>
                <div className="panel setting-card">
                  <Layers3 size={22} />
                  <h2>Local models</h2>
                  <p>Ollama runs embeddings and answers on this machine.</p>
                  <div className="setting-row">
                    <span>Embedding size</span>
                    <b>384</b>
                  </div>
                </div>
                <div className="panel setting-card">
                  <FileText size={22} />
                  <h2>File types</h2>
                  <p>PDF, DOCX, text, CSV, JSON, spreadsheets, and image text.</p>
                  <div className="setting-row">
                    <span>File limit</span>
                    <b>10 MB</b>
                  </div>
                </div>
              </div>
            </>
          )}
          {section === 'admin' && selectedWorkspace?.role === 'admin' && (
            <WorkspaceAdmin key={selectedWorkspace.id} workspaceId={selectedWorkspace.id} />
          )}
          {section === 'settings' && <CreateWorkspace />}
          {section === 'docs' && <ArchitectureGuide />}
          <input
            ref={fileRef}
            type="file"
            accept={ACCEPTED_FILES}
            hidden
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) upload.mutate({ file });
              event.target.value = '';
            }}
          />
          <input
            ref={updateFileRef}
            type="file"
            accept={ACCEPTED_FILES}
            hidden
            onChange={(event) => {
              const file = event.target.files?.[0];
              const documentId = updateTargetRef.current;
              if (file && documentId) upload.mutate({ file, documentId });
              updateTargetRef.current = null;
              event.target.value = '';
            }}
          />
          {shareDoc && (
            <div className="modal-backdrop" onClick={() => setShareDoc(null)}>
              <div className="modal" onClick={(event) => event.stopPropagation()}>
                <button className="modal-close icon-button" onClick={() => setShareDoc(null)}>
                  ×
                </button>
                <div className="sparkle-icon">
                  <LockKeyhole size={19} />
                </div>
                <h2>Manage access</h2>
                <p>Enter the Supabase user ID to give or remove access.</p>
                <label>
                  User ID
                  <input
                    placeholder="User UUID"
                    value={shareId}
                    onChange={(event) => setShareId(event.target.value)}
                  />
                </label>
                <div className="modal-actions">
                  <Button variant="secondary" onClick={() => share(true)}>
                    Remove access
                  </Button>
                  <Button onClick={() => share()}>Grant access</Button>
                </div>
              </div>
            </div>
          )}
          <DeleteSourceDialog
            source={deleteDoc}
            onOpenChange={(open) => {
              if (!open) setDeleteDoc(null);
            }}
            onConfirm={() => deleteDoc && remove.mutate(deleteDoc.id)}
            isDeleting={remove.isPending}
          />
        </div>
      </main>
    </div>
  );
}

export function Workspace() {
  const [client] = useState(() => new QueryClient());
  return (
    <QueryClientProvider client={client}>
      <Dashboard />
    </QueryClientProvider>
  );
}
