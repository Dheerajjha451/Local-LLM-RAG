import { test } from 'node:test';
import assert from 'node:assert/strict';
import { citationWarning } from '../src/lib/rag/citations';
test('flags missing and out-of-range numbered citations without claiming factual verification', () => {
  assert.match(citationWarning('A claim.', 2)!, /No numbered citation/);
  assert.match(citationWarning('A claim [3].', 2)!, /do not match/);
  assert.match(citationWarning('A claim [0].', 2)!, /do not match/);
  assert.equal(citationWarning('A claim [1] and another [2].', 2), null);
  assert.equal(citationWarning('Hello!', 0), null);
});
