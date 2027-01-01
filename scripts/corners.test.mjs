/**
 * Corner sizes, by role. Everything of one kind has the same corners: a
 * control reads --radius-field (8px), a surface --radius-box (12px) and an
 * overlay --radius-overlay (14px), all multiples of the theme's
 * --border-radius (src/base/tokens.css). A badge is fully round, like a tag,
 * and a badge-square or badge-circle is as wide as it is tall at every size.
 *
 * Rendered through the Tailwind plugin in headless Chrome, as the way back to
 * the 2.x corners is a class of Tailwind's (rounded-2xl), with the default
 * theme's radius and with a theme twice as round, because -rounded and the
 * nested corners are sums that only a browser works out.
 *
 * Run: npm test   (after npm run build)
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { ROOT, page, inChrome } from './lib/chrome.mjs';
import { compile } from './lib/visual.mjs';

const ROUND = 'round';
/** [name, markup with data-m on the element to measure, px at --border-radius 4px]. */
const ITEMS = [
  ...['btn', 'input', 'select', 'textarea'].map((c) => [c, `<${{ btn: 'button', input: 'input', select: 'select', textarea: 'textarea' }[c]} class="${c}" data-m></${{ btn: 'button', select: 'select', textarea: 'textarea' }[c] ?? 'p'}>`, 8]),
  ['alert', '<div class="alert" data-m>Saved</div>', 8],
  ['card', '<div class="card" data-m>Text</div>', 12],
  ['table', '<table class="table" data-m><tr><td>1</td></tr></table>', 12],
  ['menu', '<ul class="menu" data-m><li>One</li></ul>', 12],
  ['menu-item, half its menu', '<ul class="menu"><li><a class="menu-item" data-m>One</a></li></ul>', 6],
  ['popover-content', '<div class="popover"><div class="popover-content" data-m>One</div></div>', 12],
  ['combobox-list', '<div class="combobox"><ul class="combobox-list" data-m><li class="combobox-item">One</li></ul></div>', 12],
  ['combobox-item, the list less its padding', '<div class="combobox"><ul class="combobox-list"><li class="combobox-item" data-m>One</li></ul></div>', 6],
  ['stats', '<div class="stats" data-m><div class="stat">1</div></div>', 12],
  ['banner-inset', '<div class="banner banner-inset" data-m>One</div>', 12],
  ['code-block', '<div class="code-block" data-m><pre class="code-block-code"><code>1</code></pre></div>', 12],
  ['empty-state-dashed', '<div class="empty-state empty-state-dashed" data-m>None</div>', 12],
  ['rich-text pre', '<div class="rich-text"><pre data-m><code>1</code></pre></div>', 12],
  ['modal-content', '<dialog class="modal" open style="position:static"><div class="modal-content" data-m>One</div></dialog>', 14],
  ['drawer-bottom', '<dialog class="drawer drawer-bottom" open><div class="drawer-content" data-m>One</div></dialog>', 14],
  ['tag', '<span class="tag" data-m>One</span>', ROUND],
  ...['', 'xs', 'sm', 'md', 'lg', 'xl', '2xl'].flatMap((s) => {
    const cls = s ? `badge badge-${s}` : 'badge';
    return [
      [cls, `<span class="${cls}" data-m>One</span>`, ROUND],
      [`${cls} badge-square`, `<span class="${cls} badge-square" data-m>1</span>`, 8],
      // At most 40% of the badge's height, so the small ones stop short of 12px.
      [`${cls} badge-rounded`, `<span class="${cls} badge-rounded" data-m>One</span>`, { xs: 8, sm: 9.4 }[s] ?? 12],
      [`${cls} badge-pill`, `<span class="${cls} badge-pill" data-m>One</span>`, ROUND],
      [`${cls} badge-circle`, `<span class="${cls} badge-circle" data-m>1</span>`, ROUND],
      ...['square', 'circle'].map((shape) => [`${cls} badge-${shape} with an icon`, `<span class="${cls} badge-${shape}" data-m><svg width="16" height="16"></svg></span>`, shape === 'square' ? 8 : ROUND]),
    ];
  }),
  ['badge badge-square badge-rounded', '<span class="badge badge-square badge-rounded" data-m>1</span>', 12],
  // The way back to the 2.x corners that the migration guide gives.
  ...[['card', '<div class="card rounded-2xl" data-m>One</div>', 16], ['table', '<table class="table rounded-2xl" data-m><tr><td>1</td></tr></table>', 16], ['menu', '<ul class="menu rounded-2xl" data-m><li>One</li></ul>', 16],
    ['popover-content', '<div class="popover"><div class="popover-content rounded-field" data-m>One</div></div>', 8], ['combobox-list', '<div class="combobox"><ul class="combobox-list rounded-field" data-m></ul></div>', 8],
    ['modal-content', '<dialog class="modal" open style="position:static"><div class="modal-content rounded-2xl" data-m>One</div></dialog>', 16], ['drawer-bottom', '<dialog class="drawer drawer-bottom" open><div class="drawer-content rounded-t-field" data-m>One</div></dialog>', 8],
    ['badge', '<span class="badge rounded-field" data-m>One</span>', 8]].map(([n, html, px]) => [`2.x corners: ${n}`, html, px]),
  ['rounded-field', '<div class="rounded-field" data-m>One</div>', 8],
  ['rounded-box', '<div class="rounded-box" data-m>One</div>', 12],
  ['rounded-overlay', '<div class="rounded-overlay" data-m>One</div>', 14],
];

const body = ITEMS.map(([name, html]) => `<div data-item="${name}">${html}</div>`).join('\n');
const READ = `JSON.stringify([...document.querySelectorAll('[data-item]')].map((item) => {
  const el = item.querySelector('[data-m]'), cs = getComputedStyle(el), r = el.getBoundingClientRect();
  return [item.dataset.item, parseFloat(cs.borderTopLeftRadius), Math.min(r.width, r.height), Math.max(r.width, r.height)];
}))`;

test('corners follow the role of a component', async (t) => {
  const results = await inChrome(t, {
    default: page('light', body),
    'twice as round': page('light', body, '<style>[data-theme] { --border-radius: 0.5rem !important }</style>'),
  }, READ, { stylesheet: await compile(join(ROOT, 'dist', 'plugin.js'), [{ cls: '', html: body }]) });
  if (!results) return;
  const failures = [];
  for (const [theme, rows] of Object.entries(results)) {
    assert.equal(rows.length, ITEMS.length, 'every item rendered');
    for (const [i, [name, radius, shortest, longest]] of rows.entries()) {
      if (/badge-(square|circle)/.test(name) && longest - shortest > 0.5) failures.push(`${theme}: ${name} is ${shortest} by ${longest}px, expected 1:1`);
      if (/badge-(square|circle)/.test(name) && shortest < 17) failures.push(`${theme}: ${name} is only ${shortest}px`);
      const want = ITEMS[i][2];
      if (want === ROUND) {
        if (radius < shortest / 2) failures.push(`${theme}: ${name} has ${radius}px corners, expected fully round`);
      } else if (theme === 'default') {
        if (Math.abs(radius - want) > 0.05) failures.push(`${name} has ${radius}px corners, expected ${want}px`);
      } else if (!name.startsWith('combobox-item') && !name.startsWith('2.x corners') && !name.includes('badge-rounded') && Math.abs(radius - want * 2) > 0.05) {
        failures.push(`${theme}: ${name} has ${radius}px corners, expected ${want * 2}px`);
      } else if (name.includes('badge-rounded') && radius < 16) {
        failures.push(`${theme}: ${name} has ${radius}px corners, fewer than a control's 16px`);
      }
    }
  }
  assert.deepEqual(failures, [], `\n${failures.join('\n')}\n`);
});
