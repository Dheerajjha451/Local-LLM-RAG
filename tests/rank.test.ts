import { test } from 'node:test';
import assert from 'node:assert/strict';
import { deduplicateSources, fuseSources } from '../src/lib/rag/rank';
import type { Source } from '../src/types';
const source = (id: string): Source => ({
  id,
  document_id: `doc-${id}`,
  name: id,
  content: id,
  similarity: 0.5,
  version: 1,
  updated_at: '2026-01-01T00:00:00Z',
});
test('fuses vector and keyword rankings, deduplicates and keeps source metadata', () => {
  const a = source('a'),
    b = source('b'),
    c = source('c');
  const ranked = fuseSources([
    [a, b],
    [c, b, b],
  ]);
  assert.deepEqual(
    ranked.map((item) => item.id),
    ['b', 'a', 'c'],
  );
  assert.equal(ranked[0].document_id, 'doc-b');
  assert.deepEqual(
    fuseSources([[a, a]]).map((item) => item.id),
    ['a'],
  );
  assert.deepEqual(fuseSources([[], []]), []);
  assert.equal(fuseSources([[a, b]], 1).length, 1);
});

test('removes repeated passages within one version without losing distinct evidence', () => {
  const a = {
    ...source('a'),
    document_id: 'resume',
    content: 'Built a search platform.\nWorked on ranking.',
  };
  const duplicate = { ...a, id: 'b', content: 'Built a search platform. Worked on ranking.' };
  const additional = {
    ...a,
    id: 'c',
    content: 'Built a search platform. Worked on ranking and auditing.',
  };
  const otherVersion = { ...a, id: 'd', version: 2 };
  const otherDocument = { ...a, id: 'e', document_id: 'second-resume' };
  assert.deepEqual(
    deduplicateSources([a, duplicate, additional, otherVersion, otherDocument]).map(
      (item) => item.id,
    ),
    ['a', 'c', 'd', 'e'],
  );
});
