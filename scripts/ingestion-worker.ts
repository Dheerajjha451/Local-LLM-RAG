import { setTimeout as delay } from 'node:timers/promises';
import * as nextEnv from '@next/env';
import { createClient } from '@supabase/supabase-js';
import { cleanupObjects, processJob } from '../src/lib/ingestion/worker';
import { jobSchema } from '../src/schemas/ingestion.schema';
import { instrument } from '../src/lib/observability/telemetry';
import { startTelemetry, stopTelemetry } from '../src/lib/observability/start';

nextEnv.loadEnvConfig(process.cwd());
startTelemetry('context-worker');
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !serviceKey)
  throw new Error(
    'Worker requires NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in the server environment.',
  );
const db = createClient(url, serviceKey, {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
});
const once = process.argv.includes('--once');
let running = true;
let lastRetentionCleanup = 0;
process.on('SIGINT', () => {
  running = false;
});
process.on('SIGTERM', () => {
  running = false;
});

async function main() {
  console.info('Ingestion worker started.');
  while (running) {
    try {
      await cleanupObjects(db);
      if (Date.now() - lastRetentionCleanup > 60 * 60 * 1000) {
        const { error: retentionError } = await db.rpc('purge_old_question_events');
        if (!retentionError) lastRetentionCleanup = Date.now();
        else console.warn('Question analytics retention cleanup failed.');
      }
      const { data, error } = await db.rpc('claim_ingestion_job');
      if (error) throw error;
      const record = data?.[0];
      const job = record ? jobSchema.safeParse(record) : null;
      if (job && !job.success) throw new Error('Invalid ingestion job metadata.');
      if (job?.success)
        await instrument(
          'ingestion',
          () => processJob(db, job.data),
          (status) => (status !== 'ready' ? 'error' : 'success'),
        );
      else if (!once) await delay(3000);
    } catch {
      console.warn('Worker could not reach the ingestion service; retrying.');
      if (!once) await delay(5000);
    }
    if (once) break;
  }
}
main()
  .catch(() => {
    console.error('Ingestion worker stopped unexpectedly.');
    process.exitCode = 1;
  })
  .finally(() => stopTelemetry());
