/**
 * The before-and-after screenshots (visual.mjs) have to be believed: two
 * builds that are the same give no difference, and a change of one component
 * shows up on that component's pictures and no others.
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, findChrome } from './lib/chrome.mjs';
import { launchEngine } from './lib/pointer.mjs';
import { examples } from './lib/examples.mjs';
import { compare, compile, sheet } from './lib/visual.mjs';

const PLUGIN = join(ROOT, 'dist', 'plugin.js');
const SHEETS = join(ROOT, 'scripts', 'fixtures', 'visual');
const VARIANTS = [{ theme: 'light', dir: 'ltr' }, { theme: 'dark', dir: 'rtl' }];

let pw = null;
try { pw = await import('playwright'); } catch {}
const chrome = findChrome();
const skip = !pw || !chrome ? 'no Chrome' : !existsSync(PLUGIN) ? 'run npm run build first' : false;

// countdown has a clock, carousel photos, modal dialogs: what makes a picture unsteady.
const pages = { ...Object.fromEntries(['countdown', 'carousel', 'button'].map((n) => [n, examples(n)])), modal: examples('modal').slice(0, 3), badge: sheet(join(SHEETS, 'badge.html')) };
let browser, css;
before(async () => {
  if (skip) return;
  [browser, css] = await Promise.all([launchEngine(pw, 'chromium', chrome), compile(PLUGIN, Object.values(pages).flat())]);
});
after(() => browser?.close());

const run = (now) => compare(browser, { before: { css, pages }, after: { css, pages, ...now } }, { variants: VARIANTS });
const tally = (results, status) => [...new Set(results.filter((r) => r.status === status).map((r) => r.page))].sort();

test('the same build twice gives no difference', { skip }, async () => {
  const results = await run({});
  assert.deepEqual(results.filter((r) => r.status !== 'same').map((r) => `${r.page} ${r.title} ${r.state}`), []);
  assert.ok(results.some((r) => r.state === 'open 1'), 'dialogs were opened');
});

test('a changed component shows on its own pictures only', { skip }, async () => {
  const seen = [];
  const results = await compare(browser, { before: { css, pages }, after: { css: `${css}\n.badge { border-radius: 1px !important }\n.modal-content { padding: 40px !important }`, pages } }, {
    variants: VARIANTS, onResult: (r) => seen.push(r),
  });
  const changed = results.filter((r) => r.status === 'changed');
  const holdsBadge = (r) => /class="[^"]*\bbadge\b/.test(pages[r.page][r.example].html);
  assert.deepEqual(changed.filter((r) => r.page !== 'modal' && !holdsBadge(r)).map((r) => `${r.page} ${r.title}`), []);
  assert.ok(['badge', 'modal'].every((p) => tally(changed, 'changed').includes(p)));
  assert.ok(changed.filter((r) => r.page === 'modal').every((r) => r.state.startsWith('open')), 'a closed modal looks the same');
  for (const r of seen) for (const side of ['before', 'after', 'diff']) assert.equal(r[side].subarray(1, 4).toString(), 'PNG', `${r.page} ${side}`);
});

test('an edited example is told from a changed look, and a new one from both', { skip }, async () => {
  const button = [...pages.button.slice(0, -1), { cls: '', html: '<button class="btn">Another</button>' }];
  const results = await run({ pages: { button, toast: [{ cls: '', html: '<div class="alert">Saved</div>' }] } });
  assert.deepEqual(tally(results, 'changed'), []);
  assert.deepEqual(tally(results, 'markup'), ['button']);
  assert.deepEqual(tally(results, 'new'), ['toast']);
});

test('every sheet has titled examples', () => {
  const files = readdirSync(SHEETS).filter((f) => f.endsWith('.html'));
  assert.ok(files.length > 0);
  for (const f of files) {
    const list = sheet(join(SHEETS, f));
    assert.ok(list.length > 0, f);
    for (const e of list) assert.ok(e.title && e.html, `${f}: "${e.title}"`);
  }
});
