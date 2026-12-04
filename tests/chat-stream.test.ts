import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readChatStream } from '../src/lib/rag/chat-stream';
import type { ChatStreamEvent } from '../src/types/chat';
import { chatStreamResponse } from '../src/lib/rag/chat-stream-response';

const source = {
  id: 'chunk-1',
  document_id: 'doc-1',
  name: 'Notes',
  content: 'Source text',
  similarity: 0.8,
  version: 1,
  updated_at: '2026-12-03T00:30:00Z',
};

test('streams sources and deltas before generation completes', async () => {
  let resume!: () => void;
  const wait = new Promise<void>((resolve) => {
    resume = resolve;
  });
  const response = chatStreamResponse([source], async function* () {
    yield 'Hello ';
    await wait;
    yield 'world';
  });
  const events: ChatStreamEvent[] = [];
  let firstDelta!: () => void;
  const received = new Promise<void>((resolve) => {
    firstDelta = resolve;
  });
  const reading = readChatStream(response.body!, (event) => {
    events.push(event);
    if (event.type === 'delta') firstDelta();
  });
  await received;
  assert.deepEqual(
    events.map((event) => event.type),
    ['sources', 'delta'],
  );
  resume();
  await reading;
  assert.deepEqual(events, [
    { type: 'sources', sources: [source] },
    { type: 'delta', text: 'Hello ' },
    { type: 'delta', text: 'world' },
    { type: 'done' },
  ]);
});

test('handles UTF-8 and event boundaries and detects truncated streams', async () => {
  const bytes = new TextEncoder().encode('{"type":"delta","text":"café 👋"}\n{"type":"done"}\n');
  const events: ChatStreamEvent[] = [];
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      for (const byte of bytes) controller.enqueue(Uint8Array.of(byte));
      controller.close();
    },
  });
  await readChatStream(stream, (event) => events.push(event));
  assert.deepEqual(events, [{ type: 'delta', text: 'café 👋' }, { type: 'done' }]);
  const truncated = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(new TextEncoder().encode('{"type":"delta","text":"partial"}\n'));
      controller.close();
    },
  });
  await assert.rejects(
    readChatStream(truncated, () => {}),
    /interrupted/,
  );
});

test('mid-stream model errors preserve prior events and surface an error', async () => {
  const originalError = console.error;
  console.error = () => {};
  try {
    const response = chatStreamResponse([], async function* () {
      yield 'partial';
      throw new Error('Model stopped');
    });
    const events: ChatStreamEvent[] = [];
    await assert.rejects(
      readChatStream(response.body!, (event) => events.push(event)),
      /Model stopped/,
    );
    assert.deepEqual(
      events.map((event) => event.type),
      ['sources', 'delta'],
    );
  } finally {
    console.error = originalError;
  }
});

test('cancelling the response signals the generator', async () => {
  let signal: AbortSignal | undefined;
  const response = chatStreamResponse([], async function* (value) {
    signal = value;
    yield 'hello';
    yield 'later';
  });
  const reader = response.body!.getReader();
  await reader.read();
  await reader.read();
  await reader.cancel();
  assert.equal(signal?.aborted, true);
});

test('communicates fallback ranking to the client', async () => {
  const response = chatStreamResponse(
    [source],
    async function* () {
      yield 'answer [1]';
    },
    undefined,
    'fallback',
  );
  const events: ChatStreamEvent[] = [];
  await readChatStream(response.body!, (event) => events.push(event));
  assert.deepEqual(events[0], { type: 'sources', sources: [source], ranking: 'fallback' });
});

test('streams the draft before returning the citation assessment', async () => {
  const report = {
    status: 'complete' as const,
    claims: [{ claim: 'A claim [1].', citations: [1], status: 'needs-review' as const }],
    truncated: false,
  };
  const response = chatStreamResponse(
    [source],
    async function* () {
      yield 'A claim [1].';
    },
    undefined,
    'applied',
    async (answer) => {
      assert.equal(answer, 'A claim [1].');
      return report;
    },
  );
  const events: ChatStreamEvent[] = [];
  await readChatStream(response.body!, (event) => events.push(event));
  assert.deepEqual(
    events.map((event) => event.type),
    ['sources', 'delta', 'citation-checking', 'citation-check', 'done'],
  );
  assert.deepEqual(events[3], { type: 'citation-check', report });
});
