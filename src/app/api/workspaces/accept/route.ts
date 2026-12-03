import { createHash } from 'node:crypto';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { serverClient } from '@/lib/supabase/server';
import { errorResponse } from '@/lib/errors';
const schema = z.object({ token: z.string().regex(/^[A-Za-z0-9_-]{43}$/) });
export async function POST(request: Request) {
  try {
    const db = await serverClient();
    const {
      data: { user },
    } = await db.auth.getUser();
    if (!user) return errorResponse(new Error('Sign in with the invited email address.'), 401);
    const parsed = schema.safeParse(await request.json());
    if (!parsed.success) return errorResponse(new Error('Invalid invitation.'), 400);
    const hash = createHash('sha256').update(parsed.data.token).digest('hex');
    const { data, error } = await db.rpc('accept_workspace_invitation', { invite_hash: hash });
    if (error || !data)
      return errorResponse(
        new Error('This invitation is invalid, expired, or belongs to another account.'),
        403,
      );
    return NextResponse.json({ workspaceId: data });
  } catch (error) {
    return errorResponse(error);
  }
}
