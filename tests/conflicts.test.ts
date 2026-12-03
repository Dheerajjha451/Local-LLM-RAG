import { test } from 'node:test';
import assert from 'node:assert/strict';
import { detectConflicts, relevantConflictPairs } from '../src/lib/rag/conflicts';
import type { Source } from '../src/types';

const source = (id: string, content: string): Source => ({
  id,
  document_id: id,
  name: id,
  content,
  similarity: 1,
  version: 1,
  updated_at: '2025-01-01',
});
const sources = [
  source('a', 'The refund takes five business days.'),
  source('b', 'The refund takes twenty business days.'),
];
test('reports candidate disagreement and retains source references', async () => {
  const result = await detectConflicts(sources, undefined, async (pairs) =>
    pairs.map(() => [0.98, 0.01, 0.01]),
  );
  assert.equal(result.status, 'possible-conflict');
  assert.deepEqual(
    result.pairs.map(({ first, second }) => [first, second]),
    [[1, 2]],
  );
});
test('does not assert agreement when assessment fails or evidence is missing', async () => {
  assert.equal((await detectConflicts(sources.slice(0, 1))).status, 'not-enough-sources');
  assert.equal(
    (
      await detectConflicts(sources, undefined, async () => {
        throw new Error('unavailable');
      })
    ).status,
    'unavailable',
  );
  assert.equal(
    (await detectConflicts(sources, undefined, async (pairs) => pairs.map(() => [0.1, 0.1, 0.8])))
      .status,
    'no-conflict-detected',
  );
});

test('does not send unrelated conflict candidates as question hints', () => {
  const pair = {
    first: 1,
    second: 2,
    firstText: 'The refund takes five days.',
    secondText: 'The refund takes ten days.',
  };
  assert.deepEqual(relevantConflictPairs('Which college did she attend?', [pair]), []);
  assert.equal(relevantConflictPairs('How long does the refund take?', [pair]).length, 1);
});
