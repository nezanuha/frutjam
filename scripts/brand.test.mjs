/**
 * A theme from one brand color. A theme that sets only --scheme-color and
 * --color-primary gets everything else from src/base/tokens.css: the page,
 * the text, the grays, secondary and accent, black or white text on every
 * fill, and the eleven steps of each role. This measures that it works for
 * any brand, not only for the ones the built-in themes were tuned with: from
 * a near-black navy to a pale yellow, in light and dark.
 *
 *  - text on each fill, at rest and on hover: 4.5:1
 *  - role text, soft text and the text tiers on every surface: 4.5:1
 *  - role edges and the focus ring on every surface: 3:1
 *  - steps 700 to 950 on 50 and 100, 800 to 950 on 200 too: 4.5:1
 *  - steps 50 to 950 only ever get darker
 *
 * And the other way round: frutjam-classic keeps the 2.x steps, which were
 * shares of white and black, whatever the scale above does.
 *
 * In Chromium, Firefox and WebKit when they are installed: relative colors,
 * light-dark() and xyz are newer than the rest of the library's CSS.
 *
 * Run: npm test   (after npm run build)
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { CSS, COLOR_JS, ROOT, findChrome } from './lib/chrome.mjs';
import { launchEngine } from './lib/pointer.mjs';
import { compileBoth } from './lib/parity.mjs';

let pw = null;
try { pw = await import('playwright'); } catch {}
const ENGINES = process.env.WCAG_ENGINES?.split(',').map((e) => e.trim()) ?? ['chromium', 'firefox', 'webkit'];

const BRANDS = {
  navy: '#0b1f4d', indigo: 'oklch(0.51 0.23 272)', blue: '#1d4ed8', sky: '#38bdf8', teal: '#0f766e', green: '#16a34a', lime: '#a3e635',
  yellow: '#fde047', orange: '#f97316', red: '#dc2626', pink: '#ec4899', purple: '#7e22ce', brown: '#78350f', gray: '#6b7280', black: '#000', white: '#fff',
};
const ROLES = ['neutral', 'primary', 'secondary', 'accent', 'info', 'success', 'warning', 'error'];
const STEPS = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950];
const SURFACES = ['base', 'canvas', 'base-raised', 'base-sunken', 'base-soft'];

const themes = Object.entries(BRANDS).flatMap(([name, color]) => ['light', 'dark'].map((scheme) => ({ id: `${name}-${scheme}`, scheme, color })));
const css = themes.map((t) => `[data-theme="${t.id}"] { ${t.scheme === 'dark' ? '--scheme-color: dark; ' : ''}--color-primary: ${t.color}; }`).join('\n');
const html = `<!doctype html><html data-theme="light"><head><meta charset="utf-8"><style>FRUTJAM</style><style>@layer base { ${css} }</style></head><body>${themes.map((t) => `<div data-theme="${t.id}"><i></i></div>`).join('')}</body></html>`;

const MEASURE = `(() => {
  ${COLOR_JS}
  const ROLES = ${JSON.stringify(ROLES)}, STEPS = ${JSON.stringify(STEPS)}, SURFACES = ${JSON.stringify(SURFACES)};
  const out = {};
  for (const el of document.querySelectorAll('body > [data-theme]')) {
    const i = el.firstChild, bad = [];
    const get = (name) => { i.style.color = 'red'; i.style.color = 'var(' + name + ')'; return parse(getComputedStyle(i).color); };
    const check = (what, fg, bg, min) => { const r = ratio(over(fg, bg), bg); if (!(r >= min - 0.005)) bad.push(what + ' ' + r.toFixed(2) + ':1, needs ' + min); };
    const surfaces = Object.fromEntries(SURFACES.map((s) => [s, get('--color-' + s)]));
    for (const [s, bg] of Object.entries(surfaces)) {
      for (const t of ['on-base', 'on-base-muted', 'on-base-subtle']) check(t + ' on ' + s, get('--color-' + t), bg, 4.5);
      for (const r of ROLES) {
        check(r + '-text on ' + s, get('--color-' + r + '-text'), bg, 4.5);
        check(r + '-line on ' + s, get('--color-' + r + '-line'), bg, 3);
      }
      check('line-strong on ' + s, get('--color-line-strong'), bg, 3);
      check('ring on ' + s, get('--color-ring'), bg, 3);
    }
    for (const r of ROLES) {
      const on = get('--color-on-' + r);
      check('on-' + r, on, get('--color-' + r), 4.5);
      check('on-' + r + ' on hover', on, get('--color-' + r + '-active'), 4.5);
      check('on-' + r + '-soft', get('--color-on-' + r + '-soft'), get('--color-' + r + '-soft'), 4.5);
    }
    // Lightness as the eye has it: the contrast with black.
    const black = { r: 0, g: 0, b: 0, a: 1 };
    for (const r of ROLES.filter((r) => r !== 'neutral')) {
      const l = STEPS.map((s) => ratio(get('--color-' + r + '-' + s), black));
      for (let k = 1; k < l.length; k++) if (l[k] > l[k - 1] + 0.1) bad.push(r + '-' + STEPS[k] + ' is lighter than ' + r + '-' + STEPS[k - 1]);
    }
    for (const r of ROLES.filter((r) => r !== 'neutral')) for (const dark of [700, 800, 900, 950]) for (const light of dark > 700 ? [50, 100, 200] : [50, 100]) check(r + '-' + dark + ' on ' + light, get('--color-' + r + '-' + dark), get('--color-' + r + '-' + light), 4.5);
    const hex = (c) => [c.r, c.g, c.b].map((n) => Math.round(n));
    out[el.dataset.theme] = { bad, colors: Object.fromEntries(['--color-on-primary', '--color-base', '--color-secondary', '--color-accent', '--color-primary-300', '--color-primary-700', '--color-primary-active'].map((n) => [n, hex(get(n))])) };
  }
  return JSON.stringify(out);
})()`;

const seen = {};
for (const engine of ENGINES) {
  test(`a theme from one brand color holds its contrast, ${engine}`, { timeout: 60000 }, async (t) => {
    if (!pw || !existsSync(CSS)) return t.skip('playwright or the build is missing');
    const browser = await launchEngine(pw, engine, findChrome());
    if (!browser) return process.env.TEST_FULL ? assert.fail(`${engine} does not start`) : t.skip(`${engine} is not installed`);
    try {
      const page = await browser.newPage();
      await page.setContent(html.replace('FRUTJAM', () => readFileSync(CSS, 'utf8')));
      const result = JSON.parse(await page.evaluate(MEASURE));
      seen[engine] = result;
      const failures = Object.entries(result).flatMap(([id, r]) => r.bad.map((b) => `${id}: ${b}`));
      assert.equal(Object.keys(result).length, themes.length);
      assert.deepEqual(failures, [], `\n${failures.join('\n')}\n`);
    } finally {
      await browser.close();
    }
  });
}

test('the engines agree on the derived colors', (t) => {
  const [first, ...rest] = Object.entries(seen);
  if (!rest.length) return t.skip('one engine only');
  const off = [];
  for (const [engine, result] of rest) for (const [id, { colors }] of Object.entries(result)) for (const [name, rgb] of Object.entries(colors)) {
    const d = Math.max(...rgb.map((v, i) => Math.abs(v - first[1][id].colors[name][i])));
    if (d > 3) off.push(`${id} ${name}: ${first[0]} ${first[1][id].colors[name]}, ${engine} ${rgb}`);
  }
  assert.deepEqual(off, []);
});

test('frutjam-classic keeps the 2.x steps, in both builds', { timeout: 60000 }, async (t) => {
  if (!pw || !existsSync(CSS)) return t.skip('playwright or the build is missing');
  const builds = await compileBoth(ROOT, { classicTheme: true });
  const browser = await launchEngine(pw, 'chromium', findChrome());
  if (!browser) return t.skip('no Chrome');
  const MIX = { 50: ['white', 80], 100: ['white', 65], 200: ['white', 50], 300: ['white', 35], 400: ['white', 18], 600: ['black', 18], 700: ['black', 34], 800: ['black', 50], 900: ['black', 65], 950: ['black', 80] };
  try {
    for (const [build, sheet] of Object.entries(builds)) {
      const page = await browser.newPage();
      await page.setContent(`<style>${sheet}</style>${['', '-dark'].map((d) => `<div data-theme="frutjam-classic${d}"><i></i></div>`).join('')}`);
      const off = await page.evaluate((MIX) => [...document.querySelectorAll('[data-theme]')].flatMap((el) => ['primary', 'warning', 'error'].flatMap((role) => Object.entries(MIX).filter(([step, [shade, share]]) => {
        const color = (v) => { el.firstChild.style.color = v; return getComputedStyle(el.firstChild).color; };
        return color(`var(--color-${role}-${step})`) !== color(`color-mix(in oklch, ${shade} ${share}%, var(--color-${role}) ${100 - share}%)`);
      }).map(([step]) => `${el.dataset.theme} ${role}-${step}`))), MIX);
      assert.deepEqual(off, [], build);
      await page.close();
    }
  } finally {
    await browser.close();
  }
});
