import type { GenerationMessage } from '../src/types/rag';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { continueTruncatedGeneration, looksVisiblyIncomplete } from '../src/lib/rag/generation';

const messages: GenerationMessage[] = [{ role: 'user', content: 'Question' }];
async function collect(generator: AsyncIterable<string>) {
  let text = '';
  for await (const part of generator) text += part;
  return text;
}
test('continues exactly once when the model reports an output limit', async () => {
  const histories: GenerationMessage[][] = [];
  const result = await collect(
    continueTruncatedGeneration(messages, async (history) => {
      histories.push(history);
      return (async function* () {
        yield {
          message: { content: histories.length === 1 ? 'First ' : 'second.' },
          done: true,
          done_reason: histories.length === 1 ? 'length' : 'stop',
        };
      })();
    }),
  );
  assert.equal(result, 'First second.');
  assert.equal(histories[1][1].content, 'First ');
  assert.match(histories[1][2].content, /Do not repeat/);
});
test('reports interrupted and repeatedly truncated generations', async () => {
  await assert.rejects(
    collect(
      continueTruncatedGeneration(messages, async () =>
        (async function* () {
          yield { message: { content: 'partial' } };
        })(),
      ),
    ),
    /interrupted/,
  );
  await assert.rejects(
    collect(
      continueTruncatedGeneration(messages, async () =>
        (async function* () {
          yield { message: { content: 'partial' }, done: true, done_reason: 'length' };
        })(),
      ),
    ),
    /model limit/,
  );
});

test('recognizes the reported cut-off heading without treating complete lines as truncated', () => {
  assert.equal(looksVisiblyIncomplete('1. **Backend Developer (2021'), true);
  assert.equal(looksVisiblyIncomplete('**Backend Developer** (2021)'), false);
  assert.equal(looksVisiblyIncomplete('A concise answer'), false);
});
test('continues a visibly incomplete answer even when the model says stop', async () => {
  let calls = 0;
  const result = await collect(
    continueTruncatedGeneration(messages, async () =>
      (async function* () {
        calls++;
        yield {
          message: { content: calls === 1 ? '1. **Developer (2021' : ')** — built search.' },
          done: true,
          done_reason: 'stop',
        };
      })(),
    ),
  );
  assert.equal(calls, 2);
  assert.equal(result, '1. **Developer (2021)** — built search.');
});
