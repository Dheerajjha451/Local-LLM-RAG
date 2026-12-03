import { NextResponse } from 'next/server';
import { z } from 'zod';
import { serverClient } from '@/lib/supabase/server';
import { requireWorkspace } from '@/lib/supabase/workspace';
import { errorResponse } from '@/lib/errors';

export async function GET(request: Request) {
  try {
    const db = await serverClient();
    const {
      data: { user },
    } = await db.auth.getUser();
    if (!user) return errorResponse(new Error('Please sign in.'), 401);
    const workspaceId = await requireWorkspace(
      db,
      user.id,
      new URL(request.url).searchParams.get('workspaceId'),
    );
    const { data, error } = await db.rpc('list_workspace_members', {
      target_workspace: workspaceId,
    });
    if (error)
      return errorResponse(new Error('Only workspace administrators can view members.'), 403);
    return NextResponse.json({ members: data || [], currentUserId: user.id });
  } catch (error) {
    return errorResponse(error);
  }
}
export async function DELETE(request: Request) {
  try {
    const db = await serverClient();
    const {
      data: { user },
    } = await db.auth.getUser();
    if (!user) return errorResponse(new Error('Please sign in.'), 401);
    const parsed = z
      .object({ workspaceId: z.string().uuid(), userId: z.string().uuid() })
      .safeParse(await request.json());
    if (!parsed.success) return errorResponse(new Error('Invalid member or workspace.'), 400);
    const workspaceId = await requireWorkspace(db, user.id, parsed.data.workspaceId);
    const { error } = await db.rpc('remove_workspace_member', {
      target_workspace: workspaceId,
      target_user: parsed.data.userId,
    });
    if (error)
      return errorResponse(
        new Error(
          'Could not remove this member. The workspace creator and current administrator cannot be removed.',
        ),
        403,
      );
    return NextResponse.json({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}
