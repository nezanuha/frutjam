/**
 * Modal, drawer and popover take focus as they open, in three browser engines.
 *
 * Opening a modal dialog or a popover moves focus to its autofocus element,
 * and a script often focuses a field right after showModal(). Both fail while
 * the element is visibility: hidden, and a transition of visibility to
 * visible is still hidden at its start: focus would stay on the page behind
 * (WCAG 2.4.3 Focus Order) and a keyboard user's next Tab would land outside
 * the dialog. So opening makes each of them visible at once; closing still
 * fades or slides them out.
 *
 * WebKit also picks the field before it restyles a dialog that stays
 * rendered while closed, as the modal and the drawer do so that they can
 * animate out: focus stays on the trigger behind it, or on nothing. There a
 * closed modal or drawer is not rendered (an @supports query only WebKit
 * matches), so it closes at once instead of animating out.
 *
 * Each one here opens twice (the first open and a reopen), with motion and
 * with reduced motion, through the CDN bundle and the Tailwind plugin build.
 * Every time its autofocus field takes focus, and so does a field focused by
 * script as it opens. Whether the engine autofocuses in a dialog that stays
 * rendered is measured on a plain <dialog> without Frutjam: where it does,
 * a closed modal or drawer must stay rendered and animate out; where it does
 * not, it must not be rendered. With motion, they animate in either way.
 *
 * Playwright drives Chromium (the installed Chrome), Firefox and WebKit. An
 * engine that is not installed is skipped (`npx playwright install firefox
 * webkit`), except under npm run test:full, which runs all three; npm test
 * runs Chromium only. OVERLAY_ENGINES (comma-separated) limits a run.
 */
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import postcss from 'postcss';
import tailwindcss from '@tailwindcss/postcss';
import { CSS, ROOT, findChrome } from './lib/chrome.mjs';
import { launchEngine } from './lib/pointer.mjs';

let pw = null;
try { pw = await import('playwright'); } catch {}

const FULL = process.env.TEST_FULL === '1';
const skip = (t, why) => (FULL ? assert.fail(why) : t.skip(why));
const ENGINES = process.env.OVERLAY_ENGINES?.split(',').map((e) => e.trim()) ?? ['chromium', 'firefox', 'webkit'];

const FIXTURE = `
<dialog class="modal" id="modal"><div class="modal-content"><input id="modal-field" aria-label="Field" autofocus><button type="button">OK</button></div></dialog>
<dialog class="modal modal-slide-end" id="modal-slide"><div class="modal-content"><input id="modal-slide-field" aria-label="Field" autofocus></div></dialog>
<dialog class="drawer" id="drawer"><div class="drawer-content"><input id="drawer-field" aria-label="Field" autofocus></div><form method="dialog" class="drawer-backdrop"><button>Close</button></form></dialog>
<dialog class="drawer drawer-end" id="drawer-end"><div class="drawer-content"><input id="drawer-end-field" aria-label="Field" autofocus></div><form method="dialog" class="drawer-backdrop"><button>Close</button></form></dialog>
<dialog class="drawer" id="drawer-show"><div class="drawer-content"><input id="drawer-show-field" aria-label="Field" autofocus></div><form method="dialog" class="drawer-backdrop"><button>Close</button></form></dialog>
<button type="button" class="popover-toggle btn" popovertarget="popover">Open</button>
<div popover id="popover" class="popover-content"><input id="popover-field" aria-label="Field" autofocus></div>`;

// [id, how it opens, how it closes, the element that animates in, the one that stays visible closing, a dialog that stays rendered]
const OVERLAYS = [
  ['modal', 'showModal', 'close', '#modal .modal-content', '#modal', true],
  ['modal-slide', 'showModal', 'close', '#modal-slide .modal-content', '#modal-slide', true],
  ['drawer', 'showModal', 'close', '#drawer .drawer-content', '#drawer .drawer-content', true],
  ['drawer-end', 'showModal', 'close', '#drawer-end .drawer-content', '#drawer-end .drawer-content', true],
  // The drawer's doc pages open it with show(), not as a modal.
  ['drawer-show', 'show', 'close', '#drawer-show .drawer-content', '#drawer-show .drawer-content', true],
  ['popover', 'showPopover', 'hidePopover', '#popover', null, false],
];

// ── Browsers and stylesheets ───────────────────────────────────────────────

const browsers = new Map();
after(async () => {
  for (const b of browsers.values()) await (await b.catch(() => null))?.close().catch(() => {});
});

function browser(name) {
  if (!browsers.has(name)) {
    browsers.set(name, (async () => (pw ? launchEngine(pw, name, name === 'chromium' ? findChrome() : undefined) : null))());
  }
  return browsers.get(name);
}

let built;
/** [build name, CSS text]: the CDN bundle and, when dist/plugin.js is there, the plugin build. */
function builds() {
  return (built ??= (async () => {
    const out = [['bundle', readFileSync(CSS, 'utf8')]];
    const plugin = join(ROOT, 'dist', 'plugin.js');
    if (existsSync(plugin)) {
      const classes = [...new Set([...FIXTURE.matchAll(/class="([^"]+)"/g)].flatMap((m) => m[1].split(/\s+/)))].join(' ');
      const input = `@import "tailwindcss";\n@plugin "${pathToFileURL(plugin).href}" { logs: false; }\n@source inline("${classes}");`;
      const { css } = await postcss([tailwindcss({ base: ROOT, optimize: false })]).process(input, { from: join(ROOT, 'overlays-plugin.css') });
      out.push(['@plugin', css]);
    }
    return out;
  })());
}

const report = (title, failures) =>
  assert.deepEqual(failures, [], `\n  ${failures.length} ${title}\n\n  ${failures.join('\n  ')}\n`);

// ── Page-side check ────────────────────────────────────────────────────────

/**
 * Whether the engine autofocuses in a plain <dialog> that stays rendered
 * while closed (display: block, hidden until open), with no transition.
 */
const AUTOFOCUS_IN_RENDERED_DIALOG = () => {
  const style = document.createElement('style');
  style.textContent = '#probe { display: block; visibility: hidden } #probe[open] { visibility: visible }';
  const d = document.createElement('dialog');
  d.id = 'probe';
  d.innerHTML = '<input autofocus aria-label="Probe">';
  document.body.append(style, d);
  getComputedStyle(d).visibility;
  d.showModal();
  const ok = document.activeElement === d.firstChild;
  d.close();
  d.remove();
  style.remove();
  return ok;
};

/**
 * Opens each overlay twice (the first open and a reopen) and records what
 * holds focus right after it opens, whether its field then takes focus from
 * a script, and the look of the element that animates in, at once and once
 * its transitions have finished. Then it closes it and records whether it is
 * still visible at once (closing animates) and hidden once the transitions
 * have finished. It waits for the transitions themselves, not for a time: a
 * busy machine can draw no frame for longer than a transition lasts.
 */
const RUN = async (overlays) => {
  const look = (el) => { const cs = getComputedStyle(el); return `${cs.opacity} ${cs.translate} ${cs.scale}`; };
  const settle = (el) => Promise.race([
    Promise.all(el.getAnimations({ subtree: true }).map((a) => a.finished.catch(() => {}))),
    new Promise((r) => setTimeout(r, 5000)),
  ]);
  const out = [];
  for (const [id, open, close, entering, leaving] of overlays) {
    const el = document.getElementById(id);
    const field = document.getElementById(`${id}-field`);
    const closedDisplay = getComputedStyle(el).display;
    for (let i = 1; i <= 2; i++) {
      el[open]();
      const focused = document.activeElement?.id || document.activeElement?.tagName.toLowerCase();
      document.body.focus();
      field.focus();
      const scripted = document.activeElement === field;
      const enterStart = look(document.querySelector(entering));
      await settle(el);
      const enterEnd = look(document.querySelector(entering));
      el[close]();
      const target = leaving && document.querySelector(leaving);
      const during = target && getComputedStyle(target).visibility;
      await settle(el);
      const after = target && getComputedStyle(target).visibility;
      out.push({ id, i, closedDisplay, focused, scripted, enterStart, enterEnd, during, after });
    }
  }
  return out;
};

// ── Tests ──────────────────────────────────────────────────────────────────

test('modal, drawer and popover focus their autofocus field on every open, in every engine', { timeout: 300000 }, async (t) => {
  if (!existsSync(CSS)) return skip(t, 'dist/frutjam.min.css is missing: run npm run build first');
  for (const engine of ENGINES) {
    await t.test(engine, async (t) => {
      const b = await browser(engine);
      if (!b) return skip(t, pw ? `${engine} is not installed: npx playwright install ${engine}` : 'playwright is not installed');
      const failures = [];
      for (const [build, css] of await builds()) {
        for (const reducedMotion of ['no-preference', 'reduce']) {
          const ctx = await b.newContext({ viewport: { width: 1280, height: 800 }, reducedMotion });
          const page = await ctx.newPage();
          try {
            await page.setContent(`<!doctype html><html data-theme="light"><head><meta charset="utf-8"><style>${css}</style></head><body>${FIXTURE}</body></html>`);
            const motion = reducedMotion === 'no-preference';
            const autofocus = await page.evaluate(AUTOFOCUS_IN_RENDERED_DIALOG);
            const rendered = Object.fromEntries(OVERLAYS.map((o) => [o[0], o[5]]));
            for (const r of await page.evaluate(RUN, OVERLAYS)) {
              const where = `${build}, ${motion ? 'motion' : 'reduced motion'}: ${r.id}, open ${r.i}`;
              if (r.focused !== `${r.id}-field`) failures.push(`${where}: focus is on ${r.focused}, not the autofocus field`);
              if (!r.scripted) failures.push(`${where}: its field does not take focus from a script as it opens`);
              if (motion && r.enterStart === r.enterEnd) failures.push(`${where}: appears at once (${r.enterEnd}), it does not animate in`);
              if (rendered[r.id] && autofocus && r.closedDisplay === 'none') failures.push(`${where}: not rendered while closed, so it cannot animate out, in an engine that would focus it rendered`);
              if (rendered[r.id] && !autofocus && r.closedDisplay !== 'none') failures.push(`${where}: rendered while closed (${r.closedDisplay}) in an engine that then does not focus its field`);
              if (motion && autofocus && r.during && r.during !== 'visible') failures.push(`${where}: hidden at once on closing, so it does not animate out`);
              if (r.after && r.after !== 'hidden') failures.push(`${where}: still ${r.after} after closing`);
            }
            if (!autofocus && motion && build === 'bundle') t.diagnostic(`${engine} does not autofocus in a dialog that stays rendered while closed, even a plain one: there a closed modal or drawer is not rendered, and closes without animating`);
          } finally {
            await ctx.close();
          }
        }
      }
      report(`overlay focus failures in ${engine}`, failures);
    });
  }
});
