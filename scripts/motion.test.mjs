/**
 * Motion and layers read tokens (src/base/tokens.css), checked two ways.
 *
 * In the source: no component writes a transition duration or a page-level
 * z-index by hand, so changing a token changes every component.
 *
 * In Chrome, with every example of every component page and dialogs open:
 * under prefers-reduced-motion nothing transitions or animates, in the page's
 * theme and in one that sets its own durations. Loaders keep moving, slowly,
 * as a loader that stands still says nothing.
 *
 * Run: npm test   (after npm run build)
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import postcss from 'postcss';
import { ROOT, page, inChrome } from './lib/chrome.mjs';
import { componentPages, examples } from './lib/examples.mjs';

const files = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(join(dir, e.name)) : e.name.endsWith('.css') ? [join(dir, e.name)] : []));
const decls = (prop) => files(join(ROOT, 'src', 'components')).flatMap((f) => {
  const out = [];
  postcss.parse(readFileSync(f, 'utf8')).walkDecls(prop, (d) => { out.push({ at: `${relative(ROOT, f)}:${d.source.start.line}`, value: d.value }); });
  return out;
});

test('every transition reads the motion tokens', () => {
  // A delay is not motion: the 75ms before a tooltip shows, and 0s.
  const found = decls(/^transition(-duration)?$/).filter((d) => /(^|[\s,(])[\d.]+m?s\b/.test(d.value.replace(/(var\(--motion-ease\)) (75ms|0s)/g, '$1').replace(/background-position 0s/g, '')));
  assert.deepEqual(found.map((d) => `${d.at} ${d.value}`), []);
});

test('every page-level layer reads a --z token; numbers stay between -1 and 10, inside a component', () => {
  const found = decls('z-index').filter((d) => !/^var\(--z-(header|popover|overlay|toast|tooltip)\)$/.test(d.value) && !(+d.value >= -1 && +d.value <= 10));
  assert.deepEqual(found.map((d) => `${d.at} ${d.value}`), []);
});

test('the layers are in order', async (t) => {
  const names = ['header', 'popover', 'overlay', 'toast', 'tooltip'];
  const r = await inChrome(t, { light: page('light', '<div class="app-shell"><header class="app-shell-header"></header></div>') }, `JSON.stringify(${JSON.stringify(names)}.map((n) => +getComputedStyle(document.documentElement).getPropertyValue('--z-' + n)))`);
  if (!r) return;
  const z = r.light;
  for (let i = 1; i < z.length; i++) assert.ok(z[i] > z[i - 1], `--z-${names[i]} (${z[i]}) is over --z-${names[i - 1]} (${z[i - 1]})`);
  assert.ok(z[0] < 50, 'the header is under Tailwind\'s z-50');
});

const MOVING = `JSON.stringify((() => {
  const out = [];
  for (const el of document.querySelectorAll('dialog')) try { el.show(); } catch {}
  for (const el of document.querySelectorAll('[data-page] *')) for (const pseudo of ['', '::before', '::after', '::backdrop', '::details-content', '::file-selector-button']) {
    const cs = getComputedStyle(el, pseudo || undefined);
    if (pseudo === '::before' || pseudo === '::after') if (cs.content === 'none') continue;
    const secs = (v) => Math.max(...v.split(',').map((s) => parseFloat(s) * (s.trim().endsWith('ms') ? 0.001 : 1)));
    const name = () => el.closest('[data-page]').dataset.page + ': ' + el.localName + '.' + [...el.classList].join('.') + pseudo;
    const time = cs.transitionProperty === 'none' ? 0 : secs(cs.transitionDuration);
    const wait = cs.transitionProperty === 'none' ? 0 : Math.max(0, secs(cs.transitionDelay));
    if (time > 0 || wait > 0) out.push(['transition', name(), time + wait]);
    if (cs.animationName !== 'none' && cs.animationPlayState !== 'paused') out.push(['animation', name(), secs(cs.animationDuration)]);
  }
  return out;
})())`;

test('nothing moves under prefers-reduced-motion, loaders aside', { timeout: 120000 }, async (t) => {
  const body = componentPages().map((n) => `<div data-page="${n}">${examples(n).map((e) => e.html.replace(/<script[\s\S]*?<\/script>/g, '').replace(/ (src|srcset|poster)="[^"]*"/g, '')).join('\n')}</div>`).join('\n');
  const own = '<style>[data-theme] { --motion-fast: 1s; --motion-medium: 1s; --motion-slow: 1s }</style>';
  const pages = { default: page('light', body), 'own durations': page('light', body, own) };
  const [moving, still] = [await inChrome(t, pages, MOVING), await inChrome(t, pages, MOVING, { media: [{ name: 'prefers-reduced-motion', value: 'reduce' }] })];
  if (!moving) return;
  // The same probe sees plenty of motion without the preference.
  assert.ok(moving.default.length > 200, `${moving.default.length} moving parts`);
  assert.ok(moving['own durations'].some(([, , s]) => s >= 1), 'a theme can set the durations');
  for (const [theme, rows] of Object.entries(still)) {
    const loaders = rows.filter(([kind, name]) => kind === 'animation' && /\.(btn-)?loading\b/.test(name));
    assert.deepEqual([...new Set(rows.filter((r) => !loaders.includes(r)).map((r) => r.join(' ')))], [], theme);
    assert.ok(loaders.length > 0 && loaders.every(([, , s]) => s >= 3), `${theme}: loaders turn slowly`);
  }
});
