import { test } from 'node:test';
import assert from 'node:assert/strict';
import { conversationalReply } from '../src/lib/rag/intent';
test('recognizes identity and greetings without requiring documents', () => {
  assert.match(conversationalReply('Who are you?')!, /AI assistant/);
  assert.ok(conversationalReply('Hello!'));
});
test('leaves questions about people and documents for retrieval', () => {
  assert.equal(conversationalReply('Who are you according to the contract?'), null);
  assert.equal(conversationalReply('Who is the author?'), null);
});
