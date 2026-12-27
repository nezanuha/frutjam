/**
 * card-horizontal puts the figure beside the content, and card-vertical puts
 * it back above.
 *
 * A card rounds a first figure's top corners and a last figure's bottom
 * ones, which is right while the card is a column. In a row the figure needs
 * the corners on its own side instead, and those mirror in RTL. This renders
 * the CDN bundle and the Tailwind plugin build in Chromium, left to right and
 * right to left, and measures where the figure sits and which of its corners
 * are rounded. The plugin build also has the responsive forms
 * (sm:card-horizontal, card-horizontal max-sm:card-vertical) at a phone width
 * and a desktop width.
 *
 * Run: npm test   (after npm run build)
 */
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import postcss from 'postcss';
import tailwindcss from '@tailwindcss/postcss';
import { CSS, ROOT, findChrome } from './lib/chrome.mjs';
import { launchEngine } from './lib/pointer.mjs';

let pw = null;
try { pw = await import('playwright'); } catch {}

const FIGURE = '<figure><div style="width: 120px; height: 80px; background: gray"></div></figure>';
const CONTENT = '<div class="card-content"><h2 class="card-title">Title</h2><p>Text</p></div>';
const card = (id, cls, figureFirst = true) => `<article class="${cls}" data-card="${id}">${figureFirst ? FIGURE + CONTENT : CONTENT + FIGURE}</article>`;

// [id, classes, figure first, plugin build only]
const CARDS = [
  ['column', 'card', true, false],
  ['column-last', 'card', false, false],
  ['row', 'card card-horizontal', true, false],
  ['row-last', 'card card-horizontal', false, false],
  ['column-again', 'card card-horizontal card-vertical', true, false],
  ['row-from-sm', 'card sm:card-horizontal', true, true],
  ['column-below-sm', 'card card-horizontal max-sm:card-vertical', true, true],
];

/** Where the figure is against the content, and its rounded corners (TL TR BR BL). */
const MEASURE = () => [...document.querySelectorAll('[data-card]')].map((el) => {
  const fig = el.querySelector('figure').getBoundingClientRect();
  const content = el.querySelector('.card-content').getBoundingClientRect();
  const place = fig.bottom <= content.top + 1 ? 'above' : fig.top >= content.bottom - 1 ? 'below' : fig.right <= content.left + 1 ? 'left' : fig.left >= content.right - 1 ? 'right' : 'overlapping';
  const cs = getComputedStyle(el.querySelector('figure'));
  const corners = [cs.borderTopLeftRadius, cs.borderTopRightRadius, cs.borderBottomRightRadius, cs.borderBottomLeftRadius].map((r) => (parseFloat(r) > 0 ? 'R' : '0')).join('');
  return { id: el.dataset.card, place, corners, radius: getComputedStyle(el).borderTopLeftRadius };
});

/** What each card should measure, by direction and width. */
function want(id, dir, wide) {
  const start = dir === 'ltr' ? 'left' : 'right';
  const end = dir === 'ltr' ? 'right' : 'left';
  const rowFirst = { place: start, corners: dir === 'ltr' ? 'R00R' : '0RR0' };
  const rowLast = { place: end, corners: dir === 'ltr' ? '0RR0' : 'R00R' };
  const columnFirst = { place: 'above', corners: 'RR00' };
  return {
    column: columnFirst,
    'column-last': { place: 'below', corners: '00RR' },
    row: rowFirst,
    'row-last': rowLast,
    'column-again': columnFirst,
    'row-from-sm': wide ? rowFirst : columnFirst,
    'column-below-sm': wide ? rowFirst : columnFirst,
  }[id];
}

let browser;
after(async () => { await browser?.close().catch(() => {}); });

let built;
function builds() {
  return (built ??= (async () => {
    const out = [['bundle', readFileSync(CSS, 'utf8'), CARDS.filter((c) => !c[3])]];
    const plugin = join(ROOT, 'dist', 'plugin.js');
    if (existsSync(plugin)) {
      const html = CARDS.map((c) => card(...c)).join('');
      const classes = [...new Set([...html.matchAll(/class="([^"]+)"/g)].flatMap((m) => m[1].split(/\s+/)))].join(' ');
      const input = `@import "tailwindcss";\n@plugin "${pathToFileURL(plugin).href}" { logs: false; }\n@source inline("${classes}");`;
      const { css } = await postcss([tailwindcss({ base: ROOT, optimize: false })]).process(input, { from: join(ROOT, 'card-plugin.css') });
      out.push(['@plugin', css, CARDS]);
    }
    return out;
  })());
}

test('card-horizontal puts the figure beside the content, rounded on its side, and card-vertical puts it back', { timeout: 120000 }, async (t) => {
  if (!existsSync(CSS)) return t.skip('dist/frutjam.min.css is missing: run npm run build first');
  browser = pw && (await launchEngine(pw, 'chromium', findChrome()));
  if (!browser) return t.skip(pw ? 'Chrome is not available: set CHROME_PATH' : 'playwright is not installed');
  const failures = [];
  for (const [build, css, cards] of await builds()) {
    for (const dir of ['ltr', 'rtl']) {
      for (const width of [375, 1024]) {
        const page = await browser.newPage({ viewport: { width, height: 900 } });
        try {
          await page.setContent(`<!doctype html><html data-theme="light" dir="${dir}"><head><meta charset="utf-8"><style>${css}</style></head><body><div style="display: grid; gap: 16px; padding: 16px; max-width: 560px">${cards.map((c) => card(...c)).join('')}</div></body></html>`);
          for (const r of await page.evaluate(MEASURE)) {
            const w = want(r.id, dir, width >= 640);
            const at = `${build} ${dir} ${width}px: ${r.id}`;
            if (parseFloat(r.radius) <= 0) failures.push(`${at}: the card itself is not rounded (${r.radius})`);
            if (r.place !== w.place) failures.push(`${at}: the figure is ${r.place} the content, not ${w.place}`);
            if (r.corners !== w.corners) failures.push(`${at}: rounded corners ${r.corners} (TL TR BR BL), not ${w.corners}`);
          }
        } finally {
          await page.close();
        }
      }
    }
  }
  assert.deepEqual(failures, [], `\n  ${failures.join('\n  ')}\n`);
});
