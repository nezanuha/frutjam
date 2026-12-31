/**
 * The previewed examples of the component doc pages, for the browser suites
 * that render every one of them (wcag.test.mjs, visual.mjs).
 */
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { basename, join } from 'node:path';
import { ROOT } from './chrome.mjs';

export const PAGES = join(ROOT, 'docs', 'src', 'content', 'docs', 'en', 'components');
const PUBLIC = join(ROOT, 'docs', 'public');

/** Every component page, by name. */
export const componentPages = (dir = PAGES) => readdirSync(dir).filter((f) => f.endsWith('.mdx')).map((f) => basename(f, '.mdx')).sort();

/** Every previewed html example on a component's doc page, with the preview's own class. */
export function examples(name, dir = PAGES) {
  const text = readFileSync(join(dir, `${name}.mdx`), 'utf8').replace(/\r\n/g, '\n');
  const out = [];
  for (const m of text.matchAll(/<Snippet([^>]*)>([\s\S]*?)<\/Snippet>/g)) {
    if (/view="code"/.test(m[1])) continue;
    const html = /```html\n([\s\S]*?)```/.exec(m[2]);
    if (!html) continue;
    out.push({ cls: /class="([^"]*)"/.exec(m[1])?.[1] ?? '', html: html[1] });
  }
  return out;
}

/** Pictures in the examples come from the docs' own public folder; nothing else is fetched. */
export async function routeAssets(ctx) {
  await ctx.route('**/*', (route) => {
    const url = new URL(route.request().url());
    if (url.hostname === 'cdn.frutjam.com') {
      const file = join(PUBLIC, decodeURIComponent(url.pathname));
      if (existsSync(file)) return route.fulfill({ path: file });
    }
    if (url.protocol === 'data:' || url.protocol === 'about:') return route.continue();
    return route.abort();
  });
}
