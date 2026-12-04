import { test } from 'node:test';
import assert from 'node:assert/strict';
import { documentChunks, searchSimulation } from '../src/lib/simulation/search';
import type { LabDocument } from '../src/types/simulation';
const document: LabDocument = {
  id: 'policy',
  name: 'Policy',
  text: 'Refund requests are accepted within thirty days.',
  shared: false,
  phase: 2,
};
test('retrieval only returns indexed, permitted source chunks', () => {
  assert.equal(searchSimulation([{ ...document, phase: 1 }], 'refund', 'owner').length, 0);
  assert.equal(searchSimulation([document], 'refund', 'visitor').length, 0);
  const results = searchSimulation([document], 'refund', 'owner');
  assert.equal(results[0].id, documentChunks(document)[0].id);
  assert.equal(results[0].content, document.text);
  assert.equal(searchSimulation([{ ...document, shared: true }], 'refund', 'visitor').length, 1);
  assert.equal(searchSimulation([], 'refund', 'owner').length, 0);
  assert.equal(searchSimulation([document], 'astronomy', 'owner').length, 0);
  assert.equal(searchSimulation([document], '', 'owner').length, 0);
});

test('every default sample produces multiple chunks and a relevant searchable excerpt', async () => {
  const { examples } = await import('../src/constants/simulation');
  for (const [index, sample] of examples.entries()) {
    const item: LabDocument = {
      id: `sample-${index}`,
      name: sample.name,
      text: sample.text,
      shared: false,
      phase: 2,
    };
    assert.ok(documentChunks(item).length > 1, sample.name);
    assert.ok(searchSimulation([item], sample.question, 'owner').length > 0, sample.name);
  }
});
