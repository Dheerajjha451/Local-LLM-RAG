import { createHash, randomUUID } from 'node:crypto';
import { NextResponse } from 'next/server';
import { serverClient } from '@/lib/supabase/server';
import { requireWorkspace } from '@/lib/supabase/workspace';
import { sanitizeText } from '@/lib/rag/text';
import { errorResponse } from '@/lib/errors';
import { MAX_FILE_BYTES } from '@/constants';
export const runtime = 'nodejs';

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
    const [documents, jobs] = await Promise.all([
      db
        .from('documents')
        .select('id,name,status,error,chunk_count,created_at,updated_at,current_version,owner_id')
        .eq('workspace_id', workspaceId)
        .order('created_at', { ascending: false }),
      db
        .from('ingestion_jobs')
        .select('document_id,status,error,created_at')
        .eq('workspace_id', workspaceId)
        .eq('owner_id', user.id)
        .order('created_at', { ascending: false }),
    ]);
    if (documents.error) throw documents.error;
    if (jobs.error) throw jobs.error;
    const latest = new Map<string, { status: string; error: string | null }>();
    for (const job of jobs.data || [])
      if (!latest.has(job.document_id))
        latest.set(job.document_id, { status: job.status, error: job.error });
    return NextResponse.json({
      documents: (documents.data || []).map((document) => ({
        ...document,
        ingestion: latest.get(document.id) || null,
      })),
      userId: user.id,
      email: user.email ?? null,
    });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: Request) {
  const db = await serverClient();
  let objectPath: string | undefined;
  let enqueueSent = false;
  try {
    const {
      data: { user },
    } = await db.auth.getUser();
    if (!user) return errorResponse(new Error('Please sign in.'), 401);
    const form = await request.formData();
    const workspaceId = await requireWorkspace(db, user.id, form.get('workspaceId'));
    const file = form.get('file');
    if (!(file instanceof File) || !file.size || file.size > MAX_FILE_BYTES)
      return errorResponse(new Error('Choose a file smaller than 10 MB.'), 400);
    const name = sanitizeText(file.name).trim();
    if (!name || name.length > 1000)
      return errorResponse(new Error('The document needs a valid filename.'), 400);
    const target = form.get('documentId');
    if (
      target !== null &&
      (typeof target !== 'string' ||
        !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(target))
    )
      return errorResponse(new Error('Invalid document ID.'), 400);
    if (typeof target === 'string') {
      const { data, error } = await db
        .from('documents')
        .select('id')
        .eq('id', target)
        .eq('workspace_id', workspaceId)
        .eq('owner_id', user.id)
        .maybeSingle();
      if (error || !data)
        return errorResponse(new Error('Document not found in this workspace.'), 404);
    }
    const bytes = Buffer.from(await file.arrayBuffer());
    const hash = createHash('sha256').update(bytes).digest('hex');
    objectPath = `${workspaceId}/${user.id}/${randomUUID()}`;
    const { error: uploadError } = await db.storage
      .from('ingestion-staging')
      .upload(objectPath, bytes, {
        contentType: file.type || 'application/octet-stream',
        upsert: false,
      });
    if (uploadError) throw uploadError;
    // If the enqueue request's outcome is unknown, do not delete its object: a committed job may need it.
    enqueueSent = true;
    const { data, error } = await db.rpc('enqueue_ingestion', {
      target_workspace: workspaceId,
      filename: name,
      file_hash: hash,
      object_path: objectPath,
      file_type: file.type || 'application/octet-stream',
      target_document: target || null,
    });
    if (error) {
      if (error.code === 'P0001' || error.code === '23505' || error.code === '42501') {
        await db.storage.from('ingestion-staging').remove([objectPath]);
        objectPath = undefined;
      }
      if (error.code === 'P0001') return errorResponse(new Error(error.message), 409);
      throw error;
    }
    const result = data?.[0];
    if (!result)
      throw new Error('Could not confirm the ingestion request. Refresh before retrying.');
    if (result.duplicate) await db.storage.from('ingestion-staging').remove([objectPath]);
    objectPath = undefined;
    return NextResponse.json(
      {
        document: {
          id: result.document_id,
          current_version: result.version,
          status: result.job_status,
        },
        jobId: result.job_id,
        duplicate: result.duplicate,
        updated: Boolean(target),
      },
      { status: result.duplicate ? 200 : 202 },
    );
  } catch (error) {
    if (objectPath && !enqueueSent) await db.storage.from('ingestion-staging').remove([objectPath]);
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
    const params = new URL(request.url).searchParams;
    const workspaceId = await requireWorkspace(db, user.id, params.get('workspaceId'));
    const id = params.get('id');
    if (!id) return errorResponse(new Error('Document ID is required.'), 400);
    const { data: pending, error: jobError } = await db
      .from('ingestion_jobs')
      .select('id')
      .eq('document_id', id)
      .or('status.in.(queued,processing),storage_removed_at.is.null')
      .limit(1);
    if (jobError) throw jobError;
    if (pending?.length)
      return errorResponse(
        new Error(
          'Wait for the worker to finish processing and remove the staged upload before deleting this document.',
        ),
        409,
      );
    const { data, error } = await db
      .from('documents')
      .delete()
      .eq('id', id)
      .eq('workspace_id', workspaceId)
      .eq('owner_id', user.id)
      .select('id');
    if (error) throw error;
    if (!data?.length) return errorResponse(new Error('Document not found or access denied.'), 404);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}
