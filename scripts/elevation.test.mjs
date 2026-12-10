/**
 * Elevation check: every floating and overlay component (and the raised
 * ones) resolves a real box-shadow, in every theme.
 *
 * A level is a custom property (--elevation-raised / -floating / -overlay,
 * src/base/tokens.css). A typo in a var() name, a theme that sets a level to
 * nothing, or a component rule that loses to another one all compute to
 * `none` with no error anywhere, so this renders the built stylesheet in
 * headless Chrome and reads `getComputedStyle` back. Each component must:
 *   - resolve a shadow that is not `none` and has a layer that can be seen;
 *   - resolve the same shadow as its level does on the same page, so a
 *     dropdown cannot quietly use the card level;
 *   - in a dark scheme, carry the top highlight that makes it visible on the
 *     dark canvas, where a black blur alone barely shows.
 *
 * Besides the built-in themes it renders a theme that sets only base and
 * on-base, light and dark, to cover the derived defaults custom themes get.
 *
 * Run: npm test   (after npm run build)
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { page, inChrome } from './lib/chrome.mjs';

const LEVELS = ['raised', 'floating', 'overlay'];

/** [name, level, markup]. The element to read carries data-probe, and data-pseudo for a pseudo-element. */
const COMPONENTS = [
  ['card', 'raised', '<div class="card" data-probe>Card</div>'],
  ['card-primary', 'raised', '<div class="card card-primary" data-probe>Card</div>'],
  ['tabs-box active tab', 'raised', '<div class="tabs tabs-box"><a class="tab tab-active" data-probe>One</a><a class="tab">Two</a></div>'],
  ['header-shadow', 'raised', '<header class="header header-shadow" data-probe></header>'],

  ['popover-content', 'floating', '<div class="popover"><button class="popover-toggle" popovertarget="p">Open</button><div id="p" class="popover-content" popover data-probe>Popover</div></div>'],
  ['tooltip-content', 'floating', '<div class="tooltip"><div class="tooltip-content" data-probe>Tip</div><button>Hover</button></div>'],
  ['tooltip data-tip', 'floating', '<div class="tooltip" data-tip="Tip" data-probe data-pseudo="::before"><button>Hover</button></div>'],
  ['combobox-list', 'floating', '<div class="combobox-open"><ul class="combobox-list" data-probe><li class="combobox-item">One</li></ul></div>'],
  ['select picker', 'floating', '<select class="select" data-probe data-pseudo="::picker(select)"><option>One</option></select>'],
  ['menu-horizontal dropdown', 'floating', '<ul class="menu menu-horizontal"><li><details><summary>Menu</summary><ul data-probe><li><a>Item</a></li></ul></details></li></ul>'],

  ['modal-content', 'overlay', '<dialog class="modal"><div class="modal-content" data-probe>Modal</div></dialog>'],
  ['drawer-content', 'overlay', '<dialog class="drawer"><div class="drawer-content" data-probe>Drawer</div></dialog>'],
  ['toast item', 'overlay', '<div class="toast"><div class="alert" data-probe>Saved</div></div>'],
];

/** Each utility must paint its level too (it adds Tailwind's empty ring layers around it). */
const UTILITIES = LEVELS.map((l) => [`shadow-${l}`, l, `<div class="shadow-${l}" data-probe data-utility>Box</div>`]);

const THEMES = {
  light: '', dark: '', snowberry: '', darkberry: '',
  // Only the two required colors: everything else, elevation included, is derived.
  'custom-light': '[data-theme="custom-light"] { --scheme-color: light; --color-base: oklch(0.99 0.01 90); --color-on-base: oklch(0.25 0.03 40); }',
  'custom-dark': '[data-theme="custom-dark"] { --scheme-color: dark; --color-base: oklch(0.2 0.02 160); --color-on-base: oklch(0.95 0.01 160); }',
};

const buildPage = (theme) => {
  const refs = LEVELS.map((l) => `<div data-ref="${l}" style="box-shadow: var(--elevation-${l})"></div>`).join('');
  const items = [...COMPONENTS, ...UTILITIES]
    .map(([name, level, html]) => `<section data-name="${name}" data-level="${level}">${html}</section>`)
    .join('\n');
  return page(theme, refs + items, THEMES[theme] ? `<style>${THEMES[theme]}</style>` : '');
};

const MEASURE = `(() => {
  const ctx = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true });
  // Any CSS color, oklch and oklab included, to [r, g, b, a] through the canvas.
  const rgba = (c) => {
    ctx.clearRect(0, 0, 1, 1);
    ctx.fillStyle = '#000'; ctx.fillStyle = c;
    ctx.fillRect(0, 0, 1, 1);
    return [...ctx.getImageData(0, 0, 1, 1).data];
  };
  const layers = (v) => {
    if (!v || v === 'none') return [];
    const out = []; let depth = 0, cur = '';
    for (const ch of v) {
      if (ch === '(') depth++; else if (ch === ')') depth--;
      if (ch === ',' && depth === 0) { out.push(cur.trim()); cur = ''; } else cur += ch;
    }
    out.push(cur.trim());
    // Chrome serializes the color first: everything before the first length.
    return out.map((l) => {
      const at = l.search(/(^|\\s)-?[\\d.]+px/);
      const [r, g, b, a] = rgba(l.slice(0, at).trim());
      return { raw: l, inset: /\\binset\\b/.test(l), r, g, b, a };
    });
  };
  const ref = {};
  for (const el of document.querySelectorAll('[data-ref]')) ref[el.dataset.ref] = getComputedStyle(el).boxShadow;
  const scheme = getComputedStyle(document.documentElement).colorScheme;
  const probes = [...document.querySelectorAll('section[data-name]')].map((s) => {
    const el = s.querySelector('[data-probe]');
    const pseudo = el.dataset.pseudo || null;
    let value;
    try { value = getComputedStyle(el, pseudo).boxShadow; } catch (e) { value = 'error: ' + e.message; }
    return { name: s.dataset.name, level: s.dataset.level, utility: 'utility' in el.dataset, pseudo, value, layers: layers(value) };
  });
  const refs = Object.fromEntries(Object.entries(ref).map(([k, v]) => [k, { value: v, layers: layers(v) }]));
  const picker = CSS.supports('appearance', 'base-select');
  return JSON.stringify({ scheme, refs, probes, picker });
})()`;

const visible = (layers) => layers.some((l) => l.a > 0);
const highlight = (layers) => layers.some((l) => l.inset && l.a > 0 && l.r + l.g + l.b > 600);

test('every floating and overlay component resolves a visible box-shadow in every theme', { timeout: 120000 }, async (t) => {
  const results = await inChrome(t, Object.fromEntries(Object.keys(THEMES).map((th) => [th, buildPage(th)])), MEASURE);
  if (!results) return;

  const failures = [];
  for (const [theme, { scheme, refs, probes, picker }] of Object.entries(results)) {
    const dark = /dark/.test(scheme);
    assert.equal(dark, /dark/.test(theme), `${theme} renders in the ${scheme} scheme`);

    for (const level of LEVELS) {
      const r = refs[level];
      if (!visible(r.layers)) failures.push(`${theme} --elevation-${level} — resolves to ${r.value}`);
      if (dark && !highlight(r.layers)) failures.push(`${theme} --elevation-${level} — no top highlight in a dark scheme: ${r.value}`);
    }

    for (const p of probes) {
      const key = `${theme} ${p.name}`;
      // Without base-select there is no styled picker to measure.
      if (p.pseudo === '::picker(select)' && !picker) continue;
      if (!visible(p.layers)) { failures.push(`${key} — box-shadow is ${p.value}`); continue; }
      const want = refs[p.level].value;
      // A utility composes Tailwind's (empty) ring layers before its own.
      const same = p.utility ? p.value.endsWith(want) : p.value === want;
      if (!same) failures.push(`${key} — not the ${p.level} level: ${p.value}`);
    }
  }
  assert.deepEqual(failures, [], `\n${failures.join('\n')}\n`);
});
