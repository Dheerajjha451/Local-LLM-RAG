import { test } from 'node:test';
import assert from 'node:assert/strict';
import { extractCitationClaims, verifyCitations } from '../src/lib/rag/citation-verification';
import type { Source } from '../src/types';
const sources: Source[] = [
  {
    id: 'a',
    document_id: 'd',
    name: 'Source',
    content: 'Alice worked for five years.',
    similarity: 0.8,
    version: 1,
    updated_at: '2026-01-01T00:00:00Z',
  },
];
test('associates citations after punctuation and flags missing or invalid references', () => {
  const claims = extractCitationClaims(
    'Alice worked five years. [1] Her location is unknown. A claim [9].',
    1,
  );
  assert.deepEqual(
    claims.map((claim) => claim.status),
    ['not-checked', 'uncited', 'invalid-citation'],
  );
  assert.deepEqual(claims[0].citations, [1]);
});
test('assesses cited sentence/source pairs and preserves uncertainty', async () => {
  const report = await verifyCitations(
    'Alice worked five years [1]. Alice lived on Mars [1]. An uncited fact.',
    sources,
    undefined,
    async () => [0.95, 0.1],
  );
  assert.deepEqual(
    report.claims.map((claim) => claim.status),
    ['appears-supported', 'needs-review', 'uncited'],
  );
  assert.equal(report.status, 'complete');
});
test('reports unavailable checks and bounded coverage instead of inventing support', async () => {
  const unavailable = await verifyCitations('A claim [1].', sources, undefined, async () => {
    throw new Error('offline');
  });
  assert.equal(unavailable.status, 'unavailable');
  assert.equal(unavailable.claims[0].status, 'not-checked');
  const long = await verifyCitations(
    Array.from({ length: 22 }, (_, i) => `Fact ${i} [1].`).join(' '),
    sources,
    undefined,
    async (pairs) => pairs.map(() => 0.9),
  );
  assert.equal(long.truncated, true);
  assert.equal(long.status, 'partial');
  assert.equal(long.claims.length, 20);
});

test('ignores Markdown list numbering and introductory headings', () => {
  const claims = extractCitationClaims(
    'Features include:\n\n1. **Tumor Classification**: Analyze tumor scans. [1]\n2. **Support**: A chatbot answers questions.\n- Telemedicine supports video calls.',
    1,
  );
  assert.equal(claims.length, 3);
  assert.ok(claims.every((claim) => !/^\d+[.]$/.test(claim.claim) && !claim.claim.includes('**')));
  assert.deepEqual(claims[0].citations, [1]);
});
