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
import { CHROMIUM_ARGS, POINTER_JS, assertDesktopPointer, findChrome } from './pointer.mjs';

export { findChrome };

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

/** A page that loads the built CSS, for the given theme. */
export const page = (theme, body, head = '') => `<!doctype html><html data-theme="${theme}"><head><meta charset="utf-8">
<link rel="stylesheet" href="frutjam.min.css">${head}</head>
<body><div style="padding:16px">${body}</div></body></html>`;

/**
 * Minimal CDP client: open a tab, point it at a file, evaluate, read back JSON.
 *
 * With `states` (name → pseudo-classes), the expression runs once per state,
 * after CSS.forcePseudoState has forced those pseudo-classes on every element
 * that matches `force`, with globalThis.__state set to the state's name.
 * `media` emulates media features, e.g. prefers-reduced-motion.
 */
async function evaluate(dir, file, port, expression, { states, force = '[data-probe]', media } = {}) {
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
  await send('Emulation.setEmulatedMedia', { features: media ?? [] });
  await send('Page.navigate', { url: `file:///${join(dir, file).replace(/\\/g, '/')}` });
  await new Promise((r) => setTimeout(r, 600));
  const run = async (expr) => {
    const { result, exceptionDetails } = await send('Runtime.evaluate', { expression: expr, returnByValue: true });
    if (exceptionDetails) throw new Error(`${file}: ${exceptionDetails.exception?.description ?? exceptionDetails.text}`);
    return JSON.parse(result.value);
  };
  try {
    // A big page can take longer than that: wait until it is parsed and styled.
    for (let i = 0; i < 100; i++) {
      if (await run(`JSON.stringify(document.readyState !== 'loading' && location.protocol === 'file:' && [...document.querySelectorAll('link[rel=stylesheet]')].every((l) => l.sheet))`)) break;
      await new Promise((r) => setTimeout(r, 100));
    }
    // Hover styles exist only under (hover: hover): a run without a mouse
    // stops here rather than report every hover style as missing.
    assertDesktopPointer(await run(`JSON.stringify(${POINTER_JS})`), 'Chrome');
    if (!states) return await run(expression);
    await send('DOM.enable');
    await send('CSS.enable');
    const { root } = await send('DOM.getDocument', { depth: -1 });
    const { nodeIds } = await send('DOM.querySelectorAll', { nodeId: root.nodeId, selector: force });
    const out = {};
    for (const [name, pseudo] of Object.entries(states)) {
      await Promise.all(nodeIds.map((nodeId) => send('CSS.forcePseudoState', { nodeId, forcedPseudoClasses: pseudo })));
      out[name] = await run(`globalThis.__state = ${JSON.stringify(name)};\n${expression}`);
    }
    return out;
  } finally {
    ws.close();
  }
}

/**
 * Render each page (name → HTML) in headless Chrome, evaluate `expression`
 * (which must return a JSON string) in each, and return the parsed results by
 * page name; with `options.states`, by page name and then state name (see
 * evaluate). `options.stylesheet` replaces dist/frutjam.min.css. Skips the
 * test, returning null, when there is nothing to run on.
 */
export async function inChrome(t, pages, expression, options) {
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
    // options.stylesheet: CSS text to serve in place of the CDN bundle, such as
    // a build through the Tailwind JS plugin.
    writeFileSync(join(dir, 'frutjam.min.css'), options?.stylesheet ?? readFileSync(CSS));
    for (const [name, html] of Object.entries(pages)) writeFileSync(join(dir, `${name}.html`), html);

    proc = spawn(chrome, [
      '--headless', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
      `--remote-debugging-port=${port}`, `--user-data-dir=${join(dir, 'profile')}`,
      '--allow-file-access-from-files', ...CHROMIUM_ARGS, 'about:blank',
    ], { stdio: ['ignore', 'ignore', 'pipe'] });
    let said = '';
    let ended = '';
    proc.stderr.on('data', (d) => { said = (said + d).slice(-2000); });
    proc.on('error', (e) => { ended = e.message; });
    proc.on('exit', (code, signal) => { ended ||= `it exited with ${signal ?? `code ${code}`}`; });

    // Wait for the debugging endpoint rather than sleeping a fixed amount. A
    // Chrome that never answers is the failure to report, not the fetch.
    let up = false;
    for (let i = 0; i < 60 && !up; i++) {
      if (ended && i < 52) i = 52;
      try { await fetch(`http://127.0.0.1:${port}/json/version`); up = true; } catch { await new Promise((r) => setTimeout(r, 250)); }
    }
    if (!up) throw new Error(`Chrome did not start (${chrome}): ${ended || 'no answer on its debugging port'}\n${said}`);

    const results = {};
    for (const name of Object.keys(pages)) results[name] = await evaluate(dir, `${name}.html`, port, expression, options);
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

/**
 * Color math for page-side expressions, as source to splice into one. Computed
 * colors come back in whatever space the author wrote (oklch, color-mix...),
 * so a canvas resolves them to the sRGB bytes a person actually sees.
 *   parse(css) → {r,g,b,a} straight alpha     over(fg, bg) → composite
 *   ratio(a, b) → WCAG contrast               backdrop(el) → opaque color
 *   behind el: every background from el up to the page, composited
 */
export const COLOR_JS = `
  const ctx = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  const conv = document.createElement('i');
  document.documentElement.append(conv);
  /*
   * Relative color syntax first: the browser converts to sRGB in floats. The
   * canvas is premultiplied 8-bit, so a 5% tint comes back with channels
   * hundreds out once the alpha is divided off.
   */
  const parse = (c) => {
    if (!c) return null;
    conv.style.color = '';
    conv.style.color = 'color(from ' + c + ' srgb r g b / alpha)';
    // "color(srgb r g b)" or "color(srgb r g b / a)"; split, as this source sits in a template literal.
    const v = conv.style.color ? getComputedStyle(conv).color : '';
    if (v.startsWith('color(srgb ') && v.endsWith(')')) {
      const [r, g, b, , a] = v.slice(11, -1).split(' ');
      const k = (n) => Math.min(255, Math.max(0, +n * 255));
      if ([r, g, b].every((n) => Number.isFinite(+n))) return { r: k(r), g: k(g), b: k(b), a: a === undefined ? 1 : +a };
    }
    ctx.clearRect(0, 0, 1, 1);
    ctx.fillStyle = '#000';
    ctx.fillStyle = c;
    ctx.fillRect(0, 0, 1, 1);
    const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data;
    const alpha = a / 255;
    return alpha === 0 ? { r: 0, g: 0, b: 0, a: 0 } : { r: r / alpha, g: g / alpha, b: b / alpha, a: alpha };
  };
  const over = (fg, bg) => ({
    r: fg.r * fg.a + bg.r * (1 - fg.a),
    g: fg.g * fg.a + bg.g * (1 - fg.a),
    b: fg.b * fg.a + bg.b * (1 - fg.a),
    a: 1,
  });
  const lum = ({ r, g, b }) => {
    const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
  };
  const ratio = (a, b) => {
    const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
    return (hi + 0.05) / (lo + 0.05);
  };
  const backdrop = (el) => {
    let acc = { r: 255, g: 255, b: 255, a: 1 };
    const stack = [];
    for (let n = el; n; n = n.parentElement) stack.push(parse(getComputedStyle(n).backgroundColor) ?? { r: 0, g: 0, b: 0, a: 0 });
    for (let i = stack.length - 1; i >= 0; i--) if (stack[i].a > 0) acc = over(stack[i], acc);
    return acc;
  };
`;
