import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decodeText, sanitizeText } from '../src/lib/rag/text';
import { chunkText } from '../src/lib/rag/chunk';

test('removes nulls before chunking while preserving Unicode and ordinary text', () => {
  const cleaned = sanitizeText('Hello\u0000 résumé 👩‍💻\nworld\u0000');
  assert.equal(cleaned, 'Hello résumé 👩‍💻\nworld');
  assert.equal(
    chunkText(cleaned).some((chunk) => chunk.includes('\u0000')),
    false,
  );
  assert.deepEqual(chunkText(sanitizeText('\u0000\u0000')), []);
  assert.equal(sanitizeText('literal \\u0000'), 'literal \\u0000');
});

test('decodes UTF-8 and BOM-marked UTF-16 without corrupting text', () => {
  assert.equal(decodeText(Buffer.from('Hello café', 'utf8')), 'Hello café');
  const utf16le = Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from('Hello café', 'utf16le')]);
  assert.equal(decodeText(utf16le), 'Hello café');
  assert.equal(decodeText(Buffer.from([0xfe, 0xff, 0, 72, 0, 105])), 'Hi');
});
