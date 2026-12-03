import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chunkText } from '../src/lib/rag/chunk';
test('chunks preserve content and overlap while terminating', () => {
  const input = Array.from({ length: 300 }, (_, i) => `Sentence ${i}.`).join(' ');
  const chunks = chunkText(input, 150, 20);
  assert.ok(chunks.length > 1);
  assert.ok(chunks.every((c) => c.length <= 150));
  assert.ok(chunks[0].includes('Sentence 0'));
  assert.ok(chunks.at(-1)?.includes('Sentence 299'));
});
test('empty content has no chunks', () => assert.deepEqual(chunkText('  \n '), []));
test('default chunks fit the compact local embedding window', () => {
  const chunks = chunkText('word '.repeat(300));
  assert.ok(chunks.length > 1);
  assert.ok(chunks.every((chunk) => chunk.length <= 420));
});
