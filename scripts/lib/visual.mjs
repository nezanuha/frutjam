/**
 * Before-and-after screenshots of two Frutjam builds on one machine.
 *
 * No baseline images are kept: fonts and antialiasing differ from one machine
 * to the next, so a stored picture fails on the next laptop for no reason.
 * Both builds are rendered here, in the same browser, and compared pixel by
 * pixel, so any difference comes from the CSS (or the markup).
 */
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';
import postcss from 'postcss';
import tailwindcss from '@tailwindcss/postcss';
import { ROOT } from './chrome.mjs';
import { routeAssets } from './examples.mjs';

export const VARIANTS = [
  { theme: 'light', dir: 'ltr' }, { theme: 'dark', dir: 'ltr' },
  { theme: 'light', dir: 'rtl' }, { theme: 'dark', dir: 'rtl' },
];

/** The Tailwind plugin build at `plugin`, with every utility the examples use. */
export async function compile(plugin, examples, extra = '') {
  const dir = mkdtempSync(join(tmpdir(), 'frutjam-visual-'));
  try {
    const all = join(dir, 'examples.html');
    writeFileSync(all, examples.map((e) => `<div class="${e.cls}">${e.html}</div>`).join('\n') + '<body class="bg-base text-on-base">');
    const input = `@import "tailwindcss" source(none);\n@plugin "${pathToFileURL(plugin).href}" { logs: false; }\n@source "${all.replace(/\\/g, '/')}";\n${extra}`;
    return (await postcss([tailwindcss({ base: ROOT, optimize: false })]).process(input, { from: join(ROOT, 'visual.css') })).css;
  } finally {
    try { rmSync(dir, { recursive: true, force: true }); } catch {}
  }
}

/** The examples of a fixture sheet: <!-- example: title --> before each. */
export function sheet(file) {
  return readFileSync(file, 'utf8').replace(/\r\n/g, '\n').split(/<!-- example: /).slice(1).map((part) => {
    const end = part.indexOf('-->');
    return { title: part.slice(0, end).trim(), cls: '', html: part.slice(end + 3).trim() };
  });
}

const HEAD = `<style>
  body { margin: 0; }
  /* Nothing moves: a picture of a loader or a marquee must not depend on when it was taken. */
  *, *::before, *::after { transition: none !important; animation: none !important; caret-color: transparent !important; scroll-behavior: auto !important; }
  .visual-preview { position: relative; min-height: 6rem; padding: 2rem 1rem; display: flex; flex-wrap: wrap; gap: 0.75rem; align-items: center; justify-content: center; }
  .visual-preview .toast { position: absolute; z-index: 0; }
  /* Room below, so an example that is open by default does not lie over the next one. */
  .visual-example { padding-bottom: 6rem; }
</style>`;

const pageHtml = (list, { theme, dir }, css) => `<!doctype html><html lang="en" dir="${dir}" data-theme="${theme}"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><style>${css}</style>${HEAD}</head>
<body class="bg-base text-on-base">${list.map((e, i) => `<section class="visual-example" data-example="${i}"><div class="visual-preview ${e.cls}">${e.html.replaceAll('<img ', '<img decoding="sync" ')}</div></section>`).join('\n')}</body></html>`;

/** A page of these examples, with a DevTools session for the pictures (several times faster than page.screenshot). */
async function open(ctx, list, variant, css) {
  const page = await ctx.newPage();
  page.on('dialog', (d) => d.dismiss().catch(() => {}));
  await page.setContent(pageHtml(list, variant, css), { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready.then(() => null));
  return { page, cdp: await ctx.newCDPSession(page) };
}

const capture = async (cdp, clip) => Buffer.from((await cdp.send('Page.captureScreenshot', {
  format: 'png', optimizeForSpeed: true, ...(clip && { clip: { ...clip, scale: 1 }, captureBeyondViewport: true }),
})).data, 'base64');

/** Chrome paints a picture in one texture, 16384px at most: a page is cut into runs of examples well under it. */
const PER_PAGE = 24;
const TALLEST = 16384;

/** The whole page in one picture, and where each example is in it. */
async function whole({ page, cdp }) {
  const { width, height, boxes } = await page.evaluate(() => ({
    width: innerWidth,
    height: document.documentElement.scrollHeight,
    boxes: [...document.querySelectorAll('[data-example]')].map((s) => { const r = s.getBoundingClientRect(); return { y: Math.round(r.top + scrollY), height: Math.round(r.height) }; }),
  }));
  if (height > TALLEST) throw new Error(`a page of ${boxes.length} examples is ${height}px tall, over Chrome's ${TALLEST}px: lower PER_PAGE`);
  return { png: await capture(cdp, { x: 0, y: 0, width, height }), boxes };
}

/** Every dialog and popover opened, one at a time. "example open n" → { example, png }. */
async function opened({ page, cdp }) {
  const shots = new Map();
  const count = await page.evaluate(() => (window.__open = [...document.querySelectorAll('[data-example] dialog:not(.banner-state), [data-example] [popover]')]).length);
  for (let n = 0; n < count; n++) {
    const ex = await page.evaluate((n) => {
      const el = window.__open[n];
      const box = el.closest('[data-example]');
      box.scrollIntoView({ block: 'center' });
      try { el.localName === 'dialog' ? el.showModal() : el.showPopover(); } catch { return null; }
      document.activeElement?.blur();
      const nth = window.__open.filter((o) => o.closest('[data-example]') === box).indexOf(el);
      return new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r({ example: +box.dataset.example, nth }))));
    }, n);
    if (!ex) continue;
    shots.set(`${ex.example} open ${ex.nth + 1}`, { example: ex.example, png: await capture(cdp) });
    await page.evaluate((n) => { const el = window.__open[n]; el.localName === 'dialog' ? el.close() : el.hidePopover(); }, n);
  }
  return shots;
}

/**
 * Compare parts of two PNGs, each part a { a, b } pair of { y, height } bands
 * (or the whole picture). For each: null when no pixel differs, else the share
 * that does, with the two bands and the difference in red as PNGs.
 */
async function diff(page, a, b, parts = [{}]) {
  if (parts.length === 1 && !parts[0].a && a.equals(b)) return [null];
  const out = await page.evaluate(async ([a, b, parts]) => {
    const load = async (s) => createImageBitmap(new Blob([Uint8Array.from(atob(s), (c) => c.charCodeAt(0))], { type: 'image/png' }));
    const [f, g] = [await load(a), await load(b)];
    const band = (img, r) => {
      const cv = new OffscreenCanvas(img.width, Math.max(1, r?.height ?? img.height));
      const c = cv.getContext('2d', { willReadFrequently: true });
      c.drawImage(img, 0, -(r?.y ?? 0));
      return { cv, d: c.getImageData(0, 0, cv.width, cv.height) };
    };
    const png = async (cv) => {
      const bytes = new Uint8Array(await (await cv.convertToBlob({ type: 'image/png' })).arrayBuffer());
      let s = '';
      for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode(...bytes.subarray(i, i + 8192));
      return btoa(s);
    };
    // A scaled photo comes out a step or two apart from one drawing to the next.
    const SLACK = 2;
    const results = [];
    for (const part of parts) {
      const [p, q] = [band(f, part.a), band(g, part.b)];
      const w = Math.max(p.d.width, q.d.width), h = Math.max(p.d.height, q.d.height);
      const red = new ImageData(w, h);
      let pixels = 0;
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const o = (y * w + x) * 4, i = (y * p.d.width + x) * 4, j = (y * q.d.width + x) * 4;
        const both = x < p.d.width && y < p.d.height && x < q.d.width && y < q.d.height;
        const [m, n] = [p.d.data, q.d.data];
        if (!both || Math.max(Math.abs(m[i] - n[j]), Math.abs(m[i + 1] - n[j + 1]), Math.abs(m[i + 2] - n[j + 2])) > SLACK) { pixels++; red.data.set([220, 0, 40, 255], o); }
        else red.data.set([255 - (255 - n[j]) / 4, 255 - (255 - n[j + 1]) / 4, 255 - (255 - n[j + 2]) / 4, 255], o);
      }
      if (!pixels) { results.push(null); continue; }
      const cv = new OffscreenCanvas(w, h);
      cv.getContext('2d').putImageData(red, 0, 0);
      results.push({ share: pixels / (w * h), before: await png(p.cv), after: await png(q.cv), diff: await png(cv) });
    }
    return results;
  }, [a.toString('base64'), b.toString('base64'), parts]);
  return out.map((r) => r && { share: r.share, ...Object.fromEntries(['before', 'after', 'diff'].map((k) => [k, Buffer.from(r[k], 'base64')])) });
}

/** Which example of `before` is the same markup as each of `after`: the same html, else the same place in a page of the same length, else none. */
function pairUp(before, after) {
  const left = before.map((e, i) => ({ ...e, i }));
  const pairs = after.map((e, i) => {
    const k = left.findIndex((b) => b.html === e.html && b.cls === e.cls);
    return { after: i, before: k < 0 ? null : left.splice(k, 1)[0].i, same: k >= 0 };
  });
  for (const p of pairs) if (p.before === null && before.length === after.length && left.some((b) => b.i === p.after)) p.before = p.after;
  return pairs;
}

/**
 * Compare two builds. `before` and `after` are { css, pages: { name:
 * [example] } }. Calls onResult for each picture that is not the same, and
 * returns every one: { page, title, example, state, theme, dir, status: 'same'
 * | 'changed' (same markup, other pixels) | 'markup' (the example was edited)
 * | 'new', share, before, after, diff }. An example that is new, or that the
 * older docs did not have, has no before.
 */
export async function compare(browser, { before, after }, { variants = VARIANTS, workers = 3, viewport = { width: 1280, height: 800 }, onResult } = {}) {
  const jobs = Object.entries(after.pages).flatMap(([name, now]) => {
    const old = before.pages[name] ?? [];
    const pairs = pairUp(old, now);
    const runs = [];
    for (let i = 0; i < pairs.length; i += PER_PAGE) runs.push(pairs.slice(i, i + PER_PAGE));
    return runs.flatMap((run) => variants.map((variant, v) => ({ name, old, now, run, variant, v })));
  });
  const results = [];
  await Promise.all(Array.from({ length: workers }, async () => {
    let ctx, canvas, used = 0;
    const fresh = async () => {
      await ctx?.close();
      ctx = await browser.newContext({ viewport, reducedMotion: 'reduce' });
      await routeAssets(ctx);
      // A live countdown must show the same second in both pictures.
      await ctx.clock.setFixedTime(new Date('2030-01-01T00:00:00Z'));
      canvas = await ctx.newPage();
      used = 0;
    };
    await fresh();
    for (let job = jobs.shift(); job; job = jobs.shift()) {
      // A renderer keeps the memory of every page it has drawn.
      if (++used > 20) await fresh();
      const { name, old, now, run, variant, v } = job;
      // The two pages hold the same examples in the same order: one with no older version is left empty there.
      const p = await open(ctx, run.map((r) => (r.before === null ? { cls: '', html: '' } : old[r.before])), variant, before.css);
      const q = await open(ctx, run.map((r) => now[r.after]), variant, after.css);
      const report = async (k, state, d, shot) => {
        const pair = run[k];
        const r = {
          page: name, title: now[pair.after].title ?? `example ${pair.after + 1}`, example: pair.after, state, ...variant,
          status: pair.before === null ? 'new' : !d ? 'same' : pair.same ? 'changed' : 'markup', share: pair.before === null ? 0 : d?.share ?? 0,
        };
        results.push(r);
        if (r.status !== 'same') await onResult?.({ ...r, before: pair.before === null ? null : d.before, after: d?.after ?? shot, diff: pair.before === null ? null : d.diff });
      };
      // A difference counts when it is still there in a second pair of pictures: on a busy machine Chrome can draw one late.
      const look = async () => {
        const [a, b] = [await whole(p), await whole(q)];
        return { b, ds: a.png.equals(b.png) ? run.map(() => null) : await diff(canvas, a.png, b.png, run.map((_, k) => ({ a: a.boxes[k], b: b.boxes[k] }))) };
      };
      let { b, ds } = await look();
      if (ds.some(Boolean)) {
        const again = await look();
        b = again.b;
        ds = ds.map((d, k) => d && again.ds[k]);
      }
      for (const [k, d] of ds.entries()) await report(k, '', d, b.png);
      // An open dialog fills the window: two of the four variants cover both themes and both directions.
      if (v === 0 || v === variants.length - 1) {
        const lookOpen = async () => {
          const [m, n] = [await opened(p), await opened(q)];
          const found = new Map();
          for (const [key, shot] of n) {
            const was = m.get(key);
            const [d] = was ? await diff(canvas, was.png, shot.png) : [{ share: 1, before: null, after: shot.png, diff: null }];
            found.set(key, { shot, d });
          }
          return found;
        };
        let found = await lookOpen();
        if ([...found.values()].some((f) => f.d)) {
          const again = await lookOpen();
          found = new Map([...found].map(([key, f]) => [key, f.d ? again.get(key) : f]));
        }
        for (const [key, { shot, d }] of found) await report(shot.example, key.replace(/^\d+ ?/, ''), d, shot.png);
      }
      await p.page.close();
      await q.page.close();
    }
    await ctx.close();
  }));
  return results;
}
