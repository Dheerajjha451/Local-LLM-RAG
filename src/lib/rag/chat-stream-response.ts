import type { Source } from '@/types';
import type { ChatStreamEvent } from './chat-stream';

/** Send sources first, then incremental model output; report errors after headers are sent. */
export function chatStreamResponse(
  sources: Source[],
  generate: (signal: AbortSignal) => AsyncIterable<string>,
  signal?: AbortSignal,
  ranking?: 'applied' | 'disabled' | 'fallback' | 'not-needed',
) {
  const encoder = new TextEncoder();
  const abortController = new AbortController();
  const abort = () => abortController.abort();
  if (signal?.aborted) abort();
  else signal?.addEventListener('abort', abort, { once: true });
  const iterator = generate(abortController.signal)[Symbol.asyncIterator]();
  const cleanup = () => signal?.removeEventListener('abort', abort);
  let closed = false;
  let sentSources = false;
  const stream = new ReadableStream<Uint8Array>({
    async pull(controller) {
      if (closed) return;
      const emit = (event: ChatStreamEvent) =>
        controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
      if (!sentSources) {
        sentSources = true;
        emit({ type: 'sources', sources, ...(ranking ? { ranking } : {}) });
        return;
      }
      try {
        if (signal?.aborted) {
          closed = true;
          abort();
          cleanup();
          await iterator.return?.();
          controller.close();
          return;
        }
        const next = await iterator.next();
        if (closed) return;
        if (next.done) {
          emit({ type: 'done' });
          closed = true;
          cleanup();
          controller.close();
        } else if (next.value) emit({ type: 'delta', text: next.value });
      } catch (error) {
        if (closed) return;
        console.error('Chat generation failed:', error);
        emit({
          type: 'error',
          message: error instanceof Error ? error.message : 'The response was interrupted.',
        });
        closed = true;
        cleanup();
        controller.close();
      }
    },
    async cancel() {
      closed = true;
      abort();
      cleanup();
      await iterator.return?.();
    },
  });
  return new Response(stream, {
    headers: {
      'Content-Type': 'application/x-ndjson; charset=utf-8',
      'Cache-Control': 'no-store, no-transform',
      'X-Accel-Buffering': 'no',
    },
  });
}
