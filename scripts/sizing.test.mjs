/**
 * Control sizing check: every control that sits in a row with a button is
 * the same height at every size, and its text sits on the same baseline.
 *
 * Heights come from one scale (--size-field-*, src/base/tokens.css) and the
 * density-* utilities re-map it. Whether a button, an input, a file input, a
 * select, a one-row textarea and a tab of one size really come out equal
 * depends on borders, line heights, native form layout and the file button,
 * none of which a stylesheet test can see, so this renders the built
 * stylesheet in headless Chrome, in every theme and density, and measures.
 *
 * For each density and size it renders two rows:
 *  - a height row (items-center, the usual toolbar): every control must be
 *    exactly the scale's height (±0.5px), carry the scale's text size, and
 *    any icon must be 2px larger than that text;
 *  - a baseline row (items-baseline, with the controls' own align-self put
 *    back to baseline): every control must start at the same top. They are
 *    the same height, so that means their text baselines sit at the same
 *    offset, and any row of them, centred or baseline-aligned, lines up.
 *
 * Run: npm test   (after npm run build)
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { page, inChrome } from './lib/chrome.mjs';

const THEMES = ['light', 'dark', 'snowberry', 'darkberry'];
const SIZES = ['xs', 'sm', 'md', 'lg', 'xl', '2xl'];
const TOLERANCE = 0.5;

/** [height, text] in px for each size, per density: the values in tokens.css and density.css. */
const SCALE = {
  default: { xs: [28, 12], sm: [32, 13], md: [36, 14], lg: [40, 15], xl: [44, 16], '2xl': [48, 18] },
  compact: { xs: [24, 12], sm: [28, 12], md: [32, 13], lg: [36, 14], xl: [40, 15], '2xl': [44, 16] },
  comfortable: { xs: [32, 13], sm: [36, 14], md: [40, 15], lg: [44, 16], xl: [48, 18], '2xl': [52, 20] },
  touch: { xs: [36, 16], sm: [40, 16], md: [44, 16], lg: [48, 17], xl: [52, 18], '2xl': [56, 20] },
};

const ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M5 12h14M12 5v14"/></svg>';

/** The component class plus its size class; md is the default, so it has none. */
const sized = (c, s) => (s === 'md' ? c : `${c} ${c}-${s}`);

/** [label, markup]: the element to measure carries data-m; data-text marks one whose font size is checked. */
function heightItems(s) {
  const items = [
    ['btn', `<button class="${sized('btn', s)}" data-m data-text>Save</button>`],
    ['btn-outline', `<button class="${sized('btn', s)} btn-outline" data-m data-text>Edit</button>`],
    ['btn with icon', `<button class="${sized('btn', s)}" data-m data-text>${ICON}Add</button>`],
    ['btn-square', `<button class="${sized('btn', s)} btn-square" aria-label="Add" data-m data-square>${ICON}</button>`],
    ['btn-circle', `<button class="${sized('btn', s)} btn-circle" aria-label="Add" data-m data-square>${ICON}</button>`],
    ['input', `<input class="${sized('input', s)}" placeholder="Name" data-m data-text>`],
    ['input wrapper with icon', `<label class="${sized('input', s)}" style="width:12rem" data-m data-text>${ICON}<input placeholder="Search"></label>`],
    ['input-square', `<input class="${sized('input', s)} input-square" maxlength="1" value="7" data-m data-square>`],
    ['file input', `<input type="file" class="${sized('input', s)}" data-m data-text>`],
    ['select', `<select class="${sized('select', s)}" data-m data-text><option>One</option></select>`],
    ['textarea rows=1', `<textarea class="${sized('textarea', s)}" rows="1" data-m data-text>Note</textarea>`],
    ['tab', `<div class="${sized('tabs', s)}"><a class="tab tab-active" data-m data-text>Tab</a></div>`],
    ['tabs-box', `<div class="${sized('tabs', s)} tabs-box" data-m><a class="tab tab-active">One</a><a class="tab">Two</a></div>`],
    ['join', `<div class="join"><button class="join-item ${sized('btn', s)} btn-outline" data-m="join btn">Go</button><input class="join-item ${sized('input', s)}" placeholder="Join" data-m="join input"><select class="join-item ${sized('select', s)}" data-m="join select"><option>A</option></select></div>`],
  ];
  if (s === 'md') {
    // The explicit -md classes must be the default, not a size of their own.
    for (const c of ['btn', 'input', 'select']) items.push([`${c}-md`, items.find(([n]) => n === c)[1].replace(`class="${c}"`, `class="${c} ${c}-md"`)]);
    items.push(['textarea-md', `<textarea class="textarea textarea-md" rows="1" data-m data-text>Note</textarea>`]);
    items.push(['tabs-md', `<div class="tabs tabs-md"><a class="tab tab-active" data-m data-text>Tab</a></div>`]);
  }
  return items;
}

/** Controls whose text has a baseline of its own (no leading icon, which would lend its edge). */
function baselineItems(s) {
  return [
    ['btn', `<button class="${sized('btn', s)}" data-m>Save</button>`],
    ['btn-outline', `<button class="${sized('btn', s)} btn-outline" data-m>Edit</button>`],
    ['input', `<input class="${sized('input', s)}" value="Name" data-m>`],
    ['input wrapper', `<label class="${sized('input', s)}" style="width:10rem" data-m><input value="Search"></label>`],
    ['file input', `<input type="file" class="${sized('input', s)}" data-m>`],
    ['select', `<select class="${sized('select', s)}" data-m><option>One</option></select>`],
    ['textarea rows=1', `<textarea class="${sized('textarea', s)}" rows="1" data-m>Note</textarea>`],
    ['tab', `<div class="${sized('tabs', s)}" data-m><a class="tab tab-active">Tab</a></div>`],
  ];
}

const DENSITY_CLASS = { default: '', compact: 'density-compact', comfortable: 'density-comfortable', touch: 'density-touch' };

const row = (kind, density, s, items) =>
  `<div class="${kind}" data-row="${kind}" data-density="${density}" data-size="${s}">${items
    .map(([name, html]) => html.replace(/data-m(="[^"]*")?/, (m, v) => `data-m="${v ? v.slice(2, -1) : name}"`))
    .join('')}</div>`;

// Test scaffolding only: it lays rows out and never sets a height or a padding.
const HEAD = `<style>
  .h, .b { display: flex; gap: 8px; margin: 6px 0; flex-wrap: nowrap; }
  .h { align-items: center; }
  .b { align-items: baseline; }
  .b > * { align-self: baseline; }
  .h > *, .b > * { flex: none; }
  .h > .textarea, .b > .textarea { width: 8rem; }
</style>`;

const buildPage = (theme) =>
  page(theme, Object.entries(DENSITY_CLASS).map(([density, cls]) =>
    `<section class="${cls}">${SIZES.map((s) => row('h', density, s, heightItems(s)) + row('b', density, s, baselineItems(s))).join('\n')}</section>`,
  ).join('\n'), HEAD);

const MEASURE = `(() => {
  const rows = [...document.querySelectorAll('[data-row]')].map((r) => ({
    kind: r.dataset.row, density: r.dataset.density, size: r.dataset.size,
    items: [...r.querySelectorAll('[data-m]')].map((el) => {
      const box = el.getBoundingClientRect();
      const icon = el.querySelector(':scope > svg');
      return {
        name: el.dataset.m,
        h: box.height, w: box.width, top: box.top,
        text: 'text' in el.dataset ? parseFloat(getComputedStyle(el).fontSize) : null,
        square: 'square' in el.dataset,
        icon: icon ? icon.getBoundingClientRect().height : null,
      };
    }),
  }));
  return JSON.stringify(rows);
})()`;

const off = (a, b) => Math.abs(a - b) > TOLERANCE;
const px = (n) => `${Math.round(n * 100) / 100}px`;

/** Every failure in one theme's rows, as readable lines. */
function failuresOf(theme, rows) {
  const out = [];
  for (const { kind, density, size, items } of rows) {
    const [height, text] = SCALE[density][size];
    const where = `${theme} ${density} ${size}`;
    if (kind === 'h') {
      for (const it of items) {
        if (off(it.h, height)) out.push(`${where} ${it.name} — ${px(it.h)} tall, the scale says ${height}px`);
        if (it.text !== null && off(it.text, text)) out.push(`${where} ${it.name} — ${px(it.text)} text, the scale says ${text}px`);
        if (it.icon !== null && off(it.icon, text + 2)) out.push(`${where} ${it.name} — ${px(it.icon)} icon, expected ${text + 2}px`);
        if (it.square && off(it.w, it.h)) out.push(`${where} ${it.name} — ${px(it.w)} wide, ${px(it.h)} tall`);
      }
      const hs = items.map((i) => i.h);
      if (Math.max(...hs) - Math.min(...hs) > TOLERANCE) out.push(`${where} heights differ: ${items.map((i) => `${i.name} ${px(i.h)}`).join(', ')}`);
    } else {
      const tops = items.map((i) => i.top);
      if (Math.max(...tops) - Math.min(...tops) > TOLERANCE) {
        const ref = items[0].top;
        out.push(`${where} baselines differ: ${items.map((i) => `${i.name} ${i.top - ref >= 0 ? '+' : ''}${px(i.top - ref)}`).join(', ')}`);
      }
    }
  }
  return out;
}

test('controls share one height and one baseline at every size, theme and density', { timeout: 180000 }, async (t) => {
  const results = await inChrome(t, Object.fromEntries(THEMES.map((th) => [th, buildPage(th)])), MEASURE);
  if (!results) return;

  const failures = [];
  for (const [theme, rows] of Object.entries(results)) {
    // A page that rendered nothing would pass every check below.
    assert.equal(rows.length, Object.keys(SCALE).length * SIZES.length * 2, `${theme}: every row rendered`);
    failures.push(...failuresOf(theme, rows));
  }
  assert.deepEqual(failures, [], `\n${failures.join('\n')}\n`);
});
