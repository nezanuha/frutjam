/**
 * A rating's size class reaches its stars.
 *
 * rating-xs … xl set --rate--size on the .rating; each .rate item reads it.
 * Until 2.5.2 every item also declared --rate--size: 1.5rem itself, which
 * shadowed the container's value, so every size drew 24px stars. The check
 * reads the built stylesheet: no item rule may declare the size, the item
 * must read it with the default as fallback, and each size class must set it.
 *
 * Run: npm test   (after npm run build)
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import postcss from 'postcss';

const ROOT = new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const SIZES = { xs: '1rem', sm: '1.25rem', md: '1.5rem', lg: '2rem', xl: '2.5rem' };

/** Every declaration of every rule whose selector is exactly `selector`, by property, whitespace removed (the build minifies). */
function declarations(css, selector) {
  const out = {};
  postcss.parse(css).walkRules((rule) => {
    if (rule.selectors.includes(selector)) rule.each((d) => { if (d.type === 'decl') (out[d.prop] ??= []).push(d.value.replace(/\s+/g, '')); });
  });
  return out;
}

test('rating sizes reach the stars', () => {
  const css = readFileSync(join(ROOT, 'dist', 'components', 'rating.css'), 'utf8');
  const item = declarations(css, '.rate');
  assert.ok(item.height, '.rate rule found');
  assert.equal(item['--rate--size'], undefined, '.rate must not declare --rate--size: it would shadow the size set on .rating');
  assert.deepEqual(item.height, ['var(--rate--size,1.5rem)']);
  assert.deepEqual(item.width, ['var(--rate--width,var(--rate--size,1.5rem))']);
  for (const [size, value] of Object.entries(SIZES)) {
    assert.deepEqual(declarations(css, `.rating-${size}`)['--rate--size'], [value], `rating-${size}`);
  }
  assert.deepEqual(declarations(css, '.rating-half')['--rate--width'], ['calc(var(--rate--size,1.5rem)/2)']);
});
