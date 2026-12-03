import { test } from 'node:test';
import assert from 'node:assert/strict';
import { classifyQuestion, classifyDocument } from '../src/lib/rag/topic';

test('categorizes common customer questions and retains an unknown category', () => {
  assert.equal(classifyQuestion('How do I reset my password?'), 'account');
  assert.equal(classifyQuestion('Where is my invoice?'), 'billing');
  assert.equal(classifyQuestion('The app has an error'), 'support');
  assert.equal(classifyQuestion('What is the leave policy?'), 'policy');
  assert.equal(classifyQuestion('What features are available?'), 'product');
  assert.equal(classifyQuestion('Who wrote this document?'), 'other');
});

test('document taxonomy supports multiple categories and unknowns', () => {
  assert.deepEqual(classifyDocument('Password reset and invoice payment policy.'), [
    'account',
    'billing',
    'policy',
  ]);
  assert.deepEqual(classifyDocument('Astronomical observations.'), ['other']);
  assert.equal(classifyQuestion('Which college did she study at?'), 'education');
  assert.equal(classifyQuestion('How many years of experience?'), 'career');
  assert.deepEqual(classifyDocument('MRI diagnostics and software engineering.'), [
    'healthcare',
    'engineering',
  ]);
});
