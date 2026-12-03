import { test } from 'node:test';
import assert from 'node:assert/strict';
import { classifyQuestion } from '../src/lib/rag/topic';

test('categorizes common customer questions and retains an unknown category', () => {
  assert.equal(classifyQuestion('How do I reset my password?'), 'account');
  assert.equal(classifyQuestion('Where is my invoice?'), 'billing');
  assert.equal(classifyQuestion('The app has an error'), 'support');
  assert.equal(classifyQuestion('What is the leave policy?'), 'policy');
  assert.equal(classifyQuestion('What features are available?'), 'product');
  assert.equal(classifyQuestion('Who wrote this document?'), 'other');
});
