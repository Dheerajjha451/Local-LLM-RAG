import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import { processJob } from '../src/lib/ingestion/worker';
import { jobSchema } from '../src/schemas/ingestion.schema';
import type { Job } from '../src/types/ingestion';

const owner = '10000000-0000-4000-8000-000000000001';
const workspace = '20000000-0000-4000-8000-000000000002';
const bytes = Buffer.from('sample upload');
const job: Job = {
  id: '30000000-0000-4000-8000-000000000003',
  document_id: '40000000-0000-4000-8000-000000000004',
  workspace_id: workspace,
  owner_id: owner,
  version: 1,
  filename: 'test.txt',
  content_hash: createHash('sha256').update(bytes).digest('hex'),
  content_type: 'text/plain',
  object_path: `${workspace}/${owner}/50000000-0000-4000-8000-000000000005`,
  lease_token: '60000000-0000-4000-8000-000000000006',
};
function fakeDatabase(leaseValid = true) {
  const calls: { method: string; args: Record<string, unknown> }[] = [];
  const db = {
    storage: {
      from() {
        return {
          async download() {
            return { data: new Blob([bytes]), error: null };
          },
        };
      },
    },
    async rpc(method: string, args: Record<string, unknown>) {
      calls.push({ method, args });
      return { data: method === 'heartbeat_ingestion_job' ? leaseValid : null, error: null };
    },
  } as unknown as SupabaseClient;
  return { db, calls };
}
test('worker stages bounded batches under its lease before atomic publication', async () => {
  const { db, calls } = fakeDatabase();
  const content = 'sample document text '.repeat(60);
  await processJob(db, job, {
    extract: async () => content,
    embed: async (texts) => texts.map(() => Array(384).fill(0.1)),
  });
  const stages = calls.filter((call) => call.method === 'stage_ingestion_chunks');
  assert.ok(stages.length > 0);
  assert.ok(stages.every((stage) => (stage.args.rows as unknown[]).length <= 16));
  const published = calls.find((call) => call.method === 'finish_ingestion_job');
  assert.equal(
    published?.args.expected_chunks,
    stages.reduce((count, stage) => count + (stage.args.rows as unknown[]).length, 0),
  );
  assert.equal(published?.args.token, job.lease_token);
  const taxonomy = calls.find((call) => call.method === 'set_ingestion_topics');
  assert.deepEqual(taxonomy?.args.topics, ['other']);
  assert.equal(taxonomy?.args.token, job.lease_token);
  assert.ok(calls.indexOf(taxonomy!) < calls.indexOf(published!));
});
test('a lost lease never stages or publishes and an invalid hash is a permanent failure', async () => {
  const lost = fakeDatabase(false);
  await processJob(lost.db, job, { extract: async () => 'text', embed: async () => [[1]] });
  assert.equal(
    lost.calls.some(
      (call) => call.method === 'stage_ingestion_chunks' || call.method === 'finish_ingestion_job',
    ),
    false,
  );
  const invalid = fakeDatabase();
  await processJob(
    invalid.db,
    { ...job, content_hash: 'a'.repeat(64) },
    { extract: async () => 'text', embed: async () => [[1]] },
  );
  assert.equal(
    invalid.calls.find((call) => call.method === 'fail_ingestion_job')?.args.retryable,
    false,
  );
});
test('job metadata binds the staged file to its owner and workspace', () => {
  assert.equal(jobSchema.safeParse(job).success, true);
  assert.equal(jobSchema.safeParse({ ...job, object_path: `other/${owner}/file` }).success, false);
});
