import { z } from 'zod';
import { NextResponse } from 'next/server';
import { serverClient } from '@/lib/supabase/server';
import { errorResponse } from '@/lib/errors';

export async function GET() {
  try {
    const db = await serverClient();
    const {
      data: { user },
      error: authError,
    } = await db.auth.getUser();
    if (authError || !user) return errorResponse(new Error('Please sign in.'), 401);
    const { error: workspaceError } = await db.rpc('ensure_personal_workspace');
    if (workspaceError) throw workspaceError;
    const { data, error } = await db
      .from('workspace_members')
      .select('workspace_id,role,workspaces(id,name)')
      .eq('user_id', user.id);
    if (error) throw error;
    const workspaces = (data || []).flatMap((item) => {
      const workspace = Array.isArray(item.workspaces) ? item.workspaces[0] : item.workspaces;
      return workspace && typeof workspace === 'object' && 'id' in workspace && 'name' in workspace
        ? [{ id: workspace.id, name: workspace.name, role: item.role }]
        : [];
    });
    return NextResponse.json({ workspaces });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const db = await serverClient();
    const {
      data: { user },
      error: authError,
    } = await db.auth.getUser();
    if (authError || !user) return errorResponse(new Error('Please sign in.'), 401);
    const parsed = z
      .object({ name: z.string().trim().min(1).max(100) })
      .safeParse(await request.json());
    if (!parsed.success)
      return errorResponse(new Error('Enter a workspace name of up to 100 characters.'), 400);
    const { data, error } = await db.rpc('create_workspace', { workspace_name: parsed.data.name });
    if (error || !data) throw error || new Error('Could not create workspace.');
    return NextResponse.json({ workspaceId: data }, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
