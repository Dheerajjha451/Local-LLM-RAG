import { test } from 'node:test';
import assert from 'node:assert/strict';
import React, { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { JSDOM } from 'jsdom';
import { LandingPage } from '../src/components/organisms/landing-page';

Object.assign(globalThis, { React });

test('landing navigation has a simulation link and a session-guarded sign-in action', () => {
  const html = renderToStaticMarkup(createElement(LandingPage));
  const dom = new JSDOM(html);
  const links = [...dom.window.document.querySelectorAll('.ed-nav > div a')];
  assert.deepEqual(
    links.map((link) => [link.textContent, link.getAttribute('href')]),
    [
      ['How it works', '/simulation'],
      ['Sign in', '/app'],
    ],
  );
  assert.equal(dom.window.document.body.textContent?.includes('Open workspace'), false);
  dom.window.close();
});
