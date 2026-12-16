/**
 * Every browser the tests use reports a desktop with a mouse: (hover: hover),
 * (pointer: fine), and the any- forms. Without one, every @media (hover: hover)
 * rule is off and the hover checks in states, wcag and shell fail by the
 * hundred, or pass for the wrong reason. This names the cause in one line.
 *
 * Headless Chrome on a Linux CI runner finds no mouse; scripts/lib/pointer.mjs
 * tells each engine it has one. On CI (CI=true, as GitHub Actions sets) an
 * engine that is not installed fails here instead of being skipped.
 */
import { test, after } from 'node:test';
import { existsSync } from 'node:fs';
import { CSS, findChrome, inChrome, page } from './lib/chrome.mjs';
import { POINTER_JS, launchEngine } from './lib/pointer.mjs';

let pw = null;
try { pw = await import('playwright'); } catch {}
const CI = Boolean(process.env.CI);

test('the CDP harness (scripts/lib/chrome.mjs) runs Chrome with a mouse', async (t) => {
  if (CI && !findChrome()) throw new Error('no Chrome on CI: the states, contrast and sizing checks would all be skipped');
  if (CI && !existsSync(CSS)) throw new Error('dist/ is not built on CI: run npm run build before the browser checks');
  // inChrome itself throws when the page reports no mouse.
  const result = await inChrome(t, { probe: page('light', '<button class="btn">Hover</button>') }, `JSON.stringify(${POINTER_JS})`);
  if (result) t.diagnostic(`Chrome: ${JSON.stringify(result.probe)}`);
});

const open = [];
after(async () => { for (const b of open) await b.close().catch(() => {}); });

for (const engine of ['chromium', 'firefox', 'webkit']) {
  test(`Playwright ${engine} runs with a mouse`, async (t) => {
    if (!pw) {
      if (CI) throw new Error('playwright is not installed on CI');
      return t.skip('playwright is not installed');
    }
    // launchEngine throws when the engine starts without a mouse.
    const browser = await launchEngine(pw, engine, engine === 'chromium' ? findChrome() : undefined);
    if (!browser) {
      if (CI) throw new Error(`${engine} is not installed on CI: npx playwright install --with-deps ${engine}`);
      return t.skip(`${engine} is not installed: npx playwright install ${engine}`);
    }
    open.push(browser);
    const p = await browser.newPage();
    t.diagnostic(`${engine}: ${JSON.stringify(await p.evaluate(POINTER_JS))}`);
  });
}
