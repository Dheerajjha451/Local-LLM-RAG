import { test } from 'node:test';
import assert from 'node:assert/strict';
import { orderByRerankerScores } from '../src/lib/rag/rerank';
import type { Source } from '../src/types';
const source = (id: string): Source => ({
  id,
  document_id: id,
  name: id,
  content: id,
  similarity: 0.5,
  version: 1,
  updated_at: '2026-01-01T00:00:00Z',
});
test('cross-encoder ordering preserves metadata and stable ties', () => {
  const sources = [source('a'), source('b'), source('c')];
  assert.deepEqual(
    orderByRerankerScores(sources, [0.2, 0.7, 0.7]).map((s) => s.id),
    ['b', 'c', 'a'],
  );
  assert.throws(() => orderByRerankerScores(sources, [0.1]), /invalid/);
  assert.throws(() => orderByRerankerScores(sources, [0.1, NaN, 0.2]), /invalid/);
});
