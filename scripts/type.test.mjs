/**
 * The type scale, as rendered: every heading and body class in headless
 * Chrome, through the CDN bundle and through `@plugin "frutjam"`, read back
 * with getComputedStyle.
 *
 *  1. heading-xs … heading-9xl and heading-1 … heading-6 render at their size,
 *     at weight 600, with the line height and letter spacing of their step
 *     (src/base/tokens.css); a level renders exactly as the size it stands
 *     for (heading-1 as heading-4xl, … heading-6 as heading-md).
 *  2. The bigger the heading, the tighter its tracking and line height:
 *     never looser than the step below, never past -0.025em.
 *  3. Arabic-script and right-to-left headings keep normal letter spacing
 *     (lang="ar", "fa", "ur", dir="rtl" on the heading or an ancestor),
 *     and keep their size, weight and line height.
 *  4. The tokens are the API: setting --heading-weight or a level's tokens on
 *     an ancestor, as a theme does, restyles the heading.
 *  5. para, para-helper and para-caption render at the body, helper and
 *     caption sizes, the small two in on-base-muted and on-base-subtle at
 *     4.5:1 or more.
 *
 * Run: npm test   (after npm run build)
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import postcss from 'postcss';
import tailwindcss from '@tailwindcss/postcss';
import { ROOT, page, inChrome, COLOR_JS } from './lib/chrome.mjs';

const THEMES = ['light', 'dark', 'snowberry', 'darkberry'];

// step → [px, line height, tracking in em], as specified in src/base/tokens.css
const STEPS = {
  xs: [12, 1.5, 0], sm: [14, 1.45, -0.003], md: [16, 1.4, -0.006], lg: [18, 1.35, -0.01],
  xl: [20, 1.3, -0.014], '2xl': [24, 1.25, -0.019], '3xl': [30, 1.2, -0.021], '4xl': [36, 1.15, -0.022],
  '5xl': [48, 1.08, -0.024], '6xl': [60, 1.05, -0.025], '7xl': [72, 1, -0.025], '8xl': [96, 1, -0.025], '9xl': [128, 1, -0.025],
};
const LEVELS = { 1: '4xl', 2: '3xl', 3: '2xl', 4: 'xl', 5: 'lg', 6: 'md' };
const BODY = { para: [16, 1.6], 'para-helper': [13, 1.45], 'para-caption': [12, 1.4] };

function body() {
  const h = (cls, probe, attrs = '') => `<h2 class="${cls}" data-probe="${probe}" ${attrs}>Quarterly revenue report</h2>`;
  return [
    h('heading', 'heading'),
    ...Object.keys(STEPS).map((s) => h(`heading-${s}`, `heading-${s}`)),
    ...Object.keys(LEVELS).map((n) => h(`heading-${n}`, `heading-${n}`)),
    // Arabic script and right-to-left text: no letter spacing.
    h('heading-1', 'rtl.lang-ar', 'lang="ar"').replace('Quarterly revenue report', 'تقرير الإيرادات الفصلي'),
    h('heading-5xl', 'rtl.lang-fa', 'lang="fa"').replace('Quarterly revenue report', 'گزارش درآمد فصلی'),
    h('heading-3', 'rtl.lang-ur', 'lang="ur"'),
    h('heading-2', 'rtl.dir', 'dir="rtl"'),
    `<div dir="rtl">${h('heading-4xl', 'rtl.ancestor')}</div>`,
    `<div lang="ar">${h('heading-2xl', 'rtl.lang-ancestor')}</div>`,
    // The tokens, set the way a theme would set them.
    `<div style="--heading-weight: 700; --heading-1-size: 3rem; --heading-1-tracking: -0.03em; --heading-1-leading: 1.05">${h('heading-1', 'override.heading-1')}</div>`,
    // Body roles, with the tokens they must match.
    ...Object.keys(BODY).map((c) => `<p class="${c}" data-probe="${c}">The quick brown fox jumps over the lazy dog.</p>`),
    '<i data-probe="token.muted" style="display:block;width:8px;height:8px;background-color:var(--color-on-base-muted)"></i>',
    '<i data-probe="token.subtle" style="display:block;width:8px;height:8px;background-color:var(--color-on-base-subtle)"></i>',
  ].join('\n');
}

const MEASURE = `(() => {
  ${COLOR_JS}
  const out = [];
  for (const el of document.querySelectorAll('[data-probe]')) {
    const cs = getComputedStyle(el);
    const size = parseFloat(cs.fontSize);
    const fill = backdrop(el.parentElement);
    const text = parse(cs.color);
    out.push({
      probe: el.dataset.probe,
      size,
      weight: cs.fontWeight,
      leading: +(parseFloat(cs.lineHeight) / size).toFixed(3),
      tracking: cs.letterSpacing === 'normal' ? 'normal' : +(parseFloat(cs.letterSpacing) / size).toFixed(4),
      color: text,
      bg: parse(cs.backgroundColor),
      contrast: +ratio(over(text, fill), fill).toFixed(2),
    });
  }
  return JSON.stringify(out);
})()`;

async function pluginStylesheet() {
  const plugin = join(ROOT, 'dist', 'plugin.js');
  if (!existsSync(plugin)) return null;
  const classes = [...new Set([...body().matchAll(/class="([^"]+)"/g)].flatMap((m) => m[1].split(/\s+/)))].join(' ');
  const input = `@import "tailwindcss";\n@plugin "${pathToFileURL(plugin).href}" { logs: false; }\n@source inline("${classes}");`;
  const { css } = await postcss([tailwindcss({ base: ROOT, optimize: false })]).process(input, { from: join(ROOT, 'type-plugin.css') });
  return css;
}

let cached;
async function results(t) {
  cached ??= (async () => {
    const pages = Object.fromEntries(THEMES.map((th) => [th, page(th, body())]));
    const bundle = await inChrome(t, pages, MEASURE);
    if (!bundle) return null;
    const stylesheet = await pluginStylesheet();
    const viaPlugin = stylesheet ? await inChrome(t, pages, MEASURE, { stylesheet }) : {};
    const all = { ...bundle, ...Object.fromEntries(Object.entries(viaPlugin).map(([th, r]) => [`${th} @plugin`, r])) };
    return Object.fromEntries(Object.entries(all).map(([th, probes]) => [th, new Map(probes.map((p) => [p.probe, p]))]));
  })();
  return cached;
}

const report = (title, failures) =>
  assert.deepEqual(failures, [], `\n  ${failures.length} ${title}\n\n  ${failures.slice(0, 60).join('\n  ')}\n`);

const near = (a, b, tolerance) => Math.abs(a - b) <= tolerance;

test('every heading class renders its size, weight 600, and the leading and tracking of its step', { timeout: 180000 }, async (t) => {
  const r = await results(t);
  if (!r) return;
  const failures = [];
  for (const [theme, m] of Object.entries(r)) {
    const expect = (probe, [px, leading, tracking]) => {
      const p = m.get(probe), at = `${theme} ${probe}`;
      if (!near(p.size, px, 0.01)) failures.push(`${at}: ${p.size}px, expected ${px}px`);
      if (p.weight !== '600') failures.push(`${at}: weight ${p.weight}, expected 600`);
      if (!near(p.leading, leading, 0.005)) failures.push(`${at}: line height ${p.leading}, expected ${leading}`);
      const em = p.tracking === 'normal' ? 0 : p.tracking;
      if (!near(em, tracking, 0.0006)) failures.push(`${at}: tracking ${p.tracking}em, expected ${tracking}em`);
    };
    expect('heading', STEPS.md);
    for (const [s, spec] of Object.entries(STEPS)) expect(`heading-${s}`, spec);
    for (const [n, s] of Object.entries(LEVELS)) {
      expect(`heading-${n}`, STEPS[s]);
      const a = m.get(`heading-${n}`), b = m.get(`heading-${s}`);
      for (const k of ['size', 'weight', 'leading', 'tracking']) if (a[k] !== b[k]) failures.push(`${theme} heading-${n} ${k} ${a[k]} ≠ heading-${s} ${b[k]}`);
    }
  }
  report('heading measurement(s) off', failures);
});

test('tracking and leading tighten as the size grows, never past -0.025em', { timeout: 180000 }, async (t) => {
  const r = await results(t);
  if (!r) return;
  const failures = [];
  for (const [theme, m] of Object.entries(r)) {
    const steps = Object.keys(STEPS).map((s) => ({ s, ...m.get(`heading-${s}`) }));
    for (let i = 1; i < steps.length; i++) {
      const a = steps[i - 1], b = steps[i];
      if (b.tracking > a.tracking) failures.push(`${theme} heading-${b.s} tracks looser (${b.tracking}em) than heading-${a.s} (${a.tracking}em)`);
      if (b.leading > a.leading) failures.push(`${theme} heading-${b.s} leads looser (${b.leading}) than heading-${a.s} (${a.leading})`);
    }
    for (const p of steps) if (p.tracking < -0.025) failures.push(`${theme} heading-${p.s} tracks ${p.tracking}em, past -0.025em`);
  }
  report('scale problem(s)', failures);
});

test('Arabic-script and right-to-left headings keep normal letter spacing', { timeout: 180000 }, async (t) => {
  const r = await results(t);
  if (!r) return;
  const failures = [];
  const of = { 'rtl.lang-ar': 'heading-1', 'rtl.lang-fa': 'heading-5xl', 'rtl.lang-ur': 'heading-3', 'rtl.dir': 'heading-2', 'rtl.ancestor': 'heading-4xl', 'rtl.lang-ancestor': 'heading-2xl' };
  for (const [theme, m] of Object.entries(r)) {
    for (const [probe, twin] of Object.entries(of)) {
      const p = m.get(probe), ltr = m.get(twin), at = `${theme} ${probe}`;
      if (p.tracking !== 'normal' && p.tracking !== 0) failures.push(`${at}: letter spacing ${p.tracking}em, expected normal`);
      for (const k of ['size', 'weight', 'leading']) if (p[k] !== ltr[k]) failures.push(`${at}: ${k} ${p[k]} differs from ${twin} ${ltr[k]}`);
    }
    // and the left-to-right twins do have their negative tracking
    if (!(m.get('heading-1').tracking < 0)) failures.push(`${theme} heading-1 has no negative tracking to turn off`);
  }
  report('RTL problem(s)', failures);
});

test('the type tokens restyle a heading when set as a theme would', { timeout: 180000 }, async (t) => {
  const r = await results(t);
  if (!r) return;
  const failures = [];
  for (const [theme, m] of Object.entries(r)) {
    const p = m.get('override.heading-1'), at = `${theme} override`;
    if (p.weight !== '700') failures.push(`${at}: weight ${p.weight}, expected 700 from --heading-weight`);
    if (!near(p.size, 48, 0.01)) failures.push(`${at}: ${p.size}px, expected 48px from --heading-1-size`);
    if (!near(p.tracking, -0.03, 0.0006)) failures.push(`${at}: tracking ${p.tracking}em, expected -0.03em from --heading-1-tracking`);
    if (!near(p.leading, 1.05, 0.005)) failures.push(`${at}: line height ${p.leading}, expected 1.05 from --heading-1-leading`);
  }
  report('token override problem(s)', failures);
});

test('para, para-helper and para-caption: body, helper and caption sizes, in their text tiers', { timeout: 180000 }, async (t) => {
  const r = await results(t);
  if (!r) return;
  const failures = [];
  const dist = (a, b) => Math.hypot(a.r - b.r, a.g - b.g, a.b - b.b);
  for (const [theme, m] of Object.entries(r)) {
    for (const [cls, [px, leading]] of Object.entries(BODY)) {
      const p = m.get(cls), at = `${theme} ${cls}`;
      if (!near(p.size, px, 0.01)) failures.push(`${at}: ${p.size}px, expected ${px}px`);
      if (!near(p.leading, leading, 0.005)) failures.push(`${at}: line height ${p.leading}, expected ${leading}`);
    }
    for (const [cls, tier] of [['para-helper', 'token.muted'], ['para-caption', 'token.subtle']]) {
      const p = m.get(cls), token = m.get(tier).bg;
      if (dist(p.color, token) > 3) failures.push(`${theme} ${cls}: color is not --color-on-base-${tier.slice(6)}`);
      if (p.contrast < 4.5) failures.push(`${theme} ${cls}: ${p.contrast}:1, needs 4.5:1`);
    }
  }
  report('body text problem(s)', failures);
});
