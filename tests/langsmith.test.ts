import { test } from 'node:test';
import assert from 'node:assert/strict';
import { submitSafeTrace } from '../src/lib/observability/langsmith';

test('LangSmith traces contain only a fixed operation and generic failure status', async () => {
  let received: Record<string, unknown> | undefined;
  await submitSafeTrace(
    'answer_generation',
    'error',
    100,
    {
      createRun: async (payload) => {
        received = { ...payload };
      },
    },
    'test-project',
  );
  assert.equal(received?.name, 'answer_generation');
  assert.equal(received?.error, 'Operation failed');
  assert.deepEqual(received?.inputs, {});
  assert.deepEqual(received?.outputs, {});
  assert.equal(received?.project_name, 'test-project');
  assert.equal(received?.extra, undefined);
});

test('official SDK submits only a redacted operation to the configured endpoint', async () => {
  const { Client } = await import('langsmith');
  const requests: string[] = [];
  const client = new Client({
    apiUrl: 'https://example.invalid',
    apiKey: 'test-key',
    tracingMode: 'langsmith',
    hideInputs: true,
    hideOutputs: true,
    hideMetadata: true,
    omitTracedRuntimeInfo: true,
    autoBatchTracing: false,
    callerOptions: { maxRetries: 0 },
    fetchImplementation: async (_input, init) => {
      if (typeof init?.body === 'string') requests.push(init.body);
      else if (init?.body instanceof Uint8Array) requests.push(new TextDecoder().decode(init.body));
      return new Response('{}', { status: 200, headers: { 'Content-Type': 'application/json' } });
    },
  });
  await submitSafeTrace('chat_retrieval', 'success', Date.now(), client, 'safe-project');
  assert.ok(requests.length > 0);
  assert.match(requests.join(' '), /chat_retrieval/);
  assert.doesNotMatch(requests.join(' '), /document|question|secret-content/);
});
