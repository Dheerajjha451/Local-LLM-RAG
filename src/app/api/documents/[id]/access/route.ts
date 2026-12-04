import { requireWorkspace } from '@/lib/supabase/workspace';
import { documentAccessSchema } from '@/schemas/document.schema';
import { NextResponse } from 'next/server';
import { serverClient } from '@/lib/supabase/server';
import { errorResponse } from '@/lib/errors';
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const db = await serverClient();
    const {
      data: { user },
    } = await db.auth.getUser();
    if (!user) return errorResponse(new Error('Please sign in.'), 401);
    const { userId, workspaceId: requestedWorkspace } = documentAccessSchema.parse(
      await request.json(),
    );
    const workspaceId = await requireWorkspace(db, user.id, requestedWorkspace);
    const { id } = await params;
    const { data: document, error: documentError } = await db
      .from('documents')
      .select('id')
      .eq('id', id)
      .eq('workspace_id', workspaceId)
      .eq('owner_id', user.id)
      .maybeSingle();
    if (documentError || !document)
      return errorResponse(new Error('Document not found in this workspace.'), 404);
    const { error } = await db.from('document_access').insert({ document_id: id, user_id: userId });
    if (error) throw error;
    return NextResponse.json({ ok: true });
  } catch (e) {
    return errorResponse(e, 400);
  }
}
export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const db = await serverClient();
    const {
      data: { user },
    } = await db.auth.getUser();
    if (!user) return errorResponse(new Error('Please sign in.'), 401);
    const { userId, workspaceId: requestedWorkspace } = documentAccessSchema.parse(
      await request.json(),
    );
    const workspaceId = await requireWorkspace(db, user.id, requestedWorkspace);
    const { id } = await params;
    const { data: document, error: documentError } = await db
      .from('documents')
      .select('id')
      .eq('id', id)
      .eq('workspace_id', workspaceId)
      .eq('owner_id', user.id)
      .maybeSingle();
    if (documentError || !document)
      return errorResponse(new Error('Document not found in this workspace.'), 404);
    const { data, error } = await db
      .from('document_access')
      .delete()
      .eq('document_id', id)
      .eq('user_id', userId)
      .select('user_id');
    if (error) throw error;
    if (!data?.length) return errorResponse(new Error('Grant not found or access denied.'), 404);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return errorResponse(e, 400);
  }
}
