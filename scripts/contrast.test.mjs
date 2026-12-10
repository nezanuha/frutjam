/**
 * Everything a user has to read or see has to stand out from what it sits on.
 *
 * `tag-soft` and `tag-outline` drew their label in a surface color for eight
 * months, across nine releases, because nothing checked. The two tests beside
 * this one would not have caught it: the token existed and resolved, it was
 * simply the wrong one. The only thing that catches a color being legal and
 * unreadable is measuring the contrast.
 *
 * Two tests share one browser harness:
 *
 *  1. Variant labels: every tag/badge/btn/alert style in every color, 4.5:1.
 *  2. Tokens and control boundaries: the semantic text tokens at 4.5:1 on
 *     every surface, line-strong and the focus ring at 3:1 (WCAG 1.4.11), and
 *     the real controls measured as rendered: input/textarea/select borders,
 *     the checkbox ring, the radio outline, the toggle track and thumb, the
 *     range track and thumb, placeholders, and the components whose secondary
 *     text used to be a hand-mixed gray. Every role's on- color on its fill at
 *     rest, on hover (-active) and soft; base text on every interaction fill;
 *     and a floor on how far canvas, sunken and (dark) raised step from base.
 *
 * Why a browser: the themes are built from `oklch()`, `color-mix()` and
 * `light-dark()`, resolved through a cascade of custom properties. Nothing
 * short of a rendering engine will tell you what a label actually comes out
 * as, so this loads the built stylesheet in headless Chrome and reads back
 * `getComputedStyle`. With no Chrome to be found the tests skip rather than
 * fail, so a contributor without one is not blocked.
 *
 * KNOWN is for pairs that fail today — it keeps the test honest about what is
 * broken while still failing the build on anything newly broken. Entries
 * should be deleted, not added.
 *
 * Run: npm test   (after npm run build)
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, writeFileSync, rmSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer } from 'node:net';

const ROOT = new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const CSS = join(ROOT, 'dist', 'frutjam.min.css');

/** The themes a consumer can set, light and dark of each family. */
const THEMES = ['light', 'dark', 'snowberry', 'darkberry'];

/**
 * Themes this suite deliberately does not measure, each with the reason.
 * Every theme defined under src/theme has to be in THEMES or here; the last
 * test in this file fails on one that is in neither, so a theme cannot dodge
 * the contrast checks by omission.
 */
const EXCLUDED_THEMES = {
  // The 2.x palette, opt-in through `classicTheme: true`, deprecated and
  // removed in 4.0. It fails WCAG AA by design: it reproduces the colors 3.0
  // replaced for that reason. Not in any default bundle.
  'frutjam-classic': 'deprecated 2.x palette, does not meet WCAG AA',
  'frutjam-classic-dark': 'deprecated 2.x palette, does not meet WCAG AA',
};

/** The semantic palette, plus the colourless default every component has. */
const COLORS = ['', 'primary', 'secondary', 'accent', 'neutral', 'info', 'success', 'warning', 'error'];
const ROLES = COLORS.filter(Boolean);

/**
 * The components whose job is to show a label, and the style variants that
 * repaint them. `''` is the component with no style modifier at all, which is
 * the case `tag-soft` broke.
 */
const COMPONENTS = [
  { base: 'tag', tag: 'span', styles: ['', 'soft', 'outline'] },
  { base: 'badge', tag: 'span', styles: ['', 'soft', 'outline', 'dashed', 'ghost'] },
  { base: 'btn', tag: 'button', styles: ['', 'soft', 'outline', 'dashed', 'ghost'] },
  { base: 'alert', tag: 'div', styles: ['', 'soft', 'outline', 'dashed', 'ghost'] },
];

/**
 * Pairs that do not meet AA today. Each one is a bug that predates this test;
 * the list exists so the test can be switched on without a flag day, and every
 * line in it is a thing to fix. Never add to it to make a build pass — a new
 * entry means something just became unreadable.
 */
const KNOWN = new Set([]);

const WCAG_AA_NORMAL_TEXT = 4.5;
const WCAG_NON_TEXT = 3;
/** Minimum luminance ratio between base and the surfaces around it. */
const SURFACE_STEP = 1.04;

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

const page = (theme, body) => `<!doctype html><html data-theme="${theme}"><head><meta charset="utf-8">
<link rel="stylesheet" href="frutjam.min.css"></head>
<body><div style="padding:16px">${body}</div></body></html>`;

// ── Test 1 page: every component, in every style, in every colour ─────────

function buildLabelPage(theme) {
  const cells = [];
  for (const { base, tag, styles } of COMPONENTS) {
    for (const style of styles) {
      for (const color of COLORS) {
        const classes = [base, style && `${base}-${style}`, color && `${base}-${color}`].filter(Boolean);
        const id = [base, style || 'plain', color || 'default'].join('.');
        // The alert keeps its label in a child, as its markup requires.
        const inner = base === 'alert' ? '<span class="alert-content">Label text</span>' : 'Label text';
        cells.push(`<${tag} class="${classes.join(' ')}" data-probe="${id}" data-fg="color" data-min="${WCAG_AA_NORMAL_TEXT}">${inner}</${tag}>`);
      }
    }
  }
  return page(theme, cells.join('\n'));
}

// ── Test 2 page: tokens and control boundaries on every surface ──────────

/** Where content sits. base-soft only carries text that is meant to sit on a fill. */
const SURFACES = ['base', 'base-raised', 'canvas', 'base-sunken'];
const TEXT_TOKENS = ['on-base', 'on-base-muted', 'on-base-subtle', ...ROLES.map((r) => `${r}-text`)];

function buildBoundaryPage(theme) {
  const T = WCAG_AA_NORMAL_TEXT, N = WCAG_NON_TEXT;
  const probe = (id, fg, min, extra = '') => `data-probe="${id}" data-fg="${fg}" data-min="${min}" ${extra}`;
  const swatch = 'style="display:block;width:12px;height:12px;background-color:var(--c)"';
  const groups = [];

  for (const s of SURFACES) {
    const on = `on ${s}`;
    const cells = [];

    for (const tok of TEXT_TOKENS) {
      cells.push(`<span ${probe(`text ${tok} ${on}`, 'color', T)} style="color:var(--color-${tok})">Aa</span>`);
    }
    for (const tok of ['line-strong', 'ring']) {
      cells.push(`<i ${probe(`${tok} ${on}`, 'bg', N)} ${swatch.replace('var(--c)', `var(--color-${tok})`)}></i>`);
    }

    // Controls, measured as rendered.
    cells.push(`<input class="input" aria-label="x" ${probe(`input border ${on}`, 'border', N)}>`);
    cells.push(`<input class="input" aria-label="x" placeholder="Placeholder" ${probe(`input placeholder ${on}`, 'placeholder', T)}>`);
    cells.push(`<textarea class="textarea" aria-label="x" ${probe(`textarea border ${on}`, 'border', N)}></textarea>`);
    cells.push(`<textarea class="textarea" aria-label="x" placeholder="Placeholder" ${probe(`textarea placeholder ${on}`, 'placeholder', T)}></textarea>`);
    cells.push(`<select class="select" aria-label="x" ${probe(`select border ${on}`, 'border', N)}><option>One</option></select>`);
    // The checkbox draws its edge as the second box-shadow.
    cells.push(`<input type="checkbox" class="checkbox" aria-label="x" ${probe(`checkbox edge ${on}`, 'shadow:1', N)}>`);
    cells.push(`<input type="radio" class="radio" aria-label="x" ${probe(`radio edge ${on}`, 'outline', N)}>`);
    cells.push(`<input type="checkbox" class="toggle" aria-label="x" ${probe(`toggle track ${on}`, 'bg', N)}>`);
    cells.push(`<input type="checkbox" class="toggle" aria-label="x" ${probe(`toggle thumb vs track ${on}`, 'before-bg', N, 'data-against="self"')}>`);
    // A range's track and thumb are -webkit- pseudo-elements that
    // getComputedStyle cannot reach, so read the two tokens it paints them with.
    cells.push(`<div class="range"><i ${probe(`range track ${on}`, 'bg', N)} ${swatch.replace('var(--c)', 'var(--color-on-range)')}></i></div>`);
    cells.push(`<div class="range"><div style="padding:4px;background-color:var(--color-on-range)"><i ${probe(`range thumb vs track ${on}`, 'bg', N)} ${swatch.replace('var(--c)', 'var(--color-range)')}></i></div></div>`);

    // Secondary text that used to be a hand-mixed gray.
    cells.push(`<div class="stat"><div class="stat-title" ${probe(`stat-title ${on}`, 'color', T)}>Title</div><div class="stat-desc" ${probe(`stat-desc ${on}`, 'color', T)}>Desc</div></div>`);
    cells.push(`<a class="breadcrumb-link" href="#" ${probe(`breadcrumb-link ${on}`, 'color', T)}>Crumb</a>`);
    cells.push(`<div class="timeline-start" ${probe(`timeline-start ${on}`, 'color', T)}>2024</div>`);
    cells.push(`<ul class="steps"><li class="step"><span ${probe(`step label ${on}`, 'color', T)}>Step</span></li></ul>`);

    groups.push(`<section style="background-color:var(--color-${s});padding:8px">${cells.join('\n')}</section>`);
  }

  // Every role's text on its fill: at rest, on hover (the -active step a
  // filled button moves to) and in its soft form.
  const pairs = [];
  for (const r of ROLES) {
    for (const [fill, ink, label] of [
      [r, `on-${r}`, `${r}`],
      [`${r}-active`, `on-${r}`, `${r}-active (hover)`],
      [`${r}-soft`, `on-${r}-soft`, `${r}-soft`],
    ]) {
      pairs.push(`<div style="background-color:var(--color-${fill})"><span ${probe(`on-role on ${label}`, 'color', T)} style="color:var(--color-${ink})">Aa</span></div>`);
    }
  }
  // Base text on the fills a row or control moves through.
  for (const fill of ['base-soft', 'base-active', 'base-hover', 'base-pressed', 'base-selected']) {
    pairs.push(`<div style="background-color:var(--color-${fill})"><span ${probe(`on-base on ${fill}`, 'color', T)} style="color:var(--color-on-base)">Aa</span></div>`);
  }
  groups.push(`<section style="padding:8px">${pairs.join('\n')}</section>`);

  // Surfaces have to step visibly from base. A WCAG ratio is a blunt measure
  // for this, so the floor is low; it catches a step that collapsed to nothing.
  // A raised surface is lighter than base only in a dark theme; in a light
  // one it is white like base and lifts with a shadow instead.
  const dark = theme === 'dark' || theme === 'darkberry';
  const steps = ['canvas', 'base-sunken', ...(dark ? ['base-raised'] : [])];
  groups.push(`<section style="padding:8px;background-color:var(--color-base)">${steps
    .map((s) => `<i ${probe(`surface step ${s} vs base`, 'bg', SURFACE_STEP)} ${swatch.replace('var(--c)', `var(--color-${s})`)}></i>`)
    .join('\n')}</section>`);

  // Placeholder and muted text also have to survive a filled control.
  groups.push(`<section style="padding:8px">
<input class="input input-soft" aria-label="x" placeholder="Placeholder" ${probe('input-soft placeholder on its fill', 'placeholder', T)}>
<ul class="menu"><li class="menu-title" ${probe('menu-title on menu', 'color', T)}>Group</li></ul>
<div style="background-color:var(--color-base-soft)">
  <span ${probe('text on-base-muted on base-soft', 'color', T)} style="color:var(--color-on-base-muted)">Aa</span>
  <span ${probe('text on-base-subtle on base-soft', 'color', T)} style="color:var(--color-on-base-subtle)">Aa</span>
</div></section>`);

  return page(theme, groups.join('\n'));
}

/**
 * Measured inside the page: each probe's foreground against whatever is
 * actually behind it. A transparent background is not white — it is whatever
 * the ancestors composite to, which is why this walks up rather than reading
 * one element and guessing.
 *
 * data-fg says which colour of the probe to read:
 *   color        text colour, on the element's own background
 *   bg           background colour, on the parent's backdrop
 *   border       border-top colour, on the parent's backdrop
 *   outline      outline colour, on the parent's backdrop
 *   shadow:N     colour of the Nth box-shadow, on the parent's backdrop
 *   before-bg    ::before background; data-against="self" puts it on the
 *                element's own background (a toggle thumb on its track)
 *   placeholder  the ::placeholder colour, on the control's own background
 */
const MEASURE = `(() => {
  /**
   * Computed colours come back in whatever space the author wrote, and this
   * theme is written in oklch -- getComputedStyle hands back
   * "oklch(0.1 0.01 30)", not rgb. Pulling three numbers out of that and
   * calling them red, green and blue is nonsense, so let the canvas do the
   * conversion: it resolves any CSS colour, oklch and color-mix included,
   * and getImageData gives the sRGB bytes a human would actually see.
   */
  const ctx = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  const parse = (c) => {
    if (!c) return null;
    ctx.clearRect(0, 0, 1, 1);
    ctx.fillStyle = '#000';
    ctx.fillStyle = c;              // an unparseable value leaves it at #000
    ctx.fillRect(0, 0, 1, 1);
    const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data;
    // getImageData is premultiplied; undo it so compositing is done once, by us.
    const alpha = a / 255;
    return alpha === 0
      ? { r: 0, g: 0, b: 0, a: 0 }
      : { r: r / alpha, g: g / alpha, b: b / alpha, a: alpha };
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
  /** Composite every background from el upward down to an opaque colour. */
  const backdrop = (el) => {
    let acc = { r: 255, g: 255, b: 255, a: 1 };
    const stack = [];
    for (let n = el; n; n = n.parentElement) stack.push(parse(getComputedStyle(n).backgroundColor) ?? { r: 0, g: 0, b: 0, a: 0 });
    const page = parse(getComputedStyle(document.documentElement).backgroundColor);
    if (page && page.a === 1) acc = page;
    // documentElement is in the stack too, so the seed above is only the
    // canvas the page itself is painted on.
    for (let i = stack.length - 1; i >= 0; i--) if (stack[i].a > 0) acc = over(stack[i], acc);
    return acc;
  };
  /** The colour token of the Nth layer of a computed box-shadow. */
  const shadowColor = (value, n) => {
    const layers = []; let depth = 0, start = 0;
    for (let i = 0; i < value.length; i++) {
      if (value[i] === '(') depth++;
      else if (value[i] === ')') depth--;
      else if (value[i] === ',' && depth === 0) { layers.push(value.slice(start, i)); start = i + 1; }
    }
    layers.push(value.slice(start));
    const layer = (layers[n] || '').trim().replace(/^inset\\s+/, '');
    const m = layer.match(/^[a-z-]+\\((?:[^()]|\\([^()]*\\))*\\)|^#[0-9a-f]+|^[a-z]+/i);
    return m ? m[0] : null;
  };
  const out = [];
  for (const el of document.querySelectorAll('[data-probe]')) {
    const kind = el.dataset.fg;
    const target = el.querySelector('.alert-content') ?? el;
    let fg, bg;
    if (kind === 'color') {
      fg = getComputedStyle(target).color;
      bg = backdrop(el);
    } else if (kind === 'placeholder') {
      fg = getComputedStyle(el, '::placeholder').color;
      bg = backdrop(el);
    } else if (kind === 'before-bg') {
      fg = getComputedStyle(el, '::before').backgroundColor;
      bg = el.dataset.against === 'self' ? backdrop(el) : backdrop(el.parentElement);
    } else {
      const cs = getComputedStyle(el);
      fg = kind === 'bg' ? cs.backgroundColor
        : kind === 'border' ? cs.borderTopColor
        : kind === 'outline' ? cs.outlineColor
        : shadowColor(cs.boxShadow, +kind.split(':')[1]);
      bg = backdrop(el.parentElement);
    }
    const c = parse(fg);
    if (!c) { out.push({ probe: el.dataset.probe, error: 'unreadable colour ' + fg }); continue; }
    out.push({ probe: el.dataset.probe, min: +el.dataset.min, ratio: +ratio(over(c, bg), bg).toFixed(2) });
  }
  return JSON.stringify(out);
})()`;

/** Minimal CDP client: open a tab, point it at a file, evaluate, read back. */
async function measure(dir, file, port) {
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
  const { result } = await send('Runtime.evaluate', { expression: MEASURE, returnByValue: true });
  ws.close();
  return JSON.parse(result.value);
}

/**
 * Render each page in headless Chrome and return every probe's ratio, keyed
 * by theme. Skips the test (returns null) when there is nothing to measure.
 */
async function inChrome(t, buildPage) {
  if (!existsSync(CSS)) {
    t.skip('dist/frutjam.min.css is missing — run npm run build first');
    return null;
  }
  const chrome = findChrome();
  if (!chrome) {
    t.skip('no Chrome found — set CHROME_PATH to run the contrast check');
    return null;
  }

  const dir = mkdtempSync(join(tmpdir(), 'frutjam-contrast-'));
  const port = await freePort();
  let proc;
  try {
    writeFileSync(join(dir, 'frutjam.min.css'), readFileSync(CSS));
    for (const theme of THEMES) writeFileSync(join(dir, `${theme}.html`), buildPage(theme));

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
    for (const theme of THEMES) results[theme] = await measure(dir, `${theme}.html`, port);
    return results;
  } finally {
    // Best effort, and never fatal. Windows keeps a lock on the browser
    // profile for a moment after the process dies, and a temp directory that
    // outlives the run is not a reason to fail a contrast check.
    if (proc) {
      proc.kill();
      await new Promise((r) => { proc.once('exit', r); setTimeout(r, 3000); });
    }
    try { rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch {}
  }
}

function failuresOf(results) {
  const failures = [];
  for (const [theme, probes] of Object.entries(results)) {
    for (const { probe, min, ratio, error } of probes) {
      const key = `${theme} ${probe}`;
      if (error) { failures.push(`${key} — ${error}`); continue; }
      if (ratio >= min || KNOWN.has(key)) continue;
      failures.push(`${key} — ${ratio}:1, needs ${min}:1`);
    }
  }
  return failures.sort();
}

test('every variant label meets WCAG AA on its own background', { timeout: 120000 }, async (t) => {
  const results = await inChrome(t, buildLabelPage);
  if (!results) return;
  const failures = failuresOf(results);
  assert.deepEqual(
    failures,
    [],
    `\n  ${failures.length} variant(s) below ${WCAG_AA_NORMAL_TEXT}:1\n\n  ` +
      failures.join('\n  ') +
      '\n\n  A label drawn in a surface color is the usual cause.\n',
  );
});

test('text tokens reach 4.5:1 and control boundaries 3:1 on every surface', { timeout: 120000 }, async (t) => {
  const results = await inChrome(t, buildBoundaryPage);
  if (!results) return;

  // Guard against a page that measured nothing: each theme reports every probe,
  // and a theme measures as much as the other name for the same palette.
  const n = Object.fromEntries(Object.entries(results).map(([k, r]) => [k, r.length]));
  assert.ok(Object.values(n).every((c) => c > 100), `too few probes: ${JSON.stringify(n)}`);
  assert.equal(n.light, n.snowberry, `light and snowberry measured differently: ${JSON.stringify(n)}`);
  assert.equal(n.dark, n.darkberry, `dark and darkberry measured differently: ${JSON.stringify(n)}`);

  const failures = failuresOf(results);
  assert.deepEqual(
    failures,
    [],
    `\n  ${failures.length} pair(s) below their WCAG minimum\n\n  ` +
      failures.join('\n  ') +
      '\n\n  Text uses on-base-muted/-subtle or {role}-text; a control edge uses line-strong (src/base/tokens.css).\n',
  );
});

test('every theme in src/theme is measured or explicitly excluded', () => {
  const files = [];
  const walk = (dir) => {
    for (const name of readdirSync(dir)) {
      const p = join(dir, name);
      if (statSync(p).isDirectory()) walk(p);
      else if (p.endsWith('.css')) files.push(p);
    }
  };
  walk(join(ROOT, 'src', 'theme'));
  const defined = new Set();
  for (const f of files) {
    // Theme definitions only: the dark variant names themes too, without quotes.
    for (const m of readFileSync(f, 'utf8').matchAll(/\[data-theme="([^"]+)"\]/g)) defined.add(m[1]);
  }
  assert.ok(defined.size >= THEMES.length, `found only ${[...defined]}`);
  const unaccounted = [...defined].filter((t) => !THEMES.includes(t) && !(t in EXCLUDED_THEMES)).sort();
  assert.deepEqual(unaccounted, [], `theme(s) neither measured nor in EXCLUDED_THEMES: ${unaccounted.join(', ')}`);
  const stale = Object.keys(EXCLUDED_THEMES).filter((t) => !defined.has(t)).sort();
  assert.deepEqual(stale, [], `EXCLUDED_THEMES lists theme(s) that no longer exist: ${stale.join(', ')}`);
});
