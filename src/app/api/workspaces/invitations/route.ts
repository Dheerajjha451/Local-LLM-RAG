import { createHash, randomBytes } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { serverClient } from '@/lib/supabase/server';
import { requireWorkspace } from '@/lib/supabase/workspace';
import { errorResponse } from '@/lib/errors';

const schema = z.object({
  workspaceId: z.string().uuid(),
  email: z.string().trim().email().max(320),
});
export async function POST(request: Request) {
  const db = await serverClient();
  try {
    const {
      data: { user },
    } = await db.auth.getUser();
    if (!user) return errorResponse(new Error('Please sign in.'), 401);
    const input = schema.safeParse(await request.json());
    if (!input.success) return errorResponse(new Error('Enter a valid email address.'), 400);
    const workspaceId = await requireWorkspace(db, user.id, input.data.workspaceId);
    const { data: member, error: membershipError } = await db
      .from('workspace_members')
      .select('role')
      .eq('workspace_id', workspaceId)
      .eq('user_id', user.id)
      .maybeSingle();
    if (membershipError || member?.role !== 'admin')
      return errorResponse(new Error('Workspace administrator required.'), 403);
    const appUrl = process.env.APP_URL;
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!appUrl || !supabaseUrl || !anonKey)
      throw new Error('Invitation delivery is not configured.');
    const base = new URL(appUrl);
    if (
      !['https:', 'http:'].includes(base.protocol) ||
      base.username ||
      base.password ||
      base.pathname !== '/' ||
      base.search ||
      base.hash ||
      (base.protocol === 'http:' && !['localhost', '127.0.0.1'].includes(base.hostname))
    )
      throw new Error('APP_URL must be an HTTPS origin, or localhost for development.');
    const token = randomBytes(32).toString('base64url');
    const hash = createHash('sha256').update(token).digest('hex');
    const { data: inviteId, error } = await db.rpc('issue_workspace_invitation', {
      target_workspace: workspaceId,
      recipient_email: input.data.email,
      invite_hash: hash,
    });
    if (error || !inviteId) throw error || new Error('Could not create invitation.');
    const redirect = new URL('/invite', base);
    redirect.searchParams.set('token', token);
    // This independent implicit-flow client cannot replace the administrator's session.
    const mailer = createClient(supabaseUrl, anonKey, {
      auth: {
        flowType: 'implicit',
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    });
    const { error: deliveryError } = await mailer.auth.signInWithOtp({
      email: input.data.email,
      options: { emailRedirectTo: redirect.toString(), shouldCreateUser: true },
    });
    if (deliveryError) {
      await db.rpc('revoke_workspace_invitation', { invite_id: inviteId });
      throw new Error('Could not send the invitation. Check email settings and try again.');
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}
