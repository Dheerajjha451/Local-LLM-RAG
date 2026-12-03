import { z } from 'zod';
import type { Source } from '@/types';
import type { serverClient } from '@/lib/supabase/server';

const sourceSchema = z.object({
  id: z.string().uuid(),
  document_id: z.string().uuid(),
  name: z.string().min(1),
  content: z.string().min(1),
  version: z.number().int().positive(),
  updated_at: z.string().datetime({ offset: true }),
  similarity: z.number().finite(),
});

/** Recheck RLS-visible document and chunk metadata immediately before model use. */
export async function revalidateEvidence(
  db: Awaited<ReturnType<typeof serverClient>>,
  sources: Source[],
  workspaceId: string,
): Promise<Source[]> {
  const parsed = z.array(sourceSchema).safeParse(sources);
  if (!parsed.success) throw new Error('Retrieved source metadata is invalid. Please try again.');
  if (!sources.length) return [];
  const documentIds = [...new Set(sources.map((source) => source.document_id))];
  const chunkIds = [...new Set(sources.map((source) => source.id))];
  // Both queries use the signed-in user’s client and must succeed; no service role or cache.
  const [documents, chunks] = await Promise.all([
    db
      .from('documents')
      .select('id,status,current_version,updated_at')
      .eq('workspace_id', workspaceId)
      .in('id', documentIds),
    db.from('document_chunks').select('id,document_id,version,content').in('id', chunkIds),
  ]);
  if (documents.error || chunks.error || !documents.data || !chunks.data)
    throw new Error('Could not verify document access. Please try again.');
  const docs = new Map(documents.data.map((doc) => [doc.id, doc]));
  const rows = new Map(chunks.data.map((chunk) => [chunk.id, chunk]));
  for (const source of sources) {
    const doc = docs.get(source.document_id);
    const chunk = rows.get(source.id);
    if (
      !doc ||
      doc.status !== 'ready' ||
      doc.current_version !== source.version ||
      Date.parse(doc.updated_at) !== Date.parse(source.updated_at) ||
      !chunk ||
      chunk.document_id !== source.document_id ||
      chunk.version !== source.version ||
      chunk.content !== source.content
    ) {
      throw new Error('Document access or content changed during retrieval. Please ask again.');
    }
  }
  return sources;
}
