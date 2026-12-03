'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Layers3, LoaderCircle } from 'lucide-react';
import { toast } from 'sonner';
import { browserClient } from '@/lib/supabase/browser';
import { EmailConfirmationDialog } from '@/components/organisms/email-confirmation-dialog';

export function AuthForm({
  mode,
  confirmationError = false,
}: {
  mode: 'sign-in' | 'sign-up';
  confirmationError?: boolean;
}) {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirmation, setConfirmation] = useState(false);
  const isSignUp = mode === 'sign-up';
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
      const client = browserClient();
      const result = isSignUp
        ? await client.auth.signUp({
            email: email.trim(),
            password,
            options: { emailRedirectTo: `${window.location.origin}/auth/callback` },
          })
        : await client.auth.signInWithPassword({ email: email.trim(), password });
      if (result.error) throw result.error;
      if (isSignUp && !result.data.session) setConfirmation(true);
      else {
        router.replace('/app');
        router.refresh();
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Unable to sign in. Please try again.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="auth-page">
      <Link className="auth-brand" href="/">
        <span>
          <Layers3 size={20} />
        </span>
        context
      </Link>
      <div className="auth-layout">
        <section className="auth-card">
          <p className="auth-eyebrow">YOUR DOCUMENT WORKSPACE</p>
          <h1>{isSignUp ? 'Create your account' : 'Welcome back'}</h1>
          <p>
            {isSignUp
              ? 'Start building your searchable knowledge base.'
              : 'Sign in to access your documents and ask questions.'}
          </p>
          {confirmationError && (
            <p className="auth-error" role="alert">
              The confirmation link could not be verified. Sign in or request a new link.
            </p>
          )}
          <form onSubmit={submit}>
            <label htmlFor="email">Email address</label>
            <input
              id="email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="you@example.com"
            />
            <label htmlFor="password">Password</label>
            <input
              id="password"
              type="password"
              autoComplete={isSignUp ? 'new-password' : 'current-password'}
              required
              minLength={isSignUp ? 6 : undefined}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="Enter your password"
            />
            <button className="button button-primary auth-submit" disabled={busy}>
              {busy && <LoaderCircle size={16} className="spin" />}
              {isSignUp ? 'Create account' : 'Sign in'}
            </button>
          </form>
          <div className="auth-switch">
            {isSignUp ? 'Already have an account?' : 'New to Context?'}{' '}
            <Link href={isSignUp ? '/sign-in' : '/sign-up'}>
              {isSignUp ? 'Sign in' : 'Create an account'}
            </Link>
          </div>
        </section>
        <aside className="auth-aside">
          <span>YOUR KNOWLEDGE, IN CONTEXT</span>
          <h2>Find the answers in your own documents.</h2>
          <p>Upload files, ask questions, and check the sources behind each answer.</p>
        </aside>
      </div>
      <EmailConfirmationDialog
        email={email.trim()}
        open={confirmation}
        onOpenChange={setConfirmation}
      />
    </main>
  );
}
