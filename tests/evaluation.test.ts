import { test } from 'node:test';
import assert from 'node:assert/strict';
import { retrievalMetrics } from '../src/lib/rag/evaluation';
test('calculates retrieval metrics without double-counting duplicate evidence', () => {
  const m = retrievalMetrics(['wrong', 'good', 'good', 'also'], ['good', 'also', 'missing'], 3);
  assert.equal(m.precisionAtK, 1 / 3);
  assert.equal(m.recallAtK, 1 / 3);
  assert.equal(m.reciprocalRank, 0.5);
  assert.equal(m.hitRateAtK, 1);
  assert.ok(m.ndcgAtK! > 0 && m.ndcgAtK! < 1);
  const none = retrievalMetrics([], [], 5);
  assert.equal(none.recallAtK, null);
  assert.equal(none.ndcgAtK, null);
  assert.equal(none.precisionAtK, 0);
  assert.equal(none.reciprocalRank, null);
  assert.equal(none.hitRateAtK, null);
  assert.throws(() => retrievalMetrics([], [], 0), RangeError);
});
