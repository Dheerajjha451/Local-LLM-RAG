import { createHash } from 'node:crypto';
import { File } from 'node:buffer';
import type { SupabaseClient } from '@supabase/supabase-js';
import { z } from 'zod';
import { extractText } from '../rag/extract';
import { sanitizeText } from '../rag/text';
import { chunkText } from '../rag/chunk';
import { classifyDocument } from '../rag/topic';
import { describeIngestionFailure, type IngestionStage } from './diagnostics';

export const jobSchema = z
  .object({
    id: z.string().uuid(),
    document_id: z.string().uuid(),
    workspace_id: z.string().uuid(),
    owner_id: z.string().uuid(),
    version: z.number().int().positive(),
    filename: z.string().min(1).max(1000),
    content_hash: z.string().regex(/^[0-9a-f]{64}$/),
    content_type: z.string().max(200),
    object_path: z.string().min(1),
    lease_token: z.string().uuid(),
  })
  .refine(
    (job) => job.object_path.startsWith(`${job.workspace_id}/${job.owner_id}/`),
    'Invalid staged file path',
  );

export type Job = {
  id: string;
  document_id: string;
  workspace_id: string;
  owner_id: string;
  version: number;
  filename: string;
  content_hash: string;
  content_type: string;
  object_path: string;
  lease_token: string;
};
class PermanentIngestionError extends Error {}

export async function cleanupObjects(db: SupabaseClient) {
  const bucket = db.storage.from('ingestion-staging');
  const { data, error } = await db
    .from('ingestion_jobs')
    .select('id,object_path')
    .in('status', ['ready', 'failed'])
    .is('storage_removed_at', null)
    .limit(25);
  if (error) throw error;
  for (const job of data || []) {
    const removed = await bucket.remove([job.object_path]);
    if (!removed.error)
      await db
        .from('ingestion_jobs')
        .update({ storage_removed_at: new Date().toISOString() })
        .eq('id', job.id)
        .in('status', ['ready', 'failed']);
  }
}

export async function processJob(
  db: SupabaseClient,
  job: Job,
  dependencies?: { extract?: typeof extractText; embed?: (texts: string[]) => Promise<number[][]> },
) {
  const bucket = db.storage.from('ingestion-staging');
  let lostLease = false;
  let beatInProgress: Promise<void> | null = null;
  const beat = async () => {
    const { data, error } = await db.rpc('heartbeat_ingestion_job', {
      target_job: job.id,
      token: job.lease_token,
    });
    if (error || data !== true) {
      lostLease = true;
      throw new Error('Ingestion lease or workspace access lost.');
    }
  };
  const timer = setInterval(() => {
    if (!beatInProgress)
      beatInProgress = beat()
        .catch(() => {
          lostLease = true;
        })
        .finally(() => {
          beatInProgress = null;
        });
  }, 30_000);
  async function ensureLease() {
    if (beatInProgress) await beatInProgress;
    if (lostLease) throw new Error('Ingestion lease or workspace access lost.');
    await beat();
  }
  let publicationAttempted = false;
  let stage: IngestionStage = 'lease';
  try {
    await ensureLease();
    stage = 'download';
    const { data: blob, error } = await bucket.download(job.object_path);
    if (error || !blob) throw new Error('Could not read staged upload.');
    const bytes = Buffer.from(await blob.arrayBuffer());
    if (createHash('sha256').update(bytes).digest('hex') !== job.content_hash)
      throw new PermanentIngestionError('File hash does not match the queued upload.');
    const file = new File([Uint8Array.from(bytes)], job.filename, { type: job.content_type });
    stage = 'extract';
    let extracted: string;
    try {
      extracted = await (dependencies?.extract || extractText)(file as unknown as globalThis.File);
    } catch (error) {
      if (error instanceof Error && /Unsupported file type|No selectable text/.test(error.message))
        throw new PermanentIngestionError('Unsupported or unreadable file.');
      throw error;
    }
    stage = 'chunk';
    const chunks = chunkText(sanitizeText(extracted));
    if (!chunks.length) throw new PermanentIngestionError('No text could be extracted.');
    // Load after worker configuration: Ollama reads its host at module initialization.
    const embedMany = dependencies?.embed || (await import('../rag/models')).embedMany;
    for (let offset = 0; offset < chunks.length; offset += 16) {
      await ensureLease();
      const batch = chunks.slice(offset, offset + 16);
      stage = 'embed';
      const vectors = await embedMany(batch);
      await ensureLease();
      const rows = batch.map((content, index) => ({
        chunk_index: offset + index,
        content,
        embedding: JSON.stringify(vectors[index]),
      }));
      stage = 'stage';
      const { error: insertError } = await db.rpc('stage_ingestion_chunks', {
        target_job: job.id,
        token: job.lease_token,
        rows,
      });
      if (insertError) throw insertError;
    }
    clearInterval(timer);
    await ensureLease();
    stage = 'taxonomy';
    const { error: topicError } = await db.rpc('set_ingestion_topics', {
      target_job: job.id,
      token: job.lease_token,
      topics: classifyDocument(extracted),
    });
    if (topicError) throw topicError;
    publicationAttempted = true;
    stage = 'publish';
    const { error: publishError } = await db.rpc('finish_ingestion_job', {
      target_job: job.id,
      token: job.lease_token,
      expected_chunks: chunks.length,
    });
    if (publishError) throw publishError;
    console.info(`Ingestion job ${job.id} completed.`);
    return 'ready' as const;
  } catch (error) {
    clearInterval(timer);
    // A failed RPC response can be ambiguous: inspect the committed state before retrying.
    if (publicationAttempted) {
      const { data: state, error: stateError } = await db
        .from('ingestion_jobs')
        .select('status')
        .eq('id', job.id)
        .maybeSingle();
      if (stateError || !state) {
        console.warn(
          `Could not confirm ingestion job ${job.id}; lease recovery will retry if needed.`,
        );
        return 'failed' as const;
      }
      if (state.status === 'ready') return 'ready' as const;
    }
    if (!lostLease) {
      const { error: failError } = await db.rpc('fail_ingestion_job', {
        target_job: job.id,
        token: job.lease_token,
        retryable: !(error instanceof PermanentIngestionError),
      });
      if (failError)
        console.warn(
          `Could not record failure for ingestion job ${job.id}; lease recovery will retry.`,
        );
    }
    console.warn(
      `Ingestion job ${job.id} did not complete. ${describeIngestionFailure(lostLease ? 'lease' : stage, error)}`,
    );
    return 'failed' as const;
  } finally {
    clearInterval(timer);
    if (beatInProgress) await beatInProgress;
  }
}
