import { test } from 'node:test';
import assert from 'node:assert/strict';
import { describeIngestionFailure } from '../src/lib/ingestion/diagnostics';

test('reports useful failure stages without exposing provider details', () => {
  assert.match(
    describeIngestionFailure('taxonomy', { code: 'P0001', message: 'private document text' }),
    /taxonomy migration/,
  );
  assert.match(describeIngestionFailure('taxonomy', { code: 'P0001' }), /P0001/);
  assert.doesNotMatch(
    describeIngestionFailure('extract', new Error('secret filename and content')),
    /secret/,
  );
  assert.match(
    describeIngestionFailure('embed', new Error('fetch failed')),
    /could not be reached/,
  );
  assert.match(describeIngestionFailure('lease', new Error('private')), /lease/);
});

test('distinguishes known taxonomy failures without exposing unknown database messages', () => {
  assert.match(
    describeIngestionFailure('taxonomy', { code: 'P0001', message: 'Invalid taxonomy' }),
    /rejected a topic/,
  );
  assert.match(
    describeIngestionFailure('taxonomy', {
      code: 'P0001',
      message: 'Ingestion lease or workspace access lost',
    }),
    /lease expired/,
  );
  assert.match(
    describeIngestionFailure('taxonomy', {
      code: 'P0001',
      message: 'Pending document version unavailable',
    }),
    /pending document version/,
  );
  assert.doesNotMatch(
    describeIngestionFailure('taxonomy', { code: 'P0001', message: 'private information' }),
    /private information/,
  );
});
