import assert from 'node:assert/strict';
import { test } from 'node:test';
import React, { act, createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { hydrateRoot } from 'react-dom/client';
import { JSDOM } from 'jsdom';
import { AppToaster } from '../src/components/ui/toaster';
import { DocumentRows } from '../src/components/molecules/document-rows';
import { SimulationStudio } from '../src/components/organisms/simulation-studio';
import { RagSandbox } from '../src/components/organisms/rag-sandbox';
import { formatDocumentDate, formatDocumentDateTime } from '../src/helpers/format-document-date';

// tsx uses the classic JSX transform for the project's Next.js preserve setting.
Object.assign(globalThis, { React, IS_REACT_ACT_ENVIRONMENT: true });

test('dates stay stable across server and browser timezones', () => {
  const previousTimezone = process.env.TZ;
  try {
    for (const timezone of ['UTC', 'America/Los_Angeles', 'Asia/Kolkata']) {
      process.env.TZ = timezone;
      assert.equal(formatDocumentDate('2026-12-03T00:30:00Z'), '03 Dec 2026');
      assert.equal(formatDocumentDateTime('2026-12-03T00:30:00Z'), '03 Dec 2026, 00:30 UTC');
    }
    assert.equal(formatDocumentDate('invalid'), 'Unknown date');
  } finally {
    if (previousTimezone === undefined) delete process.env.TZ;
    else process.env.TZ = previousTimezone;
  }
});

test('toaster, document list and simulation hydrate without mismatches', async () => {
  const element = createElement(
    React.Fragment,
    null,
    createElement(AppToaster),
    createElement(DocumentRows, {
      documents: [
        {
          id: 'test-document',
          name: 'Test document',
          status: 'ready',
          error: null,
          chunk_count: 2,
          created_at: '2026-12-03T00:30:00Z',
          updated_at: '2026-12-03T00:30:00Z',
          current_version: 1,
          owner_id: 'owner',
        },
      ],
      userId: 'owner',
      onShare: () => {},
      onDelete: () => {},
      onUpdate: () => {},
    }),
    createElement(RagSandbox),
    createElement(SimulationStudio),
  );
  const html = renderToString(element);
  const dom = new JSDOM(
    `<html lang="en" dir="ltr"><body><div id="root">${html}</div></body></html>`,
    { url: 'http://localhost' },
  );
  const keys = [
    'window',
    'self',
    'document',
    'navigator',
    'getComputedStyle',
    'requestAnimationFrame',
    'cancelAnimationFrame',
  ] as const;
  const descriptors = new Map(
    keys.map((key) => [key, Object.getOwnPropertyDescriptor(globalThis, key)]),
  );
  const errors: unknown[] = [];
  const originalError = console.error;
  let root: ReturnType<typeof hydrateRoot> | undefined;
  try {
    const values = {
      window: dom.window,
      self: dom.window,
      document: dom.window.document,
      navigator: dom.window.navigator,
      getComputedStyle: dom.window.getComputedStyle.bind(dom.window),
      requestAnimationFrame: (callback: () => void) => setTimeout(callback, 0),
      cancelAnimationFrame: clearTimeout,
    };
    for (const key of keys)
      Object.defineProperty(globalThis, key, { configurable: true, value: values[key] });
    console.error = (...args) => {
      errors.push(args);
    };
    await act(async () => {
      root = hydrateRoot(document.getElementById('root')!, element, {
        onRecoverableError: (error) => errors.push(error),
      });
    });
    assert.deepEqual(errors, []);
    assert.equal(document.querySelector('.source-name b')?.textContent, 'Test document');
    const simulator = document.querySelector('.sim-workspace')!;
    const question = simulator.querySelector<HTMLInputElement>('input:not([type=checkbox])')!;
    assert.match(question.value, /refund/i);
    const step = [...simulator.querySelectorAll<HTMLButtonElement>('.sim-buttons button')].find(
      (button) => button.textContent === 'Step',
    )!;
    await act(async () => step.click());
    assert.match(simulator.querySelector('.sim-current')!.textContent!, /STEP 1 OF 9/);
    await act(async () => simulator.querySelector<HTMLButtonElement>('.sim-reset')!.click());
    assert.match(simulator.querySelector('.sim-current')!.textContent!, /READY/);

    const stepButtons = () => [
      ...document.querySelectorAll<HTMLButtonElement>('.flow-board button'),
    ];
    assert.equal(stepButtons()[1].disabled, true);
    await act(async () => document.querySelector<HTMLButtonElement>('.demo-files button')!.click());
    const next = document.querySelector<HTMLButtonElement>('.sandbox-controls button:last-child')!;
    assert.equal(next.disabled, false);
    await act(async () => next.click());
    assert.equal(stepButtons()[1].getAttribute('aria-current'), 'step');
    assert.equal(stepButtons()[2].disabled, true);
    for (let step = 2; step <= 5; step++) await act(async () => next.click());
    assert.equal(next.disabled, true);
    assert.match(document.querySelector('.simulation-inspector')!.textContent!, /keyword preview/);
    await act(async () =>
      document.querySelector<HTMLButtonElement>('.simulation-toolbar button:last-child')!.click(),
    );
    assert.equal(next.disabled, true);
    assert.equal(stepButtons()[1].disabled, true);
  } finally {
    if (root) await act(async () => root!.unmount());
    console.error = originalError;
    dom.window.close();
    for (const key of keys) {
      const descriptor = descriptors.get(key);
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else Reflect.deleteProperty(globalThis, key);
    }
  }
});
