/**
 * The size the READMEs and the docs give for the prebuilt stylesheet stays
 * within 10% of the build.
 *
 * `import 'frutjam/css'`, and the CDN link to it, is dist/frutjam.components.css.
 * Its size is stated in a handful of places, in every language the page has,
 * and a figure typed into prose goes stale as soon as components are added.
 * This gzips the built file at zlib's default level, counts 1 KB as 1024
 * bytes, and checks every figure against it.
 *
 * Every place that states the size is listed in PLACES, and each must state
 * it at least once: a sentence reworded until this test no longer finds the
 * figure fails here instead of going stale unseen. In these files a size
 * written "KB" ("Ko" in French) is this one; the markdown editor's sizes on
 * the homepage are written "kB" and are not checked.
 *
 * Run: npm test   (after npm run build)
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { ROOT } from './lib/chrome.mjs';

const BUNDLE = join(ROOT, 'dist', 'frutjam.components.css');
const TOLERANCE = 0.1;

const DOCS = join(ROOT, 'docs', 'src');
const PLACES = [
  'README.md',
  'README.npm.md',
  'docs/src/lib/home-copy.ts',
  'docs/src/content/blog/daisyui-css-only-alternative-tailwind-components.md',
  ...readdirSync(join(DOCS, 'content', 'docs')).map((lang) => `docs/src/content/docs/${lang}/docs/installation.mdx`),
  ...readdirSync(join(DOCS, 'data', 'i18n')).filter((f) => f.endsWith('.json')).map((f) => `docs/src/data/i18n/${f}`),
];

/** Every size in KB that a text states: "38 KB", "38KB", "38 Ko". */
export const statedSizes = (text) =>
  [...text.matchAll(/(?<![\d.])(\d+(?:\.\d+)?)\s?(?:KB|Ko)(?![A-Za-z])/g)].map((m) => Number(m[1]));

/** What is wrong with the sizes a file states, given the built size in KB. */
export function sizeProblems(file, text, builtKb) {
  const sizes = statedSizes(text);
  if (!sizes.length) return [`${file}: states no size; reword it back, or take it out of PLACES`];
  return sizes
    .filter((kb) => Math.abs(kb - builtKb) / builtKb > TOLERANCE)
    .map((kb) => `${file}: says ${kb} KB, the build is ${builtKb.toFixed(1)} KB gzipped`);
}

test('the stated size of frutjam/css is within 10% of the build, everywhere it is stated', () => {
  assert.ok(existsSync(BUNDLE), `${BUNDLE} is missing: run npm run build first`);
  const builtKb = gzipSync(readFileSync(BUNDLE)).length / 1024;
  const problems = PLACES.flatMap((file) => sizeProblems(file, readFileSync(join(ROOT, file), 'utf8'), builtKb));
  assert.deepEqual(problems, []);
});

test('a stale figure, a figure the test cannot see, and a figure in kB are told apart', () => {
  assert.deepEqual(statedSizes('every component, 38 KB gzipped; 38KB; 38 Ko compressés; 49 kB'), [38, 38, 38]);
  assert.deepEqual(sizeProblems('a', 'it is 38 KB gzipped', 37.7), []);
  assert.deepEqual(sizeProblems('a', 'it is 30 KB gzipped', 37.7), ['a: says 30 KB, the build is 37.7 KB gzipped']);
  assert.match(sizeProblems('a', 'it is small', 37.7)[0], /states no size/);
});
