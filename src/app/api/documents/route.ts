import { createHash } from 'crypto';
import { NextResponse } from 'next/server';
import { serverClient } from '@/lib/supabase/server';
import { extractText } from '@/lib/rag/extract';
import { chunkText } from '@/lib/rag/chunk';
import { sanitizeText } from '@/lib/rag/text';
import { embedMany } from '@/lib/rag/models';
import { errorResponse } from '@/lib/errors';
import { MAX_FILE_BYTES } from '@/constants';
export const runtime = 'nodejs';
export const maxDuration = 300;
export async function GET() {
  try {
    const db = await serverClient();
    const {
      data: { user },
    } = await db.auth.getUser();
    if (!user) return errorResponse(new Error('Please sign in.'), 401);
    const { data, error } = await db
      .from('documents')
      .select('id,name,status,error,chunk_count,created_at,updated_at,current_version,owner_id')
      .order('created_at', { ascending: false });
    if (error) throw error;
    return NextResponse.json({ documents: data, userId: user.id, email: user.email ?? null });
  } catch (e) {
    return errorResponse(e);
  }
}
export async function POST(request: Request) {
  let documentId: string | undefined;
  let version = 1;
  let updating = false;
  let publishing = false;
  const db = await serverClient();
  try {
    const {
      data: { user },
    } = await db.auth.getUser();
    if (!user) return errorResponse(new Error('Please sign in.'), 401);
    const form = await request.formData();
    const file = form.get('file');
    if (!(file instanceof File) || !file.size || file.size > MAX_FILE_BYTES)
      return errorResponse(new Error('Choose a file smaller than 10 MB.'), 400);
    const name = sanitizeText(file.name).trim();
    if (!name) return errorResponse(new Error('The document needs a valid filename.'), 400);
    const bytes = Buffer.from(await file.arrayBuffer());
    const hash = createHash('sha256').update(bytes).digest('hex');
    const target = form.get('documentId');
    if (
      target !== null &&
      (typeof target !== 'string' ||
        !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(target))
    )
      return errorResponse(new Error('Invalid document ID.'), 400);
    if (typeof target === 'string') {
      const { data, error } = await db.rpc('begin_document_version', {
        doc_id: target,
        new_hash: hash,
        new_filename: name,
      });
      if (error) {
        if (error.code === 'P0001') return errorResponse(new Error(error.message), 409);
        throw error;
      }
      const allocation = data?.[0];
      if (!allocation) throw new Error('Could not start the document update.');
      if (allocation.duplicate)
        return NextResponse.json({
          document: { id: target, current_version: allocation.version, status: 'ready' },
          duplicate: true,
        });
      documentId = target;
      version = allocation.version;
      updating = true;
    } else {
      let { data: created, error: insertError } = await db
        .from('documents')
        .insert({ owner_id: user.id, name, content_hash: hash })
        .select('id')
        .single();
      if (insertError) {
        if (insertError.code === '23505') {
          const { data: existing } = await db
            .from('documents')
            .select('id,name,status,error')
            .eq('owner_id', user.id)
            .eq('content_hash', hash)
            .single();
          if (existing?.status === 'failed') {
            const { error: deleteError } = await db
              .from('documents')
              .delete()
              .eq('id', existing.id)
              .eq('owner_id', user.id);
            if (deleteError) throw deleteError;
            const retry = await db
              .from('documents')
              .insert({ owner_id: user.id, name, content_hash: hash })
              .select('id')
              .single();
            created = retry.data;
            insertError = retry.error;
            if (insertError || !created)
              throw insertError || new Error('Could not retry the failed source.');
          } else {
            return NextResponse.json({ document: existing, duplicate: true });
          }
        }
        if (insertError) throw insertError;
      }
      if (!created) throw new Error('Could not create the source record.');
      documentId = created.id;
      const initialVersion = await db.from('document_versions').insert({
        document_id: documentId,
        version: 1,
        content_hash: hash,
        filename: name,
        status: 'processing',
      });
      if (initialVersion.error) throw initialVersion.error;
    }
    const text = sanitizeText(await extractText(file));
    const chunks = chunkText(text);
    if (!chunks.length) throw new Error('No text could be extracted from this file.');
    const batchSize = 16;
    for (let i = 0; i < chunks.length; i += batchSize) {
      const batch = chunks.slice(i, i + batchSize);
      const vectors = await embedMany(batch);
      const rows = batch.map((content, index) => ({
        document_id: documentId,
        chunk_index: i + index,
        version,
        content,
        embedding: JSON.stringify(vectors[index]),
      }));
      const { error } = await db.from('document_chunks').insert(rows);
      if (error) throw error;
    }
    if (updating) {
      publishing = true;
      const { error } = await db.rpc('complete_document_version', {
        doc_id: documentId,
        new_version: version,
        expected_chunks: chunks.length,
      });
      if (error) throw error;
    } else {
      const { error: versionError } = await db
        .from('document_versions')
        .update({
          status: 'ready',
          chunk_count: chunks.length,
          completed_at: new Date().toISOString(),
        })
        .eq('document_id', documentId)
        .eq('version', version);
      if (versionError) throw versionError;
      const { error } = await db
        .from('documents')
        .update({
          status: 'ready',
          chunk_count: chunks.length,
          updated_at: new Date().toISOString(),
        })
        .eq('id', documentId);
      if (error) throw error;
    }
    return NextResponse.json({
      document: {
        id: documentId,
        name,
        current_version: version,
        status: 'ready',
        chunk_count: chunks.length,
      },
      duplicate: false,
      updated: updating,
    });
  } catch (e) {
    if (documentId) {
      // A network failure after publication can leave the commit outcome unknown.
      // Never delete chunks that may already be the live version.
      if (updating && publishing) {
        const { data: current, error: lookupError } = await db
          .from('documents')
          .select('current_version')
          .eq('id', documentId)
          .single();
        if (lookupError || !current || current.current_version === version)
          return errorResponse(
            new Error(
              'Could not confirm whether the update completed. Refresh the document list before retrying.',
            ),
          );
      }
      await db
        .from('document_chunks')
        .delete()
        .eq('document_id', documentId)
        .eq('version', version);
      await db
        .from('document_versions')
        .update({ status: 'failed' })
        .eq('document_id', documentId)
        .eq('version', version);
      if (!updating)
        await db
          .from('documents')
          .update({ status: 'failed', error: e instanceof Error ? e.message : 'Ingestion failed' })
          .eq('id', documentId);
    }
    return errorResponse(e);
  }
}
export async function DELETE(request: Request) {
  try {
    const db = await serverClient();
    const {
      data: { user },
    } = await db.auth.getUser();
    if (!user) return errorResponse(new Error('Please sign in.'), 401);
    const id = new URL(request.url).searchParams.get('id');
    if (!id) return errorResponse(new Error('Document ID is required.'), 400);
    const { data, error } = await db
      .from('documents')
      .delete()
      .eq('id', id)
      .eq('owner_id', user.id)
      .select('id');
    if (error) throw error;
    if (!data?.length) return errorResponse(new Error('Document not found or access denied.'), 404);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}
