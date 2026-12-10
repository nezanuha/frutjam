/**
 * Headless Chrome for the browser checks in scripts/*.test.mjs: render pages
 * against the built dist/frutjam.min.css and evaluate an expression in each.
 *
 * Plain Node and the DevTools protocol over the global WebSocket, so no
 * Puppeteer. Chrome is found on the usual paths or through CHROME_PATH; with
 * no Chrome, or no build, the calling test is skipped rather than failed.
 */
import { existsSync, mkdtempSync, writeFileSync, rmSync, readFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer } from 'node:net';

export const ROOT = new URL('../..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
export const CSS = join(ROOT, 'dist', 'frutjam.min.css');

/** A free port, so two runs on one machine do not collide. */
function freePort() {
  return new Promise((resolve, reject) => {
    const srv = createServer();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const { port } = srv.address();
      srv.close(() => resolve(port));
    });
  });
}

function findChrome() {
  const candidates = [
    process.env.CHROME_PATH,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    process.env.LOCALAPPDATA && join(process.env.LOCALAPPDATA, 'Google/Chrome/Application/chrome.exe'),
    '/usr/bin/google-chrome',
    '/usr/bin/google-chrome-stable',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  ].filter(Boolean);
  return candidates.find((p) => existsSync(p));
}

/** A page that loads the built CSS, for the given theme. */
export const page = (theme, body, head = '') => `<!doctype html><html data-theme="${theme}"><head><meta charset="utf-8">
<link rel="stylesheet" href="frutjam.min.css">${head}</head>
<body><div style="padding:16px">${body}</div></body></html>`;

/** Minimal CDP client: open a tab, point it at a file, evaluate, read back JSON. */
async function evaluate(dir, file, port, expression) {
  const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
  const tab = targets.find((t) => t.type === 'page');
  const ws = new WebSocket(tab.webSocketDebuggerUrl);
  let id = 0;
  const pending = new Map();
  ws.addEventListener('message', (e) => {
    const m = JSON.parse(e.data);
    if (m.id && pending.has(m.id)) {
      const p = pending.get(m.id);
      pending.delete(m.id);
      m.error ? p.reject(new Error(JSON.stringify(m.error))) : p.resolve(m.result);
    }
  });
  const send = (method, params = {}) =>
    new Promise((resolve, reject) => {
      const n = ++id;
      pending.set(n, { resolve, reject });
      ws.send(JSON.stringify({ id: n, method, params }));
    });
  await new Promise((r) => ws.addEventListener('open', r, { once: true }));
  await send('Page.enable');
  await send('Page.navigate', { url: `file:///${join(dir, file).replace(/\\/g, '/')}` });
  await new Promise((r) => setTimeout(r, 600));
  const { result, exceptionDetails } = await send('Runtime.evaluate', { expression, returnByValue: true });
  ws.close();
  if (exceptionDetails) throw new Error(`${file}: ${exceptionDetails.exception?.description ?? exceptionDetails.text}`);
  return JSON.parse(result.value);
}

/**
 * Render each page (name → HTML) in headless Chrome, evaluate `expression`
 * (which must return a JSON string) in each, and return the parsed results by
 * page name. Skips the test, returning null, when there is nothing to run on.
 */
export async function inChrome(t, pages, expression) {
  if (!existsSync(CSS)) {
    t.skip('dist/frutjam.min.css is missing — run npm run build first');
    return null;
  }
  const chrome = findChrome();
  if (!chrome) {
    t.skip('no Chrome found — set CHROME_PATH to run the browser checks');
    return null;
  }

  const dir = mkdtempSync(join(tmpdir(), 'frutjam-chrome-'));
  const port = await freePort();
  let proc;
  try {
    writeFileSync(join(dir, 'frutjam.min.css'), readFileSync(CSS));
    for (const [name, html] of Object.entries(pages)) writeFileSync(join(dir, `${name}.html`), html);

    proc = spawn(chrome, [
      '--headless', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
      `--remote-debugging-port=${port}`, `--user-data-dir=${join(dir, 'profile')}`,
      '--allow-file-access-from-files', 'about:blank',
    ], { stdio: 'ignore' });

    // Wait for the debugging endpoint rather than sleeping a fixed amount.
    for (let i = 0; i < 60; i++) {
      try { await fetch(`http://127.0.0.1:${port}/json/version`); break; } catch { await new Promise((r) => setTimeout(r, 250)); }
    }

    const results = {};
    for (const name of Object.keys(pages)) results[name] = await evaluate(dir, `${name}.html`, port, expression);
    return results;
  } finally {
    // Best effort, and never fatal. Windows keeps a lock on the browser
    // profile for a moment after the process dies, and a temp directory that
    // outlives the run is not a reason to fail a check.
    if (proc) {
      proc.kill();
      await new Promise((r) => { proc.once('exit', r); setTimeout(r, 3000); });
    }
    try { rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch {}
  }
}
