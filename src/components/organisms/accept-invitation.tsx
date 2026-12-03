'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { browserClient } from '@/lib/supabase/browser';
import { useWorkspace } from '@/store/workspace';

async function acceptInvitation(): Promise<string> {
  const url = new URL(window.location.href);
  const token = url.searchParams.get('token');
  if (!token) throw new Error('This invitation link is missing its token.');
  const fragment = new URLSearchParams(url.hash.slice(1));
  const accessToken = fragment.get('access_token');
  const refreshToken = fragment.get('refresh_token');
  // Remove credentials from the URL before making any subsequent requests.
  window.history.replaceState(null, '', `${url.pathname}${url.search}`);
  const client = browserClient();
  if (accessToken && refreshToken) {
    const { error } = await client.auth.setSession({
      access_token: accessToken,
      refresh_token: refreshToken,
    });
    if (error) throw error;
  }
  const {
    data: { user },
  } = await client.auth.getUser();
  if (!user)
    throw new Error(
      'Open the sign-in link from the invitation email, or sign in with the invited email and reopen this link.',
    );
  const response = await fetch('/api/workspaces/accept', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token }),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || 'Could not accept the invitation.');
  window.history.replaceState(null, '', '/invite');
  return result.workspaceId;
}
export function AcceptInvitation() {
  const [message, setMessage] = useState('Checking your invitation…');
  const router = useRouter();
  const selectWorkspace = useWorkspace((state) => state.selectWorkspace);
  const pending = useRef<Promise<string> | null>(null);
  useEffect(() => {
    let cancelled = false;
    // Reuse the same request during React Strict Mode's development-only effect replay.
    pending.current ??= acceptInvitation();
    pending.current
      .then((workspaceId) => {
        if (!cancelled) {
          selectWorkspace(workspaceId);
          router.replace('/app');
          router.refresh();
        }
      })
      .catch((error) => {
        if (!cancelled)
          setMessage(error instanceof Error ? error.message : 'Could not accept the invitation.');
      });
    return () => {
      cancelled = true;
    };
  }, [router, selectWorkspace]);
  return (
    <main className="auth-page">
      <div className="auth-card">
        <h1>Workspace invitation</h1>
        <p role="status">{message}</p>
        <Link href="/sign-in">Go to sign in</Link>
      </div>
    </main>
  );
}
