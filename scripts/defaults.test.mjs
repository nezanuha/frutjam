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

test('kbd has one edge, stat-value the heading weight, an avatar covers a fifth of the one before', async (t) => {
  const group = (k, cls = '') => `<div class="avatar-group ${cls}"><span class="avatar">A</span><span class="avatar" data-t="${k}">B</span></div>`;
  const m = await render(t, `<kbd class="kbd" data-t="kbd">K</kbd><kbd class="kbd border-b-3" data-t="kbd3">K</kbd>
    <div class="stat"><div class="stat-value" data-t="stat">7</div><div class="stat-value font-bold" data-t="stat-bold">7</div></div>
    ${group('avatar')}${group('avatar-quarter', '[--avatar-group-overlap:0.25]')}`);
  if (!m) return;
  assert.equal(m.kbd.borderBottom, m.kbd.borderTop);
  assert.equal(m.kbd3.borderBottom, '3px');
  assert.equal(m.stat.weight, '600');
  assert.equal(m['stat-bold'].weight, '700');
  assert.equal(m.avatar.marginStart, '-8px');
  assert.equal(m['avatar-quarter'].marginStart, '-10px');
});

test('header-content has the shell gutter, and lines up with a wrapper when it has its class', async (t) => {
  const header = (k, cls = '') => `<header class="header"><div class="header-content ${cls}" data-t="${k}"><div class="header-start"><a href="#" data-t="${k}-logo">Acme</a></div></div></header>`;
  const html = `${header('plain')}<div class="app-shell"><div class="app-shell-header" data-t="shell"></div></div>
    ${header('old', 'wrapper-full')}${['wrapper', 'wrapper-xl', 'wrapper-md'].map((w) => `${header(w, w)}<main class="${w}"><p data-t="${w}-text">Text</p></main>`).join('')}`;
  for (const [width, gutter, old] of [[375, '16px', '16px'], [700, '21px', '32px'], [1440, '24px', '64px']]) {
    const m = await render(t, html, width);
    if (!m) return;
    assert.equal(m.plain.paddingStart, gutter, `at ${width}px`);
    assert.equal(m.shell.paddingStart, gutter, `the shell's header at ${width}px`);
    assert.equal(m.old.paddingStart, old, `wrapper-full at ${width}px`);
    for (const w of ['wrapper', 'wrapper-xl', 'wrapper-md']) assert.equal(m[`${w}-logo`].start, m[`${w}-text`].start, `${w} at ${width}px`);
  }
});

test('an alert fills its row, and stays as wide as its text in a flex row, a toast and with w-fit', async (t) => {
  const m = await render(t, `<div><div class="alert" data-t="row">Saved.</div><div class="alert w-fit" data-t="fit">Saved.</div></div>
    <div class="flex"><div class="alert" data-t="flex">Saved.</div></div>
    <div class="toast"><div class="alert" data-t="toast">Saved.</div></div>`);
  if (!m) return;
  assert.equal(m.row.width, m.row.parentWidth);
  for (const k of ['flex', 'toast']) assert.equal(m[k].width, m.fit.width, k);
  assert.ok(m.fit.width < 100);
});

test('an accordion title is 500, flush or not, and a class on the summary changes it', async (t) => {
  const item = (k, cls = '') => `<details><summary class="${cls}" data-t="${k}">Title</summary><div class="accordion-content">Text</div></details>`;
  const m = await render(t, `<div class="accordion">${item('plain')}${item('plain-heading', 'heading-md')}</div>
    <div class="accordion accordion-flush">${item('flush')}${item('flush-normal', 'font-normal')}${item('flush-heading', 'heading-md')}</div>`);
  if (!m) return;
  assert.equal(m.plain.weight, '500');
  assert.equal(m.flush.weight, '500');
  assert.equal(m['flush-normal'].weight, '400');
  for (const k of ['plain-heading', 'flush-heading']) assert.equal(m[k].weight, '600', k);
});
