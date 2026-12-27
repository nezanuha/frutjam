/**
 * ⌘K and Ctrl+K open search on every page type and at every width, in the
 * built site: `npm run build`, then `npm test`.
 *
 * The site is served from dist/ the way the host serves it (pages are built as
 * button.html and linked as /components/button) and driven in the installed
 * Chrome through Playwright, which comes from the repo root's devDependencies.
 * Without a build, Playwright or Chrome the tests are skipped with the reason:
 * CI runs `npm test` before the build, so there they skip.
 *
 * Each page and width checks that both shortcuts open the search dialog with
 * the field focused, that Escape closes it, that a visible search button
 * opens it too, and on a phone that the shortcut works over the open
 * navigation drawer. The Markdown editor keeps its own Ctrl+K, which opens
 * its link dialog.
 */
import assert from 'node:assert/strict';
import { createReadStream, existsSync, readdirSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { after, before, describe, test } from 'node:test';

const DIST = join(dirname(fileURLToPath(import.meta.url)), '..', 'dist');

let pw = null;
try { pw = await import('playwright'); } catch {}

const CHROME = [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  process.env.LOCALAPPDATA && join(process.env.LOCALAPPDATA, 'Google/Chrome/Application/chrome.exe'),
  '/usr/bin/google-chrome',
  '/usr/bin/google-chrome-stable',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
].filter(Boolean).find((p) => existsSync(p));

const why = !existsSync(join(DIST, 'index.html'))
  ? 'no build: run `npm run build` first'
  : !pw
    ? 'Playwright is not installed: run `npm ci` in the repo root'
    : !CHROME
      ? 'no Chrome found: set CHROME_PATH'
      : null;

const firstPost = () => {
  if (!existsSync(join(DIST, 'blog'))) return null;
  const file = readdirSync(join(DIST, 'blog')).find((f) => f.endsWith('.html'));
  return file && `/blog/${file.replace(/\.html$/, '')}`;
};

// One page of each type, and a translated one.
const PAGES = {
  home: '/',
  component: '/components/button',
  docs: '/docs/installation',
  block: '/blocks/docs-layout',
  plugin: '/plugins/markdown-editor',
  category: '/components',
  blog: '/blog',
  post: firstPost(),
  product: '/products/cherry',
  legal: '/terms',
  error: '/404',
  translated: '/ja/docs/installation',
};

const WIDTHS = { phone: 375, tablet: 768, desktop: 1280 };

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.wasm': 'application/wasm',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
};

/** dist/ as the host serves it: /a/b is a/b.html, a folder's page is its index.html. */
function serve(req, res) {
  const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^([/\\])+/, '');
  const candidates = [path, `${path}.html`, join(path, 'index.html')].map((p) => join(DIST, p));
  const file = candidates.find((p) => p.startsWith(DIST) && existsSync(p) && statSync(p).isFile());
  const status = file ? 200 : 404;
  const body = file ?? join(DIST, '404.html');
  res.writeHead(status, { 'content-type': TYPES[extname(body)] ?? 'application/octet-stream' });
  createReadStream(body).pipe(res);
}

/** The search dialog's state: open, its field focused, and on top of the page. */
const SEARCH_STATE = `(() => {
  const modal = document.getElementById('searchModal');
  const input = document.getElementById('search-input');
  if (!modal || !input) return { open: false, focused: false, onTop: false };
  const r = input.getBoundingClientRect();
  const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
  return { open: modal.open, focused: document.activeElement === input, onTop: modal.contains(hit) };
})()`;

describe('⌘K and Ctrl+K open search', { skip: why ?? false }, () => {
  let server;
  let origin;
  let browser;

  before(async () => {
    server = createServer(serve);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    origin = `http://127.0.0.1:${server.address().port}`;
    browser = await pw.chromium.launch({ executablePath: CHROME });
  });

  after(async () => {
    await browser?.close();
    await new Promise((resolve) => server?.close(resolve) ?? resolve());
  });

  const state = (page) => page.evaluate(SEARCH_STATE);
  const opened = async (page) => {
    await page.waitForFunction(() => document.getElementById('searchModal')?.open === true, null, { timeout: 5000 });
    // The field is focused on the next frame.
    await page.waitForFunction(() => document.activeElement?.id === 'search-input', null, { timeout: 2000 });
    return state(page);
  };
  const closed = async (page) => {
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.getElementById('searchModal')?.open, null, { timeout: 2000 });
  };

  for (const [width, px] of Object.entries(WIDTHS)) {
    for (const [type, path] of Object.entries(PAGES)) {
      test(`${type} (${path}) at ${width} width`, { skip: path ? false : 'no blog post in the build' }, async () => {
        const page = await browser.newPage({ viewport: { width: px, height: 800 } });
        try {
          await page.goto(origin + path, { waitUntil: 'load' });

          for (const keys of ['Control+k', 'Meta+k', 'Control+K']) {
            await page.locator('body').click({ position: { x: 1, y: 1 } }).catch(() => {});
            await page.keyboard.press(keys);
            assert.deepEqual(await opened(page), { open: true, focused: true, onTop: true }, `${keys} opens search with the field focused`);
            await closed(page);
          }

          // A search button is on screen at this width, and opens it too.
          const visible = page.locator('[data-site-search]:visible');
          assert.ok((await visible.count()) > 0, 'a search button is visible');
          await visible.first().click();
          assert.deepEqual(await opened(page), { open: true, focused: true, onTop: true }, 'the search button opens search');
          await closed(page);

          // On a phone, over the open navigation drawer.
          const toggle = page.locator('.app-shell-toggle[popovertarget="site-nav"]:visible').first();
          if (width === 'phone' && (await toggle.count())) {
            await toggle.click();
            await page.waitForFunction(() => document.getElementById('site-nav')?.matches(':popover-open'));
            await page.keyboard.press('Control+k');
            assert.deepEqual(await opened(page), { open: true, focused: true, onTop: true }, 'Ctrl+K opens search over the drawer');
            await closed(page);
          }
        } finally {
          await page.close();
        }
      });
    }
  }

  test('the Markdown editor keeps Ctrl+K for a link', async () => {
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    try {
      await page.goto(`${origin}/plugins/markdown-editor`, { waitUntil: 'load' });
      const editor = page.locator('textarea.mte-hybrid').first();
      await editor.click();
      await page.keyboard.press('Control+a');
      await page.keyboard.type('docs');
      await page.keyboard.press('Control+a');
      await page.keyboard.press('Control+k');
      await page.waitForTimeout(300);
      assert.equal((await state(page)).open, false, 'search stays closed in the editor');
      assert.ok(await page.locator('dialog.markdown-modal[open]').count(), 'the editor opens its link dialog');
      await page.keyboard.press('Escape');

      // Outside the editor, the same page opens search.
      await page.locator('main h1').first().click();
      await page.keyboard.press('Control+k');
      assert.equal((await opened(page)).open, true, 'Ctrl+K outside the editor opens search');
    } finally {
      await page.close();
    }
  });
});
