/**
 * Defaults that 4.0 changed on purpose, as rendered. Each has a line in the
 * migration guide with the class that gives the 2.x look back, so each case
 * measures both: the default, and that class on the element.
 *
 * Run: npm test   (after npm run build)
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, findChrome } from './lib/chrome.mjs';
import { launchEngine } from './lib/pointer.mjs';
import { compile } from './lib/visual.mjs';

let pw = null;
try { pw = await import('playwright'); } catch {}
const PLUGIN = join(ROOT, 'dist', 'plugin.js');
let browser;
before(async () => { if (pw && existsSync(PLUGIN)) browser = await launchEngine(pw, 'chromium', findChrome()); });
after(() => browser?.close());

/** Computed styles of every [data-t] in the markup: { name: get(property, pseudo) → value }. */
async function render(t, html, width = 1200) {
  if (!browser) return t.skip('playwright, Chrome or the build is missing');
  const page = await browser.newPage({ viewport: { width, height: 800 } });
  try {
    await page.setContent(`<!doctype html><html data-theme="light"><style>${await compile(PLUGIN, [{ cls: '', html }])}</style><body style="margin:0">${html}</body></html>`);
    return await page.evaluate(() => Object.fromEntries([...document.querySelectorAll('[data-t]')].map((el) => {
      const s = getComputedStyle(el), r = el.getBoundingClientRect(), p = el.parentElement.getBoundingClientRect();
      const file = getComputedStyle(el, '::file-selector-button');
      return [el.dataset.t, { weight: s.fontWeight, size: s.fontSize, fileWeight: file.fontWeight, width: r.width, start: r.left, end: r.right, parentWidth: p.width, paddingStart: s.paddingInlineStart, borderBottom: s.borderBottomWidth, borderTop: s.borderTopWidth, marginStart: s.marginInlineStart }];
    })));
  } finally {
    await page.close();
  }
}

test('typed text has weight 400', async (t) => {
  const m = await render(t, `<input class="input" value="x" data-t="input"><label class="input"><input value="x" data-t="wrapped"></label>
    <textarea class="textarea" data-t="textarea">x</textarea><select class="select" data-t="select"><option>x</option></select>
    <input class="input font-medium" value="x" data-t="medium"><textarea class="textarea font-medium" data-t="textarea-medium">x</textarea>
    <input type="file" class="input" data-t="file">`);
  if (!m) return;
  for (const k of ['input', 'wrapped', 'textarea', 'select']) assert.equal(m[k].weight, '400', k);
  for (const k of ['medium', 'textarea-medium']) assert.equal(m[k].weight, '500', k);
  assert.equal(m.file.fileWeight, '500', 'the file button, like a btn');
});

test('a table is 14px, and text-base makes it 16px', async (t) => {
  const body = (k) => `<thead><tr><th data-t="${k}-head">Name</th></tr></thead><tbody><tr><td data-t="${k}">Ada</td></tr></tbody>`;
  const m = await render(t, `<table class="table">${body('plain')}</table><table class="table table-md">${body('md')}</table><table class="table text-base">${body('base')}</table>`);
  if (!m) return;
  assert.equal(m.plain.size, '14px');
  assert.equal(m.md.size, '14px');
  assert.equal(m.base.size, '16px');
  assert.equal(m['plain-head'].size, '14px');
});
