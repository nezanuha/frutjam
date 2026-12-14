/**
 * The breadcrumb separator has to point the way the reader reads: right in
 * left-to-right pages, left in right-to-left ones.
 *
 * It is a small box with two borders, rotated, so the chevron points toward
 * the corner where the two bordered sides meet, turned by the rotation. In
 * v1.10.0 the borders became logical (block-start and inline-end), which moves
 * the inline-end border to the left in RTL, but the RTL rotation stayed the
 * -135deg written for physical borders, and the chevron pointed down until
 * 2.5.1. This reads the compiled bundle and works the direction out for each
 * writing direction, the same way the browser draws it.
 *
 * Run: npm test   (after npm run build)
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import postcss from 'postcss';

const ROOT = new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const CSS = join(ROOT, 'dist', 'frutjam.min.css');

/** The ::before declarations of .breadcrumb-item, for one writing direction. */
function separator(root, dir) {
  const decls = {};
  root.walkRules((rule) => {
    if (!/^&?:{1,2}before$/.test(rule.selector)) return;
    let item = rule.parent;
    const rtl = item?.type === 'rule' && /rtl/.test(item.selector);
    if (rtl) item = item.parent;
    if (item?.type !== 'rule' || item.selector !== '.breadcrumb-item') return;
    if (rtl && dir !== 'rtl') return;
    rule.each((d) => { if (d.type === 'decl') decls[d.prop] = d.value; });
  });
  return decls;
}

/** Where the chevron points: 'right', 'left', 'up' or 'down'. */
function pointing(decls, dir) {
  const start = dir === 'rtl' ? [1, 0] : [-1, 0];
  const end = [-start[0], 0];
  const sides = {
    'border-top': [0, -1], 'border-block-start': [0, -1],
    'border-bottom': [0, 1], 'border-block-end': [0, 1],
    'border-left': [-1, 0], 'border-right': [1, 0],
    'border-inline-start': start, 'border-inline-end': end,
  };
  const [x, y] = Object.entries(sides)
    .filter(([prop]) => decls[prop] && !/^(0|none)\b/.test(decls[prop]))
    .reduce(([a, b], [, [dx, dy]]) => [a + dx, b + dy], [0, 0]);
  const deg = Number(/rotate\((-?[\d.]+)deg\)/.exec(decls.transform ?? '')?.[1] ?? 0);
  const r = (deg * Math.PI) / 180;
  // CSS rotates clockwise on screen, where y grows downward.
  const px = x * Math.cos(r) - y * Math.sin(r);
  const py = x * Math.sin(r) + y * Math.cos(r);
  if (Math.abs(py) > 0.2 * Math.abs(px)) return py > 0 ? 'down' : 'up';
  return px > 0 ? 'right' : 'left';
}

test('the breadcrumb separator points the reading direction in LTR and RTL', (t) => {
  if (!existsSync(CSS)) return t.skip('dist/frutjam.min.css is missing: run npm run build');
  const root = postcss.parse(readFileSync(CSS, 'utf8'));
  const ltr = separator(root, 'ltr');
  assert.ok(ltr.transform, 'no transform found on .breadcrumb-item::before');
  assert.equal(pointing(ltr, 'ltr'), 'right', `LTR: ${JSON.stringify(ltr)}`);
  const rtl = separator(root, 'rtl');
  assert.equal(pointing(rtl, 'rtl'), 'left', `RTL: ${JSON.stringify(rtl)}`);
});
