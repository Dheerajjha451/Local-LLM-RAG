import { trace } from '@opentelemetry/api';
import { startTelemetry, stopTelemetry } from '../src/lib/observability/start';
import { instrument } from '../src/lib/observability/telemetry';

async function main() {
  if (process.env.OTEL_ENABLED !== 'true')
    throw new Error('Set OTEL_ENABLED=true before running this check.');
  startTelemetry('context-smoke-test');
  const traceId = await instrument(
    'chat_retrieval',
    async () => trace.getActiveSpan()?.spanContext().traceId,
  );
  await stopTelemetry();
  if (!traceId || /^0+$/.test(traceId)) throw new Error('No active trace was created.');
  console.info(`Sent a synthetic trace: ${traceId}`);
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
