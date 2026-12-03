import { metrics, trace, SpanStatusCode } from '@opentelemetry/api';
import { recordLangSmith } from './langsmith';

function instruments() {
  const meter = metrics.getMeter('context-studio');
  return {
    operations: meter.createCounter('context_operations', {
      description: 'Completed application operations',
    }),
    latency: meter.createHistogram('context_operation_duration_ms', {
      description: 'Operation duration in milliseconds',
      unit: 'ms',
    }),
  };
}

/** Only fixed operation and outcome labels are exported: no prompts, documents, users or tokens. */
export async function instrument<T>(
  operation: 'chat_retrieval' | 'conflict_check' | 'ingestion' | 'answer_generation',
  run: () => Promise<T>,
  classify: (value: T) => 'success' | 'error' | 'rejected' = () => 'success',
): Promise<T> {
  const start = performance.now();
  const startedAt = Date.now();
  return trace.getTracer('context-studio').startActiveSpan(operation, async (span) => {
    let outcome: 'success' | 'error' | 'rejected' = 'success';
    try {
      const result = await run();
      outcome = classify(result);
      if (outcome === 'error') span.setStatus({ code: SpanStatusCode.ERROR });
      return result;
    } catch (error) {
      outcome = 'error';
      // No exception message or stack: upstream errors can contain sensitive data.
      span.setStatus({ code: SpanStatusCode.ERROR });
      throw error;
    } finally {
      const { operations, latency } = instruments();
      operations.add(1, { operation, outcome });
      latency.record(performance.now() - start, { operation, outcome });
      span.setAttribute('operation.outcome', outcome);
      span.end();
      recordLangSmith(operation, outcome, startedAt);
    }
  });
}

/** Track the full lifetime of a streamed answer without collecting its contents. */
export async function* instrumentAnswer(
  generate: (signal: AbortSignal) => AsyncIterable<string>,
  signal: AbortSignal,
): AsyncGenerator<string> {
  const startedAt = Date.now();
  const start = performance.now();
  const span = trace.getTracer('context-studio').startSpan('answer_generation');
  let outcome: 'success' | 'error' | 'cancelled' = 'cancelled';
  try {
    for await (const chunk of generate(signal)) yield chunk;
    outcome = signal.aborted ? 'cancelled' : 'success';
  } catch (error) {
    outcome = signal.aborted ? 'cancelled' : 'error';
    if (outcome === 'error') span.setStatus({ code: SpanStatusCode.ERROR });
    throw error;
  } finally {
    const { operations, latency } = instruments();
    operations.add(1, { operation: 'answer_generation', outcome });
    latency.record(performance.now() - start, { operation: 'answer_generation', outcome });
    span.setAttribute('operation.outcome', outcome);
    span.end();
    recordLangSmith('answer_generation', outcome, startedAt);
  }
}
