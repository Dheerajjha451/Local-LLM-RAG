import { test } from 'node:test';
import assert from 'node:assert/strict';
import { revalidateEvidence } from '../src/lib/rag/evidence';
import type { serverClient } from '../src/lib/supabase/server';
const workspaceId = '30000000-0000-4000-8000-000000000003';
const source = {
  id: '10000000-0000-4000-8000-000000000001',
  document_id: '20000000-0000-4000-8000-000000000002',
  name: 'Notes',
  content: 'Evidence',
  version: 2,
  updated_at: '2026-01-01T00:00:00+00:00',
  similarity: 0.8,
};
const document = {
  id: source.document_id,
  status: 'ready',
  current_version: 2,
  updated_at: '2026-01-01T00:00:00Z',
};
const chunk = {
  id: source.id,
  document_id: source.document_id,
  version: 2,
  content: source.content,
};
function database(
  docs: unknown[],
  chunks: unknown[],
  fail = false,
): Awaited<ReturnType<typeof serverClient>> {
  return {
    from(table: string) {
      return {
        select() {
          return {
            eq() {
              return this;
            },
            async in() {
              return {
                data: table === 'documents' ? docs : chunks,
                error: fail ? new Error('failed') : null,
              };
            },
          };
        },
      };
    },
  } as unknown as Awaited<ReturnType<typeof serverClient>>;
}
test('revalidates only accessible, current and unchanged evidence before model use', async () => {
  assert.deepEqual(
    await revalidateEvidence(database([document], [chunk]), [source], workspaceId),
    [source],
    workspaceId,
  );
  await assert.rejects(revalidateEvidence(database([], [chunk]), [source], workspaceId), /changed/);
  await assert.rejects(
    revalidateEvidence(
      database([{ ...document, current_version: 3 }], [chunk]),
      [source],
      workspaceId,
    ),
    /changed/,
  );
  await assert.rejects(
    revalidateEvidence(
      database([document], [{ ...chunk, content: 'changed' }]),
      [source],
      workspaceId,
    ),
    /changed/,
  );
  await assert.rejects(
    revalidateEvidence(database([document], [chunk], true), [source], workspaceId),
    /verify/,
  );
  await assert.rejects(
    revalidateEvidence(database([document], [chunk]), [{ ...source, id: 'invalid' }], workspaceId),
    /metadata/,
  );
});
