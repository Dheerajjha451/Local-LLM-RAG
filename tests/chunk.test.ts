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
test('default overlap is about 15% of the actual preceding chunk, including early boundaries', () => {
  const input = ('a'.repeat(230) + '. ' + 'b'.repeat(500) + '. ').repeat(3);
  const chunks = chunkText(input);
  for (let i = 0; i < chunks.length - 1; i++) {
    const expected = Math.round(chunks[i].length * 0.15);
    assert.equal(chunks[i].slice(-expected), chunks[i + 1].slice(0, expected));
    assert.ok(expected / chunks[i].length >= 0.1 && expected / chunks[i].length <= 0.2);
  }
});
test('does not split surrogate pairs and validates chunk options', () => {
  const chunks = chunkText('x'.repeat(419) + '😀' + 'y'.repeat(500));
  assert.ok(
    chunks.every((chunk) => !/[\uD800-\uDBFF]$/.test(chunk) && !/^[\uDC00-\uDFFF]/.test(chunk)),
  );
  assert.ok(chunks.some((chunk) => chunk.includes('😀')));
  assert.throws(() => chunkText('text', 1), RangeError);
  assert.throws(() => chunkText('text', 10, 10), RangeError);
});
