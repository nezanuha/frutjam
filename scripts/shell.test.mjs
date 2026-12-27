/**
 * App shell, sidebar, toc, banner and empty-state, in three browser engines.
 *
 * Playwright drives Chromium (the installed Chrome), Firefox and WebKit over
 * the fixtures in lib/shell-fixtures.mjs, with the CDN bundle and with the
 * Tailwind plugin build. An engine that is not installed is skipped
 * (`npx playwright install firefox webkit`), except under npm run test:full.
 * npm test runs Chromium only. In every engine the layout, the
 * drawer, the groups and the table of contents must work; only the
 * enhancements may be missing (`interactivity: inert`, ::details-content
 * animation, the CSS scroll-spy), and the last test lists what each lacks.
 *
 * The accessibility tree is the browser's own in Chromium (CDP). Playwright
 * has no access to Firefox's or WebKit's, so there the roles and names come
 * from Playwright's ARIA snapshot: the spec's computation over that engine's
 * DOM, not what its screen readers are given.
 */
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import postcss from 'postcss';
import tailwindcss from '@tailwindcss/postcss';
import { CSS, ROOT, COLOR_JS, findChrome } from './lib/chrome.mjs';
import { launchEngine } from './lib/pointer.mjs';
import { docsShell, dashboardShell, shellPage, SECTIONS } from './lib/shell-fixtures.mjs';

let pw = null;
try { pw = await import('playwright'); } catch {}

// SHELL_ENGINES=chromium (comma-separated) limits a run to some engines.
// TEST_FULL=1 (npm run test:full) fails on a missing engine or build instead
// of skipping it.
const FULL = process.env.TEST_FULL === '1';
const skip = (t, why) => (FULL ? assert.fail(why) : t.skip(why));
const ENGINES = process.env.SHELL_ENGINES?.split(',').map((e) => e.trim()) ?? ['chromium', 'firefox', 'webkit'];
const THEMES = ['light', 'dark', 'snowberry', 'darkberry'];
const WIDTHS = [375, 768, 1024, 1280, 1440];
const HEIGHT = 800;
const TOKEN = { header: 64, sidebar: 288, aside: 256 };
const near = (a, b, tol = 1) => Math.abs(a - b) <= tol;

// ── Browsers and stylesheets ───────────────────────────────────────────────

const browsers = new Map();
after(async () => {
  for (const b of browsers.values()) await (await b.catch(() => null))?.close().catch(() => {});
});

function browser(name) {
  if (!browsers.has(name)) {
    browsers.set(name, (async () => {
      if (!pw) return null;
      // A mouse in every engine (scripts/lib/pointer.mjs); null if not installed.
      return launchEngine(pw, name, name === 'chromium' ? findChrome() : undefined);
    })());
  }
  return browsers.get(name);
}

/** Every engine as a subtest, skipped when the browser cannot be launched. */
async function eachEngine(t, fn, engines = ENGINES) {
  for (const engine of engines) {
    await t.test(engine, async (t) => {
      const b = await browser(engine);
      if (!b) return skip(t, pw ? `${engine} is not installed: npx playwright install ${engine}` : 'playwright is not installed');
      await fn(t, b, engine);
    });
  }
}

const RTL_FIXTURE = `
<dialog class="modal modal-slide-start" data-m="start"><div class="modal-content">Start</div></dialog>
<dialog class="modal modal-slide-end" data-m="end"><div class="modal-content">End</div></dialog>
<dialog class="drawer" data-d="default"><div class="drawer-content">Default</div></dialog>
<dialog class="drawer drawer-start" data-d="start"><div class="drawer-content">Start</div></dialog>
<dialog class="drawer drawer-end" data-d="end"><div class="drawer-content">End</div></dialog>
<nav class="breadcrumb" aria-label="Breadcrumb"><ol class="breadcrumb-list">
  <li class="breadcrumb-item"><a href="#" class="breadcrumb-link">Home</a></li>
  <li class="breadcrumb-item" data-crumb><span class="breadcrumb-current" aria-current="page">Page</span></li>
</ol></nav>`;

const BANNER_COLORS = ['', 'primary', 'secondary', 'accent', 'neutral', 'info', 'success', 'warning', 'error'];
const BANNERS = BANNER_COLORS.map((c) => `
<div class="banner${c ? ` banner-${c}` : ''}" data-banner="${c || 'base'}"><p class="banner-content">Version 3 is out. <a href="#">Read the guide</a>.</p>
<button type="button" class="banner-dismiss" aria-label="Dismiss"></button></div>`).join('')
  + `<div class="banner banner-inset" data-banner="inset"><p class="banner-content">Inset</p></div>
<div class="banner banner-inset banner-info" data-banner="inset-info"><p class="banner-content">Inset info</p></div>`;

let built;
/** [build name, CSS text]: the CDN bundle and, when dist/plugin.js is there, the plugin build. */
async function builds() {
  return (built ??= (async () => {
    const out = [['bundle', readFileSync(CSS, 'utf8')]];
    const plugin = join(ROOT, 'dist', 'plugin.js');
    if (existsSync(plugin)) {
      const html = docsShell() + dashboardShell() + RTL_FIXTURE + BANNERS;
      const classes = [...new Set([...html.matchAll(/class="([^"]+)"/g)].flatMap((m) => m[1].split(/\s+/)))].join(' ');
      const input = `@import "tailwindcss";\n@plugin "${pathToFileURL(plugin).href}" { logs: false; }\n@source inline("${classes}");`;
      const { css } = await postcss([tailwindcss({ base: ROOT, optimize: false })]).process(input, { from: join(ROOT, 'shell-plugin.css') });
      out.push(['@plugin', css]);
    }
    return out;
  })());
}

/** A fresh page in its own context. */
async function open(b, html, { width = 1440, height = HEIGHT, reducedMotion = 'reduce' } = {}) {
  const ctx = await b.newContext({ viewport: { width, height }, reducedMotion });
  const page = await ctx.newPage();
  await page.setContent(html);
  return { ctx, page };
}

const report = (title, failures) =>
  assert.deepEqual(failures, [], `\n  ${failures.length} ${title}\n\n  ${failures.slice(0, 60).join('\n  ')}${failures.length > 60 ? `\n  … and ${failures.length - 60} more` : ''}\n`);

const skipWithoutBuild = (t) => {
  if (existsSync(CSS)) return false;
  skip(t, 'dist/frutjam.min.css is missing: run npm run build first');
  return true;
};

// ── Page-side helpers ──────────────────────────────────────────────────────

/** Boxes of the slots and parts, by data-slot / data-part, plus the viewport. */
const LAYOUT = () => {
  const box = (el) => {
    if (!el) return null;
    const cs = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    return { display: cs.display, position: cs.position, x: r.left, r: r.right, y: r.top, b: r.bottom, w: r.width, h: r.height };
  };
  const slots = {};
  for (const el of document.querySelectorAll('[data-slot]')) slots[el.dataset.slot] = box(el);
  const main = document.querySelector('[data-slot=main]');
  return {
    vw: document.documentElement.clientWidth,
    vh: document.documentElement.clientHeight,
    sw: document.documentElement.scrollWidth,
    slots,
    toggle: box(document.querySelector('[data-toggle]')),
    mainOverflow: main ? main.scrollWidth - main.clientWidth : 0,
    sidebarBorderEnd: (() => { const s = document.querySelector('[data-slot=sidebar]'); return s ? getComputedStyle(s).borderBlockEndWidth : null; })(),
  };
};

/** Which slot holds the focused element, and what it is. */
const FOCUSED = () => {
  const el = document.activeElement;
  if (!el || el === document.body || el === document.documentElement) return { slot: 'none' };
  const slot = el.closest('[data-slot]')?.dataset.slot ?? 'other';
  return { slot, tag: el.tagName.toLowerCase(), cls: el.className?.baseVal ?? el.className, text: (el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 30) };
};

/**
 * Tab n times from the top of the page, recording each stop. It starts from a
 * transparent button put first in the body: a click at a corner would land on
 * Firefox's left-hand scrollbar in RTL.
 */
async function tabStops(page, n) {
  await page.evaluate(() => {
    window.scrollTo(0, 0);
    let start = document.getElementById('tab-start');
    if (!start) {
      start = document.createElement('button');
      start.id = 'tab-start';
      start.style.cssText = 'position:fixed;inset-block-start:0;inset-inline-start:0;opacity:0';
      document.body.prepend(start);
    }
    start.focus();
  });
  const stops = [];
  for (let i = 0; i < n; i++) {
    await page.keyboard.press('Tab');
    stops.push(await page.evaluate(FOCUSED));
  }
  await page.evaluate(() => document.getElementById('tab-start')?.remove());
  return stops;
}

// ── Layout ─────────────────────────────────────────────────────────────────

test('app-shell lays out its slots at five widths, in both builds, every theme and both directions', { timeout: 900000 }, async (t) => {
  if (skipWithoutBuild(t)) return;
  await eachEngine(t, async (t, b) => {
    const failures = [];
    for (const [build, css] of await builds()) {
      for (const theme of THEMES) {
        for (const dir of ['ltr', 'rtl']) {
          const { ctx, page } = await open(b, shellPage(css, docsShell(), { theme, dir }));
          for (const width of WIDTHS) {
            await page.setViewportSize({ width, height: HEIGHT });
            const m = await page.evaluate(LAYOUT);
            const at = `${build} ${theme} ${dir} ${width}px:`;
            const { banner, header, sidebar, main, aside } = m.slots;
            const fail = (msg) => failures.push(`${at} ${msg}`);
            const start = (s) => (dir === 'ltr' ? s.x : m.vw - s.r);
            const end = (s) => (dir === 'ltr' ? m.vw - s.r : s.x);
            if (m.sw > m.vw) fail(`the page scrolls sideways (${m.sw} > ${m.vw})`);
            if (m.mainOverflow > 0) fail(`main overflows by ${m.mainOverflow}px`);
            if (!near(header.h, TOKEN.header)) fail(`header is ${header.h}px tall, not ${TOKEN.header}`);
            if (!near(banner.y, 0) || !near(header.y, banner.b)) fail('banner is not on top with the header under it');
            if (width < 1024) {
              if (sidebar.display !== 'none') fail(`closed drawer is displayed (${sidebar.display})`);
              if (!m.toggle || m.toggle.display === 'none') fail('drawer toggle is hidden');
              if (!near(start(main), 0) || !near(main.w, m.vw)) fail(`main is not full width (${main.x}..${main.r} of ${m.vw})`);
            } else {
              if (!near(sidebar.w, TOKEN.sidebar)) fail(`sidebar is ${sidebar.w}px wide, not ${TOKEN.sidebar}`);
              if (!near(start(sidebar), 0)) fail(`sidebar is not at the inline start (${sidebar.x}..${sidebar.r})`);
              if (!near(start(main), TOKEN.sidebar)) fail(`main does not start after the sidebar (${main.x}..${main.r})`);
              if (sidebar.position !== 'sticky') fail(`sidebar is ${sidebar.position}, not sticky`);
              if (m.toggle.display !== 'none') fail(`drawer toggle is displayed (${m.toggle.display})`);
              if (!near(sidebar.y, header.b)) fail('sidebar does not start under the header');
            }
            if (width < 1280) {
              if (aside.display !== 'none') fail(`aside is displayed below 80rem (${aside.display})`);
              if (!near(end(main), 0)) fail('main does not reach the inline end');
            } else {
              if (!near(aside.w, TOKEN.aside)) fail(`aside is ${aside.w}px wide, not ${TOKEN.aside}`);
              if (!near(end(aside), 0)) fail(`aside is not at the inline end (${aside.x}..${aside.r})`);
              if (!near(main.w, m.vw - TOKEN.sidebar - TOKEN.aside)) fail(`main is ${main.w}px wide`);
            }
          }
          await ctx.close();
        }
      }
    }
    report('layout failures', failures);
  });
});

test('a slot that is left out takes no width; without popover the sidebar stacks; app-shell-sidebar-full', { timeout: 300000 }, async (t) => {
  if (skipWithoutBuild(t)) return;
  await eachEngine(t, async (t, b) => {
    const failures = [];
    for (const [build, css] of await builds()) {
      for (const dir of ['ltr', 'rtl']) {
        const at = `${build} ${dir}:`;
        const start = (m, s) => (dir === 'ltr' ? s.x : m.vw - s.r);
        const end = (m, s) => (dir === 'ltr' ? m.vw - s.r : s.x);
        const measure = async (body, width) => {
          const { ctx, page } = await open(b, shellPage(css, body, { dir }), { width });
          const m = await page.evaluate(LAYOUT);
          await ctx.close();
          return m;
        };

        let m = await measure(docsShell({ sidebar: false }), 1440);
        if (!near(start(m, m.slots.main), 0)) failures.push(`${at} no sidebar: main starts at ${m.slots.main.x}`);
        if (!near(m.slots.main.w, m.vw - TOKEN.aside)) failures.push(`${at} no sidebar: main is ${m.slots.main.w}px`);

        m = await measure(docsShell({ aside: false }), 1440);
        if (!near(end(m, m.slots.main), 0)) failures.push(`${at} no aside: main stops short of the inline end`);

        m = await measure(docsShell({ popover: false }), 375);
        if (m.slots.sidebar.display === 'none') failures.push(`${at} plain sidebar is hidden on a phone`);
        if (m.slots.sidebar.b > m.slots.main.y + 0.5) failures.push(`${at} plain sidebar is not above main`);
        if (m.sidebarBorderEnd !== '1px') failures.push(`${at} plain sidebar has no line under it (${m.sidebarBorderEnd})`);

        m = await measure(docsShell({ popover: false }), 1280);
        if (!near(m.slots.sidebar.w, TOKEN.sidebar) || m.slots.sidebar.position !== 'sticky') failures.push(`${at} plain sidebar is not docked at 1280`);

        m = await measure(dashboardShell(), 1440);
        if (!near(m.slots.sidebar.y, 0) || !near(m.slots.sidebar.h, m.vh)) failures.push(`${at} sidebar-full: sidebar is not full height (${m.slots.sidebar.y}, ${m.slots.sidebar.h})`);
        if (!near(start(m, m.slots.header), TOKEN.sidebar)) failures.push(`${at} sidebar-full: header does not sit beside the sidebar`);
      }
    }
    report('layout failures', failures);
  });
});

// ── Sticky ─────────────────────────────────────────────────────────────────

test('header, sidebar and aside stay put while the page scrolls, and the sidebar scrolls on its own', { timeout: 300000 }, async (t) => {
  if (skipWithoutBuild(t)) return;
  await eachEngine(t, async (t, b, engine) => {
    const failures = [];
    const [[, css]] = await builds();
    for (const dir of ['ltr', 'rtl']) {
      const { ctx, page } = await open(b, shellPage(css, docsShell(), { dir }));
      await page.evaluate(() => window.scrollTo(0, 2000));
      await page.waitForTimeout(50);
      const m = await page.evaluate(LAYOUT);
      const { header, sidebar, aside } = m.slots;
      const at = `${dir}:`;
      if (!near(header.y, 0)) failures.push(`${at} header top is ${header.y} after scrolling, not 0`);
      for (const [name, s] of [['sidebar', sidebar], ['aside', aside]]) {
        if (!near(s.y, TOKEN.header)) failures.push(`${at} ${name} top is ${s.y}, not ${TOKEN.header}`);
        if (!near(s.h, m.vh - TOKEN.header)) failures.push(`${at} ${name} is ${s.h}px tall, not ${m.vh - TOKEN.header}`);
      }
      const own = await page.evaluate(() => {
        const nav = document.querySelector('[data-part=nav]');
        const before = window.scrollY;
        nav.scrollTop = 150;
        return { scrollable: nav.scrollHeight > nav.clientHeight, top: nav.scrollTop, moved: window.scrollY - before, overscroll: getComputedStyle(nav).overscrollBehaviorY };
      });
      if (!own.scrollable || !near(own.top, 150)) failures.push(`${at} the sidebar nav does not scroll on its own (scrollTop ${own.top})`);
      if (own.moved) failures.push(`${at} scrolling the sidebar moved the page`);
      if (own.overscroll !== 'contain' && (await page.evaluate(() => CSS.supports('overscroll-behavior', 'contain')))) failures.push(`${at} the sidebar nav lets scrolling chain to the page (${own.overscroll})`);

      // Their scrollbars are thin, in the theme's strong line color on a
      // clear track, where the browser has scrollbar-color. (Playwright's
      // headless Firefox hides every scrollbar, so its width reads none.)
      const bars = await page.evaluate(() => {
        if (!CSS.supports('scrollbar-color', 'red transparent')) return null;
        const probe = document.createElement('i');
        probe.style.color = 'var(--color-line-strong)';
        document.body.append(probe);
        const thumb = getComputedStyle(probe).color;
        probe.remove();
        const of = (s) => getComputedStyle(document.querySelector(`[data-slot=${s}]`));
        return { thumb, sidebar: { width: of('sidebar').scrollbarWidth, color: of('sidebar').scrollbarColor }, aside: { width: of('aside').scrollbarWidth, color: of('aside').scrollbarColor } };
      });
      for (const name of bars ? ['sidebar', 'aside'] : []) {
        const bar = bars[name];
        if (bar.color !== `${bars.thumb} rgba(0, 0, 0, 0)`) failures.push(`${at} the ${name}'s scrollbar is ${bar.color}, not ${bars.thumb} on a clear track`);
        if (bar.width !== 'thin' && !(engine === 'firefox' && bar.width === 'none')) failures.push(`${at} the ${name}'s scrollbar is ${bar.width}, not thin`);
      }

      // A wheel at the end of the nav must not carry on into the page.
      const nav = await page.evaluate(() => {
        const n = document.querySelector('[data-part=nav]');
        n.scrollTop = n.scrollHeight;
        const r = n.getBoundingClientRect();
        return { x: r.left + r.width / 2, y: r.top + r.height / 2, page: window.scrollY };
      });
      await page.mouse.move(nav.x, nav.y);
      await page.mouse.wheel(0, 600);
      await page.waitForTimeout(300);
      const after = await page.evaluate(() => window.scrollY);
      // Asserted in Chromium. This WebKit build has no overscroll-behavior
      // (Safari has since 16), and headless Firefox hands a wheel that starts
      // at the end of the nav to the page: reported, not failed.
      if (after !== nav.page) {
        if (engine === 'chromium') failures.push(`${at} a wheel at the end of the sidebar scrolled the page (${nav.page} → ${after})`);
        else t.diagnostic(`${at} a wheel starting at the end of the sidebar scrolled the page (overscroll-behavior ${own.overscroll || 'unsupported'})`);
      }

      // At the end of the page the sticky columns sit beside the footer,
      // never over it: a sticky box is held in the shell, not in its row.
      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
      await page.waitForTimeout(50);
      const end = await page.evaluate(LAYOUT);
      for (const name of ['sidebar', 'aside']) {
        const s = end.slots[name], f = end.slots.footer;
        const overlap = Math.min(s.r, f.r) - Math.max(s.x, f.x) > 1 && Math.min(s.y + s.h, f.y + f.h) - Math.max(s.y, f.y) > 1;
        if (overlap) failures.push(`${at} at the end of the page the ${name} covers the footer (${name} ${s.x}..${s.r} × ${s.y}..${s.y + s.h}, footer ${f.x}..${f.r} × ${f.y}..${f.y + f.h})`);
      }

      // An anchor lands below the sticky header.
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.click('[data-main-link]');
      await page.waitForTimeout(100);
      const anchor = await page.evaluate(() => document.getElementById('access').getBoundingClientRect().top);
      if (anchor < TOKEN.header) failures.push(`${at} #access landed under the header (top ${anchor})`);

      // So does a link that Tab reaches above the fold (WCAG 2.4.11). Tab
      // scrolls it into view in every engine; focus() does not in WebKit, so
      // do what Tab does.
      await page.evaluate(() => window.scrollTo(0, 2000));
      const tabbed = await page.evaluate(() => {
        const a = document.querySelector('[data-main-link]');
        a.focus();
        a.scrollIntoView({ block: 'nearest', inline: 'nearest' });
        return a.getBoundingClientRect().top;
      });
      if (tabbed < TOKEN.header) failures.push(`${at} a link focused above the fold landed under the header (top ${tabbed})`);
      await ctx.close();
    }
    report('sticky failures', failures);
  });
});

// ── The drawer ─────────────────────────────────────────────────────────────

/** The browser's own accessibility node for a selector (Chromium only). */
async function axNode(page, selector) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Accessibility.enable');
  const { root } = await cdp.send('DOM.getDocument', { depth: -1 });
  const { nodeId } = await cdp.send('DOM.querySelector', { nodeId: root.nodeId, selector });
  const { nodes } = await cdp.send('Accessibility.getPartialAXTree', { nodeId, fetchRelatives: false });
  await cdp.detach();
  const n = nodes[0];
  const props = Object.fromEntries((n.properties ?? []).map((p) => [p.name, p.value?.value]));
  return { ignored: n.ignored, role: n.role?.value, name: n.name?.value, ...props };
}

test('below 64rem the sidebar is a drawer: opens, closes on Esc, close button and backdrop, and gives focus back', { timeout: 600000 }, async (t) => {
  if (skipWithoutBuild(t)) return;
  await eachEngine(t, async (t, b, engine) => {
    const failures = [];
    const notes = new Set();
    for (const [build, css] of await builds()) {
      for (const dir of ['ltr', 'rtl']) {
        const at = `${build} ${dir}:`;
        const { ctx, page } = await open(b, shellPage(css, docsShell(), { dir }), { width: 375 });
        const state = () => page.evaluate(() => {
          const s = document.querySelector('[data-slot=sidebar]');
          const r = s.getBoundingClientRect();
          const a = document.activeElement;
          return {
            open: s.matches(':popover-open'),
            display: getComputedStyle(s).display,
            translate: getComputedStyle(s).translate,
            x: r.left, r: r.right, w: r.width,
            vw: document.documentElement.clientWidth,
            focus: a?.matches('[data-close]') ? 'close' : a?.matches('[data-toggle]') ? 'toggle' : a?.closest('[data-slot]')?.dataset.slot ?? 'none',
            headerInteractivity: getComputedStyle(document.querySelector('[data-slot=header]')).getPropertyValue('interactivity'),
          };
        });

        // Closed: not displayed, so nothing in it can take focus.
        let s = await state();
        if (s.open || s.display !== 'none') failures.push(`${at} the closed drawer is displayed (${s.display})`);
        // Closed, it waits off the inline-start edge: translate -100% in LTR, +100% in RTL.
        const sign = dir === 'ltr' ? '-' : '';
        if (!s.translate.startsWith(`${sign}100%`)) failures.push(`${at} the closed drawer waits at translate ${s.translate}, not ${sign}100%`);
        const closedStops = await tabStops(page, 6);
        if (closedStops.some((x) => x.slot === 'sidebar')) failures.push(`${at} Tab reaches the closed drawer`);
        if (engine === 'chromium') {
          const ax = await axNode(page, '[data-toggle]');
          if (ax.role !== 'button' || ax.expanded !== false) failures.push(`${at} toggle is not a collapsed button in the accessibility tree (${JSON.stringify(ax)})`);
        }

        // Open from the keyboard, as a keyboard user does: at the inline-start
        // edge, with focus on the close button.
        await page.focus('[data-toggle]');
        await page.keyboard.press('Enter');
        await page.waitForTimeout(50);
        s = await state();
        if (!s.open) failures.push(`${at} the toggle does not open the drawer`);
        if (!(dir === 'ltr' ? near(s.x, 0) : near(s.r, s.vw))) failures.push(`${at} the open drawer is not at the inline-start edge (${s.x}..${s.r})`);
        if (!near(s.w, TOKEN.sidebar)) failures.push(`${at} the drawer is ${s.w}px wide`);
        if (s.focus !== 'close') failures.push(`${at} focus is on ${s.focus}, not the close button, when the drawer opens`);

        // Where the browser has interactivity, the rest of the shell is inert:
        // the toggle leaves the accessibility tree and Tab stays in the drawer.
        const inert = s.headerInteractivity === 'inert';
        if (await page.evaluate(() => CSS.supports('interactivity', 'inert')) !== inert) failures.push(`${at} the rest of the shell is not inert where the browser supports it`);
        if (engine === 'chromium') {
          const ax = await axNode(page, '[data-toggle]');
          if (inert ? !ax.ignored : ax.expanded !== true) failures.push(`${at} behind the open drawer the toggle is ${JSON.stringify(ax)}`);
        }
        const openStops = [];
        for (let i = 0; i < 45; i++) {
          await page.keyboard.press('Tab');
          openStops.push(await page.evaluate(FOCUSED));
        }
        const escaped = openStops.filter((x) => x.slot !== 'sidebar' && x.slot !== 'none');
        if (inert && escaped.length) failures.push(`${at} Tab leaves the open drawer for ${escaped[0].slot} (${escaped[0].text})`);
        if (!inert) notes.add(`non-modal drawer: Tab moves on to ${escaped[0]?.slot ?? 'nothing'} behind the backdrop (no interactivity: inert)`);

        // A wheel in the drawer at the end of its list does not scroll the page.
        const wheel = await page.evaluate(() => {
          const n = document.querySelector('[data-part=nav]');
          n.scrollTop = n.scrollHeight;
          const r = n.getBoundingClientRect();
          return { x: r.left + r.width / 2, y: r.top + r.height / 2, page: window.scrollY, contain: CSS.supports('overscroll-behavior', 'contain') };
        });
        await page.mouse.move(wheel.x, wheel.y);
        await page.mouse.wheel(0, 600);
        await page.waitForTimeout(300);
        if ((await page.evaluate(() => window.scrollY)) !== wheel.page) {
          if (wheel.contain) failures.push(`${at} scrolling past the end of the drawer scrolled the page`);
          else notes.add('no overscroll-behavior: a wheel past the end of the drawer scrolls the page behind');
        }

        // Esc closes and focus returns to the toggle.
        await page.focus('[data-close]');
        await page.keyboard.press('Escape');
        s = await state();
        if (s.open) failures.push(`${at} Esc does not close the drawer`);
        if (s.focus !== 'toggle') failures.push(`${at} after Esc, focus is on ${s.focus}, not the toggle`);

        // So does the close button.
        await page.focus('[data-toggle]');
        await page.keyboard.press('Enter');
        await page.focus('[data-close]');
        await page.keyboard.press('Enter');
        s = await state();
        if (s.open) failures.push(`${at} the close button does not close the drawer`);
        if (s.focus !== 'toggle') failures.push(`${at} after the close button, focus is on ${s.focus}, not the toggle`);

        // By mouse: the toggle opens it, the close button and a click on the backdrop close it.
        await page.click('[data-toggle]');
        if (!(await state()).open) failures.push(`${at} a click on the toggle does not open the drawer`);
        await page.click('[data-close]');
        s = await state();
        if (s.open) failures.push(`${at} a click on the close button does not close the drawer`);
        notes.add(`mouse close button: focus goes to ${s.focus}`);
        await page.click('[data-toggle]');
        await page.mouse.click(dir === 'ltr' ? 360 : 15, 400);
        s = await state();
        if (s.open) failures.push(`${at} a click on the backdrop does not close the drawer`);
        if (s.focus === 'sidebar' || s.focus === 'close') failures.push(`${at} after the backdrop click, focus is left in the hidden drawer`);
        notes.add(`backdrop click: focus goes to ${s.focus}`);
        await ctx.close();
      }
    }
    for (const n of notes) t.diagnostic(n);
    report('drawer failures', failures);
  });
});

// The optional script documented on the app-shell page, read from the page
// itself so the test runs exactly what readers copy.
const INERT_SCRIPT = (() => {
  const mdx = readFileSync(join(ROOT, 'docs/src/content/docs/en/components/app-shell.mdx'), 'utf8').replace(/\r\n/g, '\n');
  const at = mdx.indexOf('## Drawer Focus in Firefox and Safari');
  const m = at < 0 ? null : /```js\n([\s\S]*?)```/.exec(mdx.slice(at));
  return m?.[1] ?? null;
})();

test('the optional inert script keeps focus in the drawer in every engine and undoes itself on close', { timeout: 600000 }, async (t) => {
  if (skipWithoutBuild(t)) return;
  assert.ok(INERT_SCRIPT, 'the app-shell page has no js snippet under "Drawer Focus in Firefox and Safari"');
  await eachEngine(t, async (t, b) => {
    const failures = [];
    for (const [build, css] of await builds()) {
      for (const dir of ['ltr', 'rtl']) {
        const at = `${build} ${dir}:`;
        // An element the author made inert must stay inert after the drawer closes.
        const body = '<div inert data-preinert><button type="button">already inert</button></div>' + docsShell() + `<script>${INERT_SCRIPT}</script>`;
        const { ctx, page } = await open(b, shellPage(css, body, { dir }), { width: 375 });
        const inertNow = () => page.evaluate(() => [...document.querySelectorAll('[inert]')].map((e) => e.dataset.slot ?? (e.hasAttribute('data-preinert') ? 'preinert' : e.localName)).sort().join(','));
        const focus = () => page.evaluate(() => { const a = document.activeElement; return a?.matches('[data-toggle]') ? 'toggle' : a?.matches('[data-close]') ? 'close' : a?.closest('[data-slot]')?.dataset.slot ?? 'none'; });
        const isOpen = () => page.evaluate(() => document.querySelector('[data-slot=sidebar]').matches(':popover-open'));
        const openByKeyboard = async () => { await page.focus('[data-toggle]'); await page.keyboard.press('Enter'); await page.waitForTimeout(50); };
        const resting = 'preinert';

        if (await inertNow() !== resting) failures.push(`${at} before opening, inert is on ${await inertNow()}`);

        await openByKeyboard();
        if (!(await isOpen())) failures.push(`${at} the drawer does not open`);
        const inertOpen = await inertNow();
        for (const slot of ['aside', 'banner', 'footer', 'header', 'main']) if (!inertOpen.split(',').includes(slot)) failures.push(`${at} open: ${slot} is not inert (${inertOpen})`);
        if (inertOpen.split(',').includes('sidebar')) failures.push(`${at} open: the drawer itself is inert`);
        if (await focus() !== 'close') failures.push(`${at} open: focus is on ${await focus()}, not the close button`);

        // Tab never leaves the drawer for the page behind it.
        for (let i = 0; i < 45; i++) {
          await page.keyboard.press('Tab');
          const f = await page.evaluate(FOCUSED);
          if (f.slot !== 'sidebar' && f.slot !== 'none') { failures.push(`${at} open: Tab reached ${f.slot} (${f.text})`); break; }
        }
        // Nor can a script or a click focus it.
        await page.evaluate(() => document.querySelector('[data-main-link]').focus());
        if (await focus() === 'main') failures.push(`${at} open: the main column can still take focus`);

        // Esc, the close button and the backdrop each close it and undo every inert it set.
        for (const how of ['Escape', 'close button', 'backdrop']) {
          if (!(await isOpen())) await openByKeyboard();
          if (how === 'Escape') await page.keyboard.press('Escape');
          else if (how === 'close button') { await page.focus('[data-close]'); await page.keyboard.press('Enter'); }
          else {
            const vw = await page.evaluate(() => document.documentElement.clientWidth);
            await page.mouse.click(dir === 'ltr' ? vw - 20 : 20, 400);
          }
          await page.waitForTimeout(50);
          if (await isOpen()) { failures.push(`${at} ${how} does not close the drawer`); continue; }
          if (await inertNow() !== resting) failures.push(`${at} after ${how}, inert is on ${await inertNow()}`);
          if (how !== 'backdrop' && await focus() !== 'toggle') failures.push(`${at} after ${how}, focus is on ${await focus()}, not the toggle`);
        }
        await ctx.close();
      }
    }
    report('inert script failures', failures);
  });
});

test('from 64rem the sidebar is a grid column: no popover state, no top layer, no light dismiss, no toggles', { timeout: 300000 }, async (t) => {
  if (skipWithoutBuild(t)) return;
  await eachEngine(t, async (t, b, engine) => {
    const failures = [];
    for (const [build, css] of await builds()) {
      const at = `${build}:`;
      const { ctx, page } = await open(b, shellPage(css, docsShell()), { width: 1280 });
      const state = () => page.evaluate(() => {
        const s = document.querySelector('[data-slot=sidebar]');
        const cs = getComputedStyle(s);
        const r = s.getBoundingClientRect();
        return {
          open: s.matches(':popover-open'),
          anyOpen: document.querySelectorAll(':popover-open').length,
          display: cs.display, position: cs.position, overlay: cs.getPropertyValue('overlay'),
          x: r.left, y: r.top, w: r.width,
          toggles: [...document.querySelectorAll('.app-shell-toggle')].map((el) => getComputedStyle(el).display),
        };
      });
      let s = await state();
      if (s.open || s.anyOpen) failures.push(`${at} the docked sidebar is an open popover`);
      if (s.display !== 'flex' || s.position !== 'sticky') failures.push(`${at} the docked sidebar is ${s.display} ${s.position}`);
      if (s.overlay && s.overlay !== 'none') failures.push(`${at} the docked sidebar is in the top layer (overlay: ${s.overlay})`);
      if (s.toggles.some((d) => d !== 'none')) failures.push(`${at} a drawer toggle is displayed on desktop (${s.toggles})`);

      // A click elsewhere and Esc leave it where it is: nothing to light-dismiss.
      const before = s;
      await page.mouse.click(700, 400);
      await page.keyboard.press('Escape');
      s = await state();
      if (s.display !== before.display || !near(s.x, before.x) || !near(s.w, before.w)) failures.push(`${at} a click outside or Esc changed the docked sidebar`);

      // Keyboard: the toggles are skipped, the sidebar's links come in DOM order.
      const stops = await tabStops(page, 12);
      if (stops.some((x) => /app-shell-toggle/.test(x.cls ?? ''))) failures.push(`${at} Tab reaches a drawer toggle on desktop`);
      if (!stops.some((x) => x.slot === 'sidebar')) failures.push(`${at} Tab never reaches the docked sidebar`);

      // What assistive technology is given.
      if (engine === 'chromium') {
        const side = await axNode(page, '[data-slot=sidebar]');
        if (side.role !== 'complementary' || side.name !== 'Documentation') failures.push(`${at} the docked sidebar is ${side.role} "${side.name}" in the accessibility tree`);
        if ('expanded' in side || 'modal' in side) failures.push(`${at} the docked sidebar carries popover state: ${JSON.stringify(side)}`);
        for (const sel of ['[data-toggle]', '[data-close]']) {
          const ax = await axNode(page, sel);
          if (!ax.ignored) failures.push(`${at} ${sel} is in the accessibility tree on desktop`);
        }
      } else {
        const snap = await page.locator('body').ariaSnapshot();
        if (!/complementary "Documentation"/.test(snap)) failures.push(`${at} no complementary "Documentation" in the ARIA snapshot`);
        if (/button "(Close navigation|Navigation)"/.test(snap)) failures.push(`${at} a drawer toggle is in the ARIA snapshot on desktop`);
      }

      // Opened on a phone and left open while the window grew: docked where the column is, no backdrop, Esc closes.
      await page.setViewportSize({ width: 375, height: HEIGHT });
      await page.click('[data-toggle]');
      await page.setViewportSize({ width: 1280, height: HEIGHT });
      s = await state();
      const backdrop = await page.evaluate(() => getComputedStyle(document.querySelector('[data-slot=sidebar]'), '::backdrop').display);
      if (!s.open) failures.push(`${at} resizing closed the open drawer`);
      if (!near(s.x, 0) || !near(s.y, TOKEN.header) || !near(s.w, TOKEN.sidebar)) failures.push(`${at} the drawer left open is not drawn where the column is (${s.x}, ${s.y}, ${s.w})`);
      if (backdrop !== 'none') failures.push(`${at} the drawer left open still has a backdrop on desktop`);
      await page.keyboard.press('Escape');
      s = await state();
      if (s.open || s.display !== 'flex' || s.position !== 'sticky') failures.push(`${at} after Esc the sidebar is not back in the grid`);
      await ctx.close();
    }
    report('desktop sidebar failures', failures);
  });
});

// ── Keyboard order and focus rings ─────────────────────────────────────────

test('Tab goes banner → header → sidebar → main → aside', { timeout: 300000 }, async (t) => {
  if (skipWithoutBuild(t)) return;
  await eachEngine(t, async (t, b, engine) => {
    const failures = [];
    const [[, css]] = await builds();
    for (const dir of ['ltr', 'rtl']) {
      const { ctx, page } = await open(b, shellPage(css, docsShell(), { dir }));
      const stops = await tabStops(page, 70);
      // An engine that skips links on Tab (WebKit, as Safari does by default)
      // cannot reach a slot that holds only links: leave those out.
      const links = stops.some((s) => s.tag === 'a');
      if (!links) t.diagnostic(`${engine} skips links on Tab`);
      const reachable = await page.evaluate((links) => {
        const sel = 'button, input, summary, select, textarea, [tabindex]:not([tabindex="-1"])' + (links ? ', a[href]' : '');
        return [...document.querySelectorAll('[data-slot]')].filter((s) => [...s.querySelectorAll(sel)].some((el) => el.checkVisibility())).map((s) => s.dataset.slot);
      }, links);
      const expected = ['banner', 'header', 'sidebar', 'main', 'aside'].filter((s) => reachable.includes(s));
      // The slots in the order Tab visits them, up to where it leaves the page.
      const seq = [];
      for (const x of stops) {
        if (expected.includes(x.slot)) seq.push(expected.indexOf(x.slot));
        else if (seq.length) break;
      }
      const visited = [...new Set(seq)].map((i) => expected[i]);
      if (JSON.stringify(visited) !== JSON.stringify(expected)) failures.push(`${dir}: Tab visits ${visited.join(' → ')}, expected ${expected.join(' → ')}`);
      const back = seq.findIndex((s, i) => i > 0 && s < seq[i - 1]);
      if (back > 0) failures.push(`${dir}: Tab goes back to ${expected[seq[back]]} after ${expected[seq[back - 1]]}`);
      await ctx.close();
    }
    report('keyboard order failures', failures);
  });
});

/** The ring of the focused element: width, contrast with what is under it, and whether its scroll container clips it. */
const RING = `(() => {
  ${COLOR_JS}
  const el = document.activeElement;
  if (!el || el === document.body) return null;
  const ringEl = el.closest('.banner-dismiss') ?? el;
  const cs = getComputedStyle(ringEl);
  const width = parseFloat(cs.outlineWidth);
  const offset = parseFloat(cs.outlineOffset);
  const under = offset >= 0 ? backdrop(ringEl.parentElement) : backdrop(ringEl);
  const color = parse(cs.outlineColor);
  const contrast = color ? ratio(over(color, under), under) : 0;
  const r = ringEl.getBoundingClientRect();
  const out = Math.max(0, offset + width);
  let clipped = false;
  for (let n = ringEl.parentElement; n; n = n.parentElement) {
    const o = getComputedStyle(n);
    if (o.overflowX !== 'visible' || o.overflowY !== 'visible') {
      const c = n.getBoundingClientRect();
      const left = c.left + n.clientLeft, right = left + n.clientWidth;
      clipped = r.left - out < left - 0.5 || r.right + out > right + 0.5;
      break;
    }
  }
  return { what: (el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 24), cls: String(ringEl.className), style: cs.outlineStyle, width, contrast: +contrast.toFixed(2), clipped };
})()`;

test('every interactive part shows a focus ring ≥ 2px at ≥ 3:1 that its scroll container does not clip', { timeout: 600000 }, async (t) => {
  if (skipWithoutBuild(t)) return;
  await eachEngine(t, async (t, b) => {
    const failures = [];
    const checked = new Set();
    const [[, css]] = await builds();
    for (const theme of THEMES) {
      for (const [name, body, width, extra] of [
        ['docs', docsShell({ spy: false }), 1440, 70],
        ['dashboard', dashboardShell(), 1440, 16],
        ['drawer', docsShell(), 375, 0],
      ]) {
        const { ctx, page } = await open(b, shellPage(css, body, { theme }), { width });
        const here = new Set();
        const measure = async () => {
          const ring = await page.evaluate(RING);
          if (!ring) return;
          const kind = ring.cls.split(/\s+/).find((c) => /^(sidebar-item|banner-dismiss|toc-link|app-shell-toggle|btn)$/.test(c)) ?? (await page.evaluate(() => document.activeElement.matches('.sidebar-group > summary') ? 'sidebar-group summary' : '')) ;
          if (!kind) return;
          checked.add(kind);
          here.add(kind);
          const at = `${theme} ${name} ${kind} "${ring.what}":`;
          if (ring.style === 'none' || ring.width < 2) failures.push(`${at} ring ${ring.style} ${ring.width}px`);
          else if (ring.contrast < 3) failures.push(`${at} ring contrast ${ring.contrast}`);
          if (ring.clipped) failures.push(`${at} ring clipped by its scroll container`);
        };
        if (name === 'drawer') {
          // Tab to the toggle, open the drawer from the keyboard, then walk into it.
          for (let i = 0; i < 4 && !(await page.evaluate(() => document.activeElement?.matches('[data-toggle]'))); i++) await page.keyboard.press('Tab');
          await measure();
          await page.keyboard.press('Enter');
          await page.waitForTimeout(50);
          await measure();
          for (let i = 0; i < 4; i++) { await page.keyboard.press('Tab'); await measure(); }
        } else {
          await page.evaluate(() => document.activeElement?.blur());
          for (let i = 0; i < extra; i++) { await page.keyboard.press('Tab'); await measure(); }
          // An engine that skips links on Tab (WebKit): focus them from script
          // right after a key press, which keeps :focus-visible.
          for (const [kind, sel] of [['sidebar-item', 'a.sidebar-item'], ['toc-link', '.toc-link']]) {
            if (here.has(kind) || !(await page.locator(sel).count())) continue;
            await page.keyboard.press('Shift');
            await page.evaluate((sel) => document.querySelector(sel).focus(), sel);
            await measure();
            if (here.has(kind)) t.diagnostic(`${theme} ${name}: ${kind} not reachable by Tab; focused from script`);
          }
        }
        await ctx.close();
      }
    }
    for (const kind of ['sidebar-item', 'sidebar-group summary', 'banner-dismiss', 'toc-link', 'app-shell-toggle']) {
      if (!checked.has(kind)) failures.push(`never reached a focused ${kind}`);
    }
    t.diagnostic(`rings checked on: ${[...checked].join(', ')}`);
    report('focus ring failures', failures);
  });
});

// ── Contrast (Chromium: the CSS is the same everywhere) ────────────────────

const CONTRAST = `(() => {
  ${COLOR_JS}
  const out = [];
  const text = (probe, el, min) => {
    if (!el) return out.push({ probe, missing: true });
    const bg = backdrop(el);
    out.push({ probe, min, ratio: +ratio(over(parse(getComputedStyle(el).color), bg), bg).toFixed(2) });
  };
  const fill = (probe, color, under, min) => out.push({ probe, min, ratio: +ratio(over(parse(color), under), under).toFixed(2) });
  for (const p of ['item', 'current', 'current-class', 'summary', 'nested-summary', 'title', 'icon-item', 'list-current', 'nested-current', 'empty-title', 'empty-desc']) {
    const el = document.querySelector('[data-probe="' + p + '"]');
    if (el) text(p + (globalThis.__state ? ' ' + globalThis.__state : ''), el, 4.5);
  }
  for (const el of document.querySelectorAll('[data-toc]')) text('toc ' + el.dataset.toc + (el.matches('[aria-current]') ? ' (current)' : ''), el, 4.5);
  for (const el of document.querySelectorAll('[data-banner]')) {
    text('banner ' + el.dataset.banner, el.querySelector('.banner-content'), 4.5);
    const a = el.querySelector('.banner-content a');
    if (a) text('banner ' + el.dataset.banner + ' link', a, 4.5);
  }
  // The rail and the toc segment against the surface they sit on.
  for (const el of document.querySelectorAll('.sidebar-sub .sidebar-item[aria-current="page"], .sidebar-sub .sidebar-active')) {
    fill('rail ' + el.textContent.trim(), getComputedStyle(el, '::before').backgroundColor, backdrop(el.closest('.sidebar-sub')), 3);
  }
  const cur = document.querySelector('.toc-rail .toc-link[aria-current]');
  if (cur) fill('toc rail segment', getComputedStyle(cur).borderInlineStartColor, backdrop(cur.parentElement), 3);
  return JSON.stringify(out);
})()`;

test('nav, toc, banner and empty-state text ≥ 4.5:1, the rails ≥ 3:1, in every theme and both builds', { timeout: 300000 }, async (t) => {
  if (skipWithoutBuild(t)) return;
  const b = await browser('chromium');
  if (!b) return skip(t, 'Chromium is not available');
  const failures = [];
  let count = 0;
  for (const [build, css] of await builds()) {
    for (const theme of THEMES) {
      for (const [name, body, width, hover] of [
        ['docs', docsShell({ spy: false }) + BANNERS, 1440, false],
        ['docs hover', docsShell({ spy: false }), 1440, true],
        ['dashboard', dashboardShell(), 1440, false],
        ['drawer', docsShell({ spy: false }), 375, false],
      ]) {
        const { ctx, page } = await open(b, shellPage(css, body, { theme }), { width });
        if (name === 'drawer') await page.click('[data-toggle]');
        if (hover) {
          const cdp = await ctx.newCDPSession(page);
          await cdp.send('DOM.enable');
          await cdp.send('CSS.enable');
          const { root } = await cdp.send('DOM.getDocument', { depth: -1 });
          const { nodeIds } = await cdp.send('DOM.querySelectorAll', { nodeId: root.nodeId, selector: '[data-probe], .toc-link' });
          for (const nodeId of nodeIds) await cdp.send('CSS.forcePseudoState', { nodeId, forcedPseudoClasses: ['hover'] });
          await page.evaluate(() => { globalThis.__state = 'hover'; });
        }
        const rows = JSON.parse(await page.evaluate(CONTRAST));
        for (const r of rows) {
          count++;
          if (r.missing) failures.push(`${build} ${theme} ${name}: ${r.probe} is missing`);
          else if (r.ratio < r.min) failures.push(`${build} ${theme} ${name}: ${r.probe} ${r.ratio} < ${r.min}`);
        }
        await ctx.close();
      }
    }
  }
  t.diagnostic(`${count} pairs measured`);
  report('contrast failures', failures);
});

// ── Behavior ───────────────────────────────────────────────────────────────

test('aria-current and sidebar-active look the same, aria-current="false" does not, and the rail sits on the guide', { timeout: 300000 }, async (t) => {
  if (skipWithoutBuild(t)) return;
  await eachEngine(t, async (t, b) => {
    const failures = [];
    for (const [build, css] of await builds()) {
      for (const dir of ['ltr', 'rtl']) {
        const { ctx, page } = await open(b, shellPage(css, docsShell(), { dir }));
        const m = await page.evaluate(() => {
          const look = (p) => {
            const el = document.querySelector(`[data-probe="${p}"]`);
            const cs = getComputedStyle(el);
            const be = getComputedStyle(el, '::before');
            return { bg: cs.backgroundColor, color: cs.color, weight: cs.fontWeight, rail: be.content !== 'none' ? be.backgroundColor : 'none' };
          };
          const el = document.querySelector('[data-probe=current]');
          const sub = el.closest('.sidebar-sub');
          const r = el.getBoundingClientRect(), sr = sub.getBoundingClientRect();
          const be = getComputedStyle(el, '::before');
          const rtl = getComputedStyle(el).direction === 'rtl';
          const railW = parseFloat(be.width);
          const railCenter = rtl ? r.right - parseFloat(be.right) - railW / 2 : r.left + parseFloat(be.left) + railW / 2;
          const guideW = parseFloat(rtl ? getComputedStyle(sub).borderRightWidth : getComputedStyle(sub).borderLeftWidth);
          const guideCenter = rtl ? sr.right - guideW / 2 : sr.left + guideW / 2;
          return { item: look('item'), current: look('current'), cls: look('current-class'), no: look('current-false'), railCenter, guideCenter, railW };
        });
        const at = `${build} ${dir}:`;
        if (JSON.stringify(m.current) !== JSON.stringify(m.cls)) failures.push(`${at} sidebar-active ${JSON.stringify(m.cls)} differs from aria-current ${JSON.stringify(m.current)}`);
        if (JSON.stringify(m.no) !== JSON.stringify(m.item)) failures.push(`${at} aria-current="false" ${JSON.stringify(m.no)} is not the resting look ${JSON.stringify(m.item)}`);
        if (m.current.bg === m.item.bg || m.current.rail === 'none') failures.push(`${at} the current item has no fill or no rail`);
        if (m.railW !== 2 || Math.abs(m.railCenter - m.guideCenter) > 0.5) failures.push(`${at} the rail (${m.railW}px at ${m.railCenter}) is not on the guide line (${m.guideCenter})`);
        await ctx.close();
      }
    }
    report('current-item failures', failures);
  });
});

test('groups open and close by mouse and keyboard in every engine', { timeout: 300000 }, async (t) => {
  if (skipWithoutBuild(t)) return;
  await eachEngine(t, async (t, b) => {
    const failures = [];
    const [[, css]] = await builds();
    for (const [name, body, group] of [['docs group', docsShell(), 'g0'], ['nested summary', dashboardShell(), 'projects']]) {
      const { ctx, page } = await open(b, shellPage(css, body));
      const state = () => page.evaluate((g) => {
        const d = document.querySelector(`[data-group="${g}"]`);
        const s = d.querySelector('summary');
        const list = d.querySelector('.sidebar-sub');
        return { open: d.open, shown: list.getBoundingClientRect().height > 0 && list.checkVisibility(), rotate: getComputedStyle(s, '::after').rotate, intro: document.querySelector('[data-group=intro]')?.open };
      }, group);
      const first = await state();
      await page.click(`[data-group="${group}"] > summary`);
      await page.waitForTimeout(50);
      const clicked = await state();
      if (clicked.open === first.open || clicked.shown !== clicked.open) failures.push(`${name}: a click does not toggle it (${JSON.stringify(first)} → ${JSON.stringify(clicked)})`);
      if (clicked.rotate === first.rotate) failures.push(`${name}: the chevron does not turn (${first.rotate})`);
      if (name === 'docs group' && clicked.open && clicked.intro) failures.push(`${name}: name="docs-nav" did not close the other group`);
      await page.focus(`[data-group="${group}"] > summary`);
      await page.keyboard.press('Enter');
      await page.waitForTimeout(50);
      const entered = await state();
      if (entered.open === clicked.open || entered.shown !== entered.open) failures.push(`${name}: Enter does not toggle it`);
      await page.keyboard.press('Space');
      await page.waitForTimeout(50);
      const spaced = await state();
      if (spaced.open === entered.open || spaced.shown !== spaced.open) failures.push(`${name}: Space does not toggle it`);
      await ctx.close();
    }
    report('group failures', failures);
  });
});

test('toc: the server\'s aria-current is lit; toc-spy follows the scroll where the browser can, and falls back to aria-current', { timeout: 300000 }, async (t) => {
  if (skipWithoutBuild(t)) return;
  await eachEngine(t, async (t, b, engine) => {
    const failures = [];
    for (const [build, css] of await builds()) {
      for (const spy of [false, true]) {
        const { ctx, page } = await open(b, shellPage(css, docsShell({ spy })));
        // Lit: any part of the current look (weight 500, primary-text, the
        // 2px rail), so a half-reset link counts as lit too.
        const lit = () => page.evaluate(() => {
          const rest = getComputedStyle(document.querySelector('[data-toc="add"]')).color;
          return [...document.querySelectorAll('[data-toc]')].filter((a) => {
            const cs = getComputedStyle(a);
            return parseInt(cs.fontWeight, 10) >= 500 || cs.borderInlineStartWidth === '2px' || cs.color !== rest;
          }).map((a) => a.dataset.toc);
        });
        const supported = await page.evaluate(() => CSS.supports('scroll-target-group', 'auto'));
        const at = `${build} ${spy ? 'toc-spy' : 'toc'}:`;
        await page.evaluate(() => document.getElementById('troubleshoot').scrollIntoView());
        await page.waitForTimeout(200);
        const after = await lit();
        if (!spy || !supported) {
          if (JSON.stringify(after) !== '["manage"]') failures.push(`${at} lit ${JSON.stringify(after)} instead of the aria-current link`);
        } else if (JSON.stringify(after) !== '["troubleshoot"]') {
          failures.push(`${at} after scrolling to #troubleshoot, lit ${JSON.stringify(after)}`);
        }
        if (spy) t.diagnostic(`${build}: toc-spy ${supported ? 'follows the scroll' : 'not supported: aria-current shown'}`);
        await ctx.close();
      }
    }
    report('toc failures', failures);
  });
});

test('banner: dismiss is a button named Dismiss, hides the banner by click, Enter and Space with no script, and its ring shows', { timeout: 300000 }, async (t) => {
  if (skipWithoutBuild(t)) return;
  await eachEngine(t, async (t, b, engine) => {
    const failures = [];
    for (const [build, css] of await builds()) {
      const { ctx, page } = await open(b, shellPage(css, docsShell()));
      const at = `${build}:`;
      if (engine === 'chromium') {
        const ax = await axNode(page, '[data-dismiss]');
        if (ax.role !== 'button' || ax.name !== 'Dismiss') failures.push(`${at} dismiss is ${ax.role} "${ax.name}" in the accessibility tree`);
        for (const k of ['checked', 'expanded', 'pressed', 'haspopup']) if (k in ax) failures.push(`${at} dismiss exposes a ${k} state (${ax[k]})`);
        t.diagnostic(`${build} accessibility node: ${JSON.stringify(ax)}`);
      }
      // The state dialog is never rendered, so no engine puts a dialog in the tree.
      const snap = await page.locator('[data-part=banner]').ariaSnapshot();
      if (!/button "Dismiss"/.test(snap) || /checkbox|dialog/.test(snap)) failures.push(`${at} ARIA snapshot: ${snap.replace(/\n/g, ' | ')}`);
      const state = await page.evaluate(() => { const r = document.querySelector('[data-banner-state]').getBoundingClientRect(); return r.width + r.height; });
      if (state !== 0) failures.push(`${at} the banner-state dialog takes up space (${state})`);
      const shown = () => page.evaluate(() => getComputedStyle(document.querySelector('[data-part=banner]')).display !== 'none');
      const url = page.url();

      for (const how of ['click', 'Enter', 'Space']) {
        await page.setContent(shellPage(css, docsShell()));
        if (how === 'click') await page.click('[data-probe=dismiss]');
        else { await page.focus('[data-dismiss]'); await page.keyboard.press(how); }
        if (await shown()) failures.push(`${at} ${how} on dismiss does not hide the banner`);
        if (page.url() !== url) failures.push(`${at} ${how} on dismiss navigated to ${page.url()}`);
        if (!(await page.evaluate(() => getComputedStyle(document.querySelector('[data-part=banner-inset]')).display !== 'none'))) failures.push(`${at} ${how} on one dismiss also hid the other banner`);
      }
      await page.setContent(shellPage(css, docsShell()));
      await page.evaluate(() => document.activeElement?.blur());
      for (let i = 0; i < 3 && !(await page.evaluate(() => document.activeElement?.matches('[data-dismiss]'))); i++) await page.keyboard.press('Tab');
      const ring = await page.evaluate(RING);
      if (!ring || ring.style === 'none' || ring.width < 2) failures.push(`${at} no focus ring on the dismiss (${JSON.stringify(ring)})`);
      await ctx.close();
    }
    report('banner failures', failures);
  });
});

test('reduced motion: no transitions on the drawer, groups, items, toc links or dismiss', { timeout: 300000 }, async (t) => {
  if (skipWithoutBuild(t)) return;
  await eachEngine(t, async (t, b) => {
    const failures = [];
    const [[, css]] = await builds();
    for (const reducedMotion of ['no-preference', 'reduce']) {
      const { ctx, page } = await open(b, shellPage(css, docsShell()), { width: 375, reducedMotion });
      const d = await page.evaluate(() => {
        const dur = (el, pseudo) => getComputedStyle(el, pseudo).transitionDuration.split(',').map(parseFloat).reduce((a, x) => Math.max(a, x), 0);
        const q = (s) => document.querySelector(s);
        return {
          drawer: dur(q('[data-slot=sidebar]')),
          group: dur(q('.sidebar-group')),
          summary: dur(q('.sidebar-group > summary')),
          chevron: dur(q('.sidebar-group > summary'), '::after'),
          content: CSS.supports('selector(::details-content)') ? dur(q('.sidebar-group'), '::details-content') : null,
          item: dur(q('.sidebar-item')),
          toc: dur(q('.toc-link')),
          dismiss: dur(q('.banner-dismiss')),
        };
      });
      for (const [part, s] of Object.entries(d)) {
        if (s === null) continue;
        if (reducedMotion === 'reduce' && s > 0) failures.push(`${part} still transitions (${s}s) under reduced motion`);
        if (reducedMotion === 'no-preference' && s === 0) failures.push(`${part} has no transition to reduce`);
      }
      await ctx.close();
    }
    report('motion failures', failures);
  });
});

test('modal-slide-start/-end, drawer-start/-end and the breadcrumb separator mirror in RTL', { timeout: 300000 }, async (t) => {
  if (skipWithoutBuild(t)) return;
  await eachEngine(t, async (t, b) => {
    const failures = [];
    for (const [build, css] of await builds()) {
      for (const dir of ['ltr', 'rtl']) {
        const { ctx, page } = await open(b, shellPage(css, RTL_FIXTURE, { dir }), { width: 800 });
        const m = await page.evaluate(() => {
          const vw = document.documentElement.clientWidth;
          const modal = Object.fromEntries([...document.querySelectorAll('[data-m]')].map((el) => [el.dataset.m, getComputedStyle(el).getPropertyValue('--_modal-slide-translate').trim()]));
          const drawer = Object.fromEntries([...document.querySelectorAll('[data-d]')].map((el) => {
            // WebKit does not render a closed drawer (drawer/base.css): render
            // it as the other engines do, to see the side it waits on.
            el.style.display = 'grid';
            const r = el.querySelector('.drawer-content').getBoundingClientRect();
            el.style.removeProperty('display');
            return [el.dataset.d, r.right <= 1 ? 'off-left' : r.left >= vw - 1 ? 'off-right' : `in view ${Math.round(r.left)}..${Math.round(r.right)}`];
          }));
          // The separator is a box with two borders, rotated: it points where the
          // corner between its bordered sides ends up after the transform.
          const sep = getComputedStyle(document.querySelector('[data-crumb]'), '::before');
          const v = [[sep.borderTopWidth, 0, -1], [sep.borderRightWidth, 1, 0], [sep.borderBottomWidth, 0, 1], [sep.borderLeftWidth, -1, 0]]
            .filter(([w]) => parseFloat(w) > 0).reduce(([x, y], [, dx, dy]) => [x + dx, y + dy], [0, 0]);
          const [a, b, c, d] = new DOMMatrixReadOnly(sep.transform === 'none' ? undefined : sep.transform).toFloat64Array().filter((_, i) => [0, 1, 4, 5].includes(i));
          const [px, py] = [a * v[0] + c * v[1], b * v[0] + d * v[1]];
          const separator = Math.abs(py) > 0.2 * Math.abs(px) ? (py > 0 ? 'down' : 'up') : px > 0 ? 'right' : 'left';
          return { modal, drawer, separator };
        });
        const at = `${build} ${dir}:`;
        const want = dir === 'ltr'
          ? { modal: { start: '100% 0', end: '-100% 0' }, drawer: { default: 'off-left', start: 'off-left', end: 'off-right' } }
          : { modal: { start: '-100% 0', end: '100% 0' }, drawer: { default: 'off-right', start: 'off-right', end: 'off-left' } };
        for (const k of ['start', 'end']) if (m.modal[k] !== want.modal[k]) failures.push(`${at} modal-slide-${k} translates ${m.modal[k]}, not ${want.modal[k]}`);
        for (const k of ['default', 'start', 'end']) if (m.drawer[k] !== want.drawer[k]) failures.push(`${at} closed drawer ${k} is ${m.drawer[k]}, not ${want.drawer[k]}`);
        const toward = dir === 'ltr' ? 'right' : 'left';
        if (m.separator !== toward) failures.push(`${at} the breadcrumb separator points ${m.separator}, not ${toward}`);

        // Open, every drawer is in view.
        const opened = await page.evaluate(() => {
          const vw = document.documentElement.clientWidth;
          return [...document.querySelectorAll('[data-d]')].map((el) => {
            el.classList.add('drawer-open');
            const r = el.querySelector('.drawer-content').getBoundingClientRect();
            el.classList.remove('drawer-open');
            return r.left >= -1 && r.right <= vw + 1 ? null : `${el.dataset.d} at ${Math.round(r.left)}..${Math.round(r.right)}`;
          }).filter(Boolean);
        });
        for (const o of opened) failures.push(`${at} open drawer ${o} is not in view`);
        await ctx.close();
      }
    }
    report('RTL failures', failures);
  });
});

// ── What each engine lacks ─────────────────────────────────────────────────

test('what each engine lacks (reported, not failed)', { timeout: 120000 }, async (t) => {
  await eachEngine(t, async (t, b) => {
    const { ctx, page } = await open(b, '<!doctype html><p>x</p>');
    const f = await page.evaluate(() => ({
      'interactivity: inert (modal drawer)': CSS.supports('interactivity', 'inert'),
      '::details-content (group animation)': CSS.supports('selector(::details-content)'),
      'interpolate-size (animate to auto)': CSS.supports('interpolate-size', 'allow-keywords'),
      'scroll-target-group + :target-current (toc-spy)': CSS.supports('scroll-target-group', 'auto') && CSS.supports('selector(:target-current)'),
      'overlay transition (drawer exit)': CSS.supports('overlay', 'auto'),
      'popover': Object.hasOwn(HTMLElement.prototype, 'popover'),
      '@starting-style': typeof CSSStartingStyleRule !== 'undefined',
      'prefers-reduced-transparency': matchMedia('(prefers-reduced-transparency: no-preference)').matches || matchMedia('(prefers-reduced-transparency: reduce)').matches,
      'details name (exclusive groups)': Object.hasOwn(HTMLDetailsElement.prototype, 'name'),
    }));
    const missing = Object.entries(f).filter(([, v]) => !v).map(([k]) => k);
    t.diagnostic(missing.length ? `lacks: ${missing.join('; ')}` : 'has every enhancement');
    // The essentials must be there for the shell to work at all.
    assert.ok(f.popover, 'popover is required for the drawer');
    await ctx.close();
  });
});
