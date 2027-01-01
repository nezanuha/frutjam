/**
 * dark: and not-dark: follow the color scheme of the theme an element is in,
 * and data-theme="system" follows the visitor (src/theme/variants.css).
 *
 * Every combination of nested themes below is rendered with both Tailwind
 * builds and the UnoCSS preset, for a visitor with a light and with a dark setting, and measured in two places:
 * on the element that carries the innermost theme, and inside it. Where the
 * computed color-scheme is dark, dark: applies and not-dark: does not, and the
 * other way round where it is light.
 *
 * One place differs, and is pinned here: the element that itself carries a
 * theme which is dark, but neither built in nor listed in dark-themes. CSS
 * cannot ask an element for its own custom property, so there nothing can
 * tell, and not-dark: applies. Inside that element it works.
 *
 * Playwright drives Chromium (the installed Chrome), Firefox and WebKit: all
 * three under npm run test:full, Chromium only under npm test. DARK_ENGINES
 * (comma-separated) limits a run.
 */
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import postcss from 'postcss';
import tailwindcss from '@tailwindcss/postcss';
import frutjam from '../index.js';
import { ROOT, findChrome } from './lib/chrome.mjs';
import { launchEngine } from './lib/pointer.mjs';

let pw = null;
try { pw = await import('playwright'); } catch {}

const FULL = process.env.TEST_FULL === '1';
const ENGINES = process.env.DARK_ENGINES?.split(',').map((e) => e.trim()) ?? ['chromium', 'firefox', 'webkit'];
const PLUGIN = join(ROOT, 'dist', 'plugin.js');

// ── The themes ─────────────────────────────────────────────────────────────

/** Written only in CSS, as a project would. */
const THEMES = `@layer base {
  [data-theme="ocean"]     { --scheme-color: dark; --color-primary: oklch(0.7 0.15 230); }
  [data-theme="acme-dark"] { --scheme-color: dark; --color-primary: oklch(0.7 0.15 30); }
  [data-theme="lagoon"]    { --scheme-color: dark; --color-primary: oklch(0.7 0.15 200); }
  [data-theme="darkroast"] { --scheme-color: light; --color-primary: oklch(0.45 0.08 50); }
  [data-theme="pastel"]    { --scheme-color: light; --color-primary: oklch(0.6 0.15 330); }
  [data-theme="plain"]     { --color-primary: red; }
}`;
const LISTED = ['ocean', 'acme-dark'];
/** The themes dark: knows by name, so on the element that carries them too. */
const KNOWN = ['dark', 'darkberry', 'system', ...LISTED];

/** What each theme is; '' is no data-theme, plain sets no scheme and keeps the one around it. */
const SCHEMES = {
  '': () => 'light', light: () => 'light', snowberry: () => 'light', pastel: () => 'light', darkroast: () => 'light',
  dark: () => 'dark', darkberry: () => 'dark', ocean: () => 'dark', 'acme-dark': () => 'dark', lagoon: () => 'dark',
  system: (visitor) => visitor, plain: (visitor, outer) => outer,
};
const schemeOf = (nest, visitor) => nest.reduce((outer, name) => SCHEMES[name](visitor, outer), 'light');

/** Nested themes, outermost (the html element) first. */
const NESTS = [
  ...Object.keys(SCHEMES).map((name) => [name]),
  // every theme inside a light and a dark one
  ...Object.keys(SCHEMES).filter(Boolean).flatMap((name) => [['light', name], ['dark', name]]),
  // inside themes written only in CSS
  ...['ocean', 'lagoon', 'darkroast', 'pastel', 'system'].flatMap((outer) => ['light', 'dark', 'ocean', 'lagoon', 'darkroast', 'system', 'plain'].map((name) => [outer, name])),
  ['', 'dark'], ['', 'lagoon'], ['dark', 'light', 'dark'], ['light', 'dark', 'light'], ['ocean', 'light', 'ocean'], ['lagoon', 'pastel', 'lagoon'], ['system', 'light', 'system'],
];

// ── The builds ─────────────────────────────────────────────────────────────

const CLASSES = 'order-1 dark:order-7 not-dark:order-2 dark:order-6 md:dark:order-3 dark:hover:order-3 hover:dark:order-3 dark:before:order-4';

async function compile(build, options = '', css = THEMES) {
  const at = (name) => `@plugin "${name}" { logs: false; ${options} }`;
  const head = `@import "tailwindcss" source(none);\n@source inline("${CLASSES}");\n`;
  const plugins = [tailwindcss({ base: ROOT, optimize: false })];
  if (build === 'postcss') plugins.unshift(frutjam());
  const input = head + at(build === 'postcss' ? 'frutjam' : pathToFileURL(PLUGIN).href) + `\n${css}`;
  return (await postcss(plugins).process(input, { from: join(ROOT, `dark-${build}.css`) })).css;
}

/** The UnoCSS preset, in the order of presets the docs give. */
async function compileUno(darkThemes) {
  const { createGenerator } = await import('@unocss/core');
  const { presetWind4 } = await import('@unocss/preset-wind4');
  const { presetFrutjam } = await import('../packages/unocss/index.js');
  const uno = await createGenerator({ presets: [presetWind4(), presetFrutjam({ darkThemes })] });
  return `${(await uno.generate(CLASSES)).css}\n${THEMES}`;
}

/** Each way to build, given the names for dark-themes. */
const BUILDS = {
  ...Object.fromEntries(['postcss', 'plugin'].map((build) => [build, (names) => compile(build, names.length ? `dark-themes: ${names.join(', ')};` : '')])),
  unocss: compileUno,
};

const browsers = new Map();
after(async () => {
  for (const b of browsers.values()) await (await b.catch(() => null))?.close().catch(() => {});
});
const browser = (name) => {
  if (!browsers.has(name)) browsers.set(name, (async () => (pw ? launchEngine(pw, name, name === 'chromium' ? findChrome() : undefined) : null))());
  return browsers.get(name);
};

/** A test per engine, each given the engine's browser. */
function eachEngine(name, fn) {
  for (const engine of ENGINES) {
    test(`${name}, ${engine}`, { timeout: 120000 }, async (t) => {
      if (!existsSync(PLUGIN)) return t.skip('no build: npm run build');
      const b = await browser(engine);
      if (!b) return FULL ? assert.fail(`${engine} does not start`) : t.skip(`${engine} is not installed`);
      await fn(b);
    });
  }
}

async function withPage(b, sheets, fn) {
  const page = await b.newPage({ viewport: { width: 1000, height: 600 } });
  try {
    await page.setContent(`<!doctype html><html><head><meta charset="utf-8">${[sheets].flat().map((css) => `<style>${css}</style>`).join('')}</head><body></body></html>`);
    return await fn(page);
  } finally {
    await page.close();
  }
}

// ── dark: and not-dark: ────────────────────────────────────────────────────

/** In the page: each nest in turn, its innermost themed element and a paragraph inside it. */
const measure = (nests) => nests.map((nest) => {
  const probe = 'dark:order-7 not-dark:order-2';
  const html = document.documentElement;
  html.className = probe;
  if (nest[0]) html.dataset.theme = nest[0]; else delete html.dataset.theme;
  document.body.innerHTML = nest.slice(1).reduceRight((inner, name) => `<section data-theme="${name}" class="${probe}">${inner}</section>`, `<div><p class="${probe}">x</p></div>`);
  const read = (el) => { const s = getComputedStyle(el); return { scheme: s.colorScheme, order: s.order }; };
  return { itself: read([html, ...document.querySelectorAll('section')].at(-1)), inside: read(document.querySelector('p')) };
});

eachEngine('dark: and not-dark: follow the scheme of every nest of themes, in every build', async (b) => {
  const wrong = [];
  let measured = 0;
  for (const [build, css] of Object.entries(BUILDS)) {
    await withPage(b, await css(LISTED), async (page) => {
      for (const visitor of ['light', 'dark']) {
        await page.emulateMedia({ colorScheme: visitor });
        const results = await page.evaluate(measure, NESTS);
        NESTS.forEach((nest, i) => {
          for (const [where, { scheme, order }] of Object.entries(results[i])) {
            measured++;
            const label = `${build}, ${nest.map((n) => n || '(no theme)').join(' > ')}, ${where}, visitor ${visitor}`;
            const expected = schemeOf(nest, visitor);
            if (scheme !== expected) wrong.push(`${label}: color-scheme is ${scheme}, not ${expected}`);
            const blind = where === 'itself' && nest.at(-1) && !KNOWN.includes(nest.at(-1));
            const applies = { 7: 'dark:', 2: 'not-dark:' }[order] ?? 'neither';
            const should = expected === 'dark' && !blind ? 'dark:' : 'not-dark:';
            if (applies !== should) wrong.push(`${label}: ${applies} applies, not ${should}`);
          }
        });
      }
    });
  }
  assert.equal(measured, Object.keys(BUILDS).length * NESTS.length * 2 * 2);
  assert.deepEqual(wrong, [], `\n${wrong.join('\n')}\n`);
});

eachEngine('without style queries, the names are enough for built-in and listed themes', async (b) => {
  // What Firefox before 151 and Safari before 18 make of the same stylesheet.
  const root = postcss.parse(await compile('plugin', `dark-themes: ${LISTED.join(', ')};`));
  let dropped = 0;
  root.walkAtRules('container', (rule) => { if (rule.params.includes('style(')) { rule.remove(); dropped++; } });
  assert.ok(dropped > 0);
  const named = ['', 'light', 'snowberry', ...KNOWN];
  await withPage(b, root.toString(), async (page) => {
    for (const visitor of ['light', 'dark']) {
      await page.emulateMedia({ colorScheme: visitor });
      const results = await page.evaluate(measure, NESTS);
      NESTS.forEach((nest, i) => {
        const should = schemeOf(nest, visitor) === 'dark' ? '7' : '2';
        // Themes of one kind inside another and then back are for style queries.
        const known = nest.length < 3 && nest.every((name) => named.includes(name));
        const { order } = results[i].inside;
        // Inside any other theme neither may apply, but never the wrong one.
        assert.ok(order === should || (!known && order === '0'), `inside ${nest.join(' > ')}, visitor ${visitor}: order ${order}, not ${should}`);
      });
    }
  });
});

eachEngine('dark: stacks with other variants and wins over a plain class', async (b) => {
  const cases = [
    ['over a plain class', 'order-1 dark:order-6', null, '6'], ['md:dark:', 'dark:order-6 md:dark:order-3', null, '3'], ['dark:before:', 'dark:before:order-4', '::before', '4'],
    ['dark:hover:', 'dark:order-6 dark:hover:order-3', null, '3'], ['hover:dark:', 'dark:order-6 hover:dark:order-3', null, '3'],
  ];
  for (const [build, css] of Object.entries(BUILDS)) {
    await withPage(b, await css([]), async (page) => {
      for (const theme of ['dark', 'lagoon']) for (const [name, classes, pseudo, expected] of cases) {
        await page.evaluate(([t, c]) => { document.documentElement.dataset.theme = t; document.body.innerHTML = `<div><b class="${c}" style="display: block; height: 100px">x</b></div>`; }, [theme, classes]);
        if (name.includes('hover')) await page.hover('b'); else await page.mouse.move(0, 500);
        assert.equal(await page.evaluate((p) => getComputedStyle(document.querySelector('b'), p).order, pseudo), expected, `${build}, in ${theme}: ${name}`);
      }
    });
  }
});

// ── data-theme="system" ────────────────────────────────────────────────────

/** In the page: what each theme's tokens come to, by theme. */
const tokens = ([names, scoped]) => Object.fromEntries(names.map((name) => {
  const holder = scoped ? document.querySelector('#app') : document.body.appendChild(document.createElement('div'));
  holder.dataset.theme = name;
  const i = holder.appendChild(document.createElement('i')), out = {};
  const roles = ['neutral', 'primary', 'secondary', 'accent', 'info', 'success', 'warning', 'error'];
  for (const c of ['base', 'canvas', 'base-raised', 'base-sunken', 'line', 'ring', 'on-base-muted', ...roles.flatMap((r) => [r, `on-${r}`, `${r}-300`, `${r}-soft`, `${r}-text`])]) {
    i.style.color = `var(--color-${c})`;
    out[c] = getComputedStyle(i).color;
  }
  for (const level of ['raised', 'floating', 'overlay']) { i.style.boxShadow = `var(--elevation-${level})`; out[level] = getComputedStyle(i).boxShadow; }
  out.scheme = getComputedStyle(holder).colorScheme;
  i.remove();
  return [name, out];
}));

eachEngine('data-theme="system" is snowberry or darkberry, as the visitor asks, in every build', async (b) => {
  const dist = (name) => readFileSync(join(ROOT, 'dist', name), 'utf8');
  const sheets = {
    'frutjam/postcss': await compile('postcss'), '@plugin': await compile('plugin'),
    'frutjam/postcss with a root': await compile('postcss', 'root: "#app";'), '@plugin with a root': await compile('plugin', 'root: "#app";'),
    bundle: dist('frutjam.min.css'), 'components bundle': dist('frutjam.components.css'),
    'theme files': ['base.css', 'themes/snowberry.css', 'themes/darkberry.css'].map(dist), 'theme files, dark first': ['base.css', 'themes/darkberry.css', 'themes/snowberry.css'].map(dist),
    'UnoCSS preset': (await import(pathToFileURL(join(ROOT, 'dist/unocss/map.js')).href)).base,
  };
  for (const [name, css] of Object.entries(sheets)) {
    await withPage(b, css, async (page) => {
      await page.evaluate(() => { document.body.innerHTML = '<div id="app"></div>'; });
      const read = async (visitor) => { await page.emulateMedia({ colorScheme: visitor }); return page.evaluate(tokens, [['light', 'dark', 'system'], name.includes('root')]); };
      const day = await read('light'), night = await read('dark');
      assert.equal(day.light.scheme, 'light');
      assert.equal(night.dark.scheme, 'dark');
      assert.notEqual(day.light.base, day.dark.base, `${name}: the two themes differ`);
      assert.deepEqual(day.system, day.light, `${name}: a visitor with a light setting gets snowberry`);
      assert.deepEqual(night.system, night.dark, `${name}: a visitor with a dark setting gets darkberry`);
    });
  }
});

test('darkberry.css has the same values for data-theme="system"', () => {
  const own = [];
  const root = postcss.parse(readFileSync(join(ROOT, 'src/theme/default/darkberry.css'), 'utf8'));
  root.walkRules((rule) => { own.push(rule.nodes.filter((n) => n.type === 'decl').map((d) => `${d.prop}: ${d.value}`)); });
  assert.equal(own.length, 2);
  assert.ok(own[0].length > 20);
  assert.deepEqual(own[1], own[0]);
});

// ── The dark-themes option ─────────────────────────────────────────────────

test('dark-themes takes a list in any of its spellings, in both builds', async () => {
  const names = (css) => ['ocean', 'acme-dark', 'lagoon'].filter((n) => css.replace(/@layer base \{\s*\[data-theme="ocean"\][\s\S]*$/, '').includes(`[data-theme="${n}"]`));
  for (const build of ['postcss', 'plugin']) {
    for (const option of ['dark-themes: ocean, acme-dark;', 'dark-themes: "ocean", "acme-dark";', 'dark-themes: "ocean, acme-dark";', 'darkThemes: ocean, acme-dark;']) {
      assert.deepEqual(names(await compile(build, option, '')), ['ocean', 'acme-dark'], `${build}: ${option}`);
    }
    assert.deepEqual(names(await compile(build, 'dark-themes: lagoon;', '')), ['lagoon'], `${build}: one name`);
    assert.deepEqual(names(await compile(build, '', '')), [], `${build}: no option`);
  }
});

test('the PostCSS plugin knows the scheme of a theme defined in its own options', async () => {
  const themes = { reef: { '--scheme-color': 'dark' }, sand: { '--scheme-color': 'light' }, darkroom: { '--color-primary': 'red' } };
  const source = (await postcss([frutjam({ logs: false, themes, darkThemes: ['ocean'] })]).process('', { from: undefined })).css;
  const [dark, notDark] = ['dark', 'not-dark'].map((v) => postcss.parse(source).nodes.find((n) => n.name === 'custom-variant' && n.params === v).toString());
  assert.match(dark, /"frutjam-classic-dark"\], \[data-theme="ocean"\], \[data-theme="reef"\]\)/);
  assert.doesNotMatch(dark, /sand|darkroom/);
  assert.match(notDark, /"frutjam-classic"\], \[data-theme="sand"\]\)/);
});
