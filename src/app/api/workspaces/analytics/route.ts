import { NextResponse } from 'next/server';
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
    const [questions, documents] = await Promise.all([
      db.rpc('workspace_question_analytics', { target_workspace: workspaceId }),
      db.rpc('workspace_document_taxonomy', { target_workspace: workspaceId }),
    ]);
    if (questions.error || documents.error)
      return errorResponse(
        new Error('Analytics unavailable or administrator access required.'),
        403,
      );
    return NextResponse.json(
      {
        questions: questions.data || [],
        documents: documents.data || [],
        langsmithConfigured:
          process.env.CONTEXT_LANGSMITH_ENABLED === 'true' &&
          Boolean(process.env.LANGSMITH_API_KEY),
      },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return errorResponse(error);
  }
}
