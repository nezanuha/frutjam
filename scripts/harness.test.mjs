/**
 * Every browser test starts its browser through the shared harness:
 * launchEngine (scripts/lib/pointer.mjs) with Playwright, inChrome
 * (scripts/lib/chrome.mjs) without.
 *
 * A test that started Playwright's own Chromium passed on every laptop and
 * stopped the release of 4.0.0-beta.3: CI has Google Chrome and no Chromium
 * of Playwright's. The launch failed, the harness returned null without a
 * word, and the cleanup crashed on it, so the log named neither.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from './lib/chrome.mjs';
import { CHROMIUM_ARGS, findChrome, launchEngine } from './lib/pointer.mjs';

const HARNESS = ['scripts/lib/pointer.mjs', 'scripts/lib/chrome.mjs', 'scripts/harness.test.mjs'];
const files = ['scripts', 'scripts/lib', 'docs/scripts', 'test', 'test/unit', 'packages/migrate']
  .flatMap((dir) => {
    try { return readdirSync(join(ROOT, dir)).map((f) => `${dir}/${f}`); } catch { return []; }
  })
  .filter((f) => /\.m?js$/.test(f) && !HARNESS.includes(f));
const sources = new Map(files.map((f) => [f, readFileSync(join(ROOT, f), 'utf8')]));

/** What is wrong with the way a file starts a browser: [line, problem]. */
function problems(source) {
  const code = source.replace(/\/\*[\s\S]*?\*\/|(^|\s)\/\/.*/g, (m) => m.replace(/[^\n]/g, ' '));
  const out = [];
  const find = (re, problem) => {
    for (const m of code.matchAll(re)) out.push([code.slice(0, m.index).split('\n').length, problem]);
  };
  find(/\.(launch|launchServer|launchPersistentContext|connectOverCDP)\s*\(/g, 'starts a browser itself: use launchEngine from scripts/lib/pointer.mjs');
  find(/google-chrome|chrome\.exe|remote-debugging-port/g, 'looks for Chrome itself: use findChrome or inChrome from scripts/lib/chrome.mjs');
  find(/\blaunchEngine\((?:[^(),]|\([^()]*\))*,(?:[^(),]|\([^()]*\))*,/g, 'tells launchEngine which browser to use: it finds the system Chrome itself');
  for (const [, name] of code.matchAll(/(\w+)\s*=\s*(?:[\w\s&|]*\()?\s*await launchEngine\(/g)) {
    find(new RegExp(`\\b${name}\\.close\\(`, 'g'), `closes ${name} unguarded: write ${name}?.close(), so the log shows the failed launch`);
  }
  return out;
}

test('every browser test starts its browser through the shared harness', () => {
  const found = [...sources].flatMap(([f, source]) => problems(source).map(([line, what]) => `${f}:${line} ${what}`));
  assert.deepEqual(found, [], `\n  ${found.join('\n  ')}\n`);
  const users = [...sources.values()].filter((s) => s.includes('launchEngine('));
  assert.ok(users.length >= 8, `the scan sees the browser tests: ${users.length}`);
});

test('that check catches each way around it', () => {
  const count = (source) => problems(source).length;
  assert.equal(count('const b = await pw.chromium.launch({ args: [] });'), 1);
  assert.equal(count('const b = await pw.chromium.launchPersistentContext(dir);'), 1);
  assert.equal(count("spawn('/usr/bin/google-chrome', ['--headless'])"), 1);
  assert.equal(count("const b = await launchEngine(pw, 'chromium', findChrome());"), 1);
  assert.equal(count("const browser = await launchEngine(pw, 'chromium');\ntry {} finally { await browser.close(); }"), 1);
  assert.equal(count("browser = pw && (await launchEngine(pw, 'chromium'));\nafter(() => browser.close());"), 1);
  assert.equal(count("// never pw.chromium.launch()\nconst browser = await launchEngine(pw, 'chromium');\nawait browser?.close();"), 0);
});

/** A Playwright whose engines all fail to start, and what each was asked. */
function broken(message) {
  const asked = {};
  const engine = (name) => ({ launch: async (options) => { asked[name] = options; throw new Error(message); } });
  return { pw: { chromium: engine('chromium'), firefox: engine('firefox'), webkit: engine('webkit') }, asked };
}

async function withCI(value, fn) {
  const before = process.env.CI;
  if (value) process.env.CI = value;
  else delete process.env.CI;
  try {
    return await fn();
  } finally {
    if (before === undefined) delete process.env.CI;
    else process.env.CI = before;
  }
}

test('a failed launch says why', async () => {
  const crash = broken('libnss3.so: cannot open shared object file').pw;
  for (const ci of ['', 'true']) {
    await withCI(ci, () => assert.rejects(launchEngine(crash, 'webkit'), /webkit did not start: libnss3\.so/));
  }
  const missing = broken("browserType.launch: Executable doesn't exist at /root/.cache/ms-playwright/firefox").pw;
  assert.equal(await withCI('', () => launchEngine(missing, 'firefox')), null, 'on a laptop, an engine that is not installed is a skip');
  await withCI('true', () => assert.rejects(launchEngine(missing, 'firefox'), /firefox did not start: it is not installed on this CI runner/));
});

test('Chromium is the system Chrome, with a mouse, drawing in software, without the test asking for it', async () => {
  const { pw, asked } = broken('stop');
  await assert.rejects(launchEngine(pw, 'chromium'), /stop/);
  assert.deepEqual(asked.chromium.args, CHROMIUM_ARGS);
  assert.ok(CHROMIUM_ARGS.includes('--disable-gpu'));
  assert.equal(asked.chromium.executablePath, findChrome());
});
