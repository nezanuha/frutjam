/**
 * The WCAG 2.2 AA sweep: every documented example of every component, as a
 * reader copies it, rendered in Chromium, Firefox and WebKit, in the four
 * themes, left to right and right to left, and measured against the five
 * success criteria a stylesheet decides.
 *
 *   1.4.3  Contrast (Minimum): every visible text, the value of a field and
 *          its placeholder reach 4.5:1 against what is painted behind them
 *          (3:1 from 24px, or 18.66px bold). Disabled controls are exempt, as
 *          WCAG exempts inactive components. Text over an image or a gradient
 *          cannot be measured from styles and is counted, not judged.
 *   1.4.11 Non-text Contrast: the edge of every field, select, textarea,
 *          checkbox, radio and toggle, the toggle's thumb on its track, the
 *          range's track and thumb, and every focus indicator reach 3:1.
 *   2.4.7  Focus Visible: every element that takes keyboard focus draws an
 *          indicator, on itself, its label or the component around it, at
 *          least 2px wide (Frutjam's own bar; WCAG sets none).
 *   2.4.11 Focus Not Obscured (Minimum): the focused element, scrolled into
 *          view as a browser does, is not entirely covered by other content.
 *   2.5.8  Target Size (Minimum): every pointer target is at least 24 by 24
 *          CSS pixels, counting its label, or a 24px circle on it touches no
 *          other target; a link inside a sentence is exempt.
 *
 * The examples come from the English doc pages (every ```html fence in a
 * <Snippet> that has a preview), laid out as the docs preview lays them out,
 * through the Tailwind JS plugin with the utilities the examples use.
 * parity.test.mjs holds the CDN bundle to the same CSS.
 *
 * KNOWN lists, per component, what fails today. A component with no entry
 * passes every check above, and those are the only components whose doc page
 * may say "WCAG 2.2 AA"; the last test enforces that. Entries are to be
 * deleted, never added to make a build pass.
 *
 * One kind of entry is not a failure: { exempt: 'reason' } for 1.4.3, where
 * the text is decoration (WCAG's "incidental" text). It covers only text
 * inside aria-hidden="true"; the same finding anywhere else still fails. The
 * reason is written down here, and such a component may still claim AA.
 *
 * Playwright drives the engines (`npx playwright install firefox webkit`);
 * Chromium is the installed Chrome. An engine that cannot start is skipped,
 * except under TEST_FULL=1, where it fails. WCAG_ENGINES=chromium limits a
 * run; WCAG_COMPONENTS=tag,chip sweeps only those pages; WCAG_REPORT=<file>
 * writes every finding as JSON.
 *
 * Run (after npm run build):
 *   npm run test:full   the sweep in three engines (TEST_FULL=1)
 *   npm test            Chromium only and no sweep: the planted failures and
 *                       the doc-page claims
 *   WCAG_COMPONENTS=tag node --test scripts/wcag.test.mjs   one page
 */
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { join, basename } from 'node:path';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';
import postcss from 'postcss';
import tailwindcss from '@tailwindcss/postcss';
import { ROOT, COLOR_JS, findChrome } from './lib/chrome.mjs';

let pw = null;
try { pw = await import('playwright'); } catch {}

/** npm run test:full: the full sweep, and an engine or build that is missing fails. */
const FULL = process.env.TEST_FULL === '1';
const SWEEP = FULL || !!process.env.WCAG_COMPONENTS;
const skip = (t, why) => (FULL ? assert.fail(why) : t.skip(why));
const ENGINES = process.env.WCAG_ENGINES?.split(',').map((e) => e.trim()) ?? ['chromium', 'firefox', 'webkit'];
const THEMES = ['light', 'dark', 'snowberry', 'darkberry'];
const DIRS = ['ltr', 'rtl'];
const PAGES = join(ROOT, 'docs', 'src', 'content', 'docs', 'en', 'components');
const PUBLIC = join(ROOT, 'docs', 'public');

/** The criteria, in the order they are reported. */
const CRITERIA = ['1.4.3', '1.4.11', '2.4.7', '2.4.11', '2.5.8'];

/**
 * What fails today, by component and criterion. Every line is a thing to fix;
 * a component listed here does not get "WCAG 2.2 AA" on its doc page.
 */
const KNOWN = {
  skeleton: { '1.4.3': { exempt: 'skeleton-text is a loading placeholder: a shimmer over text at 20% that stands for content still to come. It is decoration, hidden from assistive technology with aria-hidden, and the status it stands for is announced elsewhere (aria-busy, a role="status" message).' } },
};

// ── The examples ──────────────────────────────────────────────────────────

/** Every previewed html example on a component's doc page, with the preview's own class. */
function examples(name) {
  const text = readFileSync(join(PAGES, `${name}.mdx`), 'utf8').replace(/\r\n/g, '\n');
  const out = [];
  for (const m of text.matchAll(/<Snippet([^>]*)>([\s\S]*?)<\/Snippet>/g)) {
    if (/view="code"/.test(m[1])) continue;
    const html = /```html\n([\s\S]*?)```/.exec(m[2]);
    if (!html) continue;
    out.push({ cls: /class="([^"]*)"/.exec(m[1])?.[1] ?? '', html: html[1] });
  }
  return out;
}

const ALL = readdirSync(PAGES).filter((f) => f.endsWith('.mdx')).map((f) => basename(f, '.mdx')).sort();
// WCAG_COMPONENTS=btn,tag limits a run to some pages (the last test then checks only those).
const COMPONENTS = process.env.WCAG_COMPONENTS ? ALL.filter((c) => process.env.WCAG_COMPONENTS.split(',').includes(c)) : ALL;

/** The docs preview: Snippet.astro's preview box, and the docs' rule that keeps a toast inside it. */
const HEAD = `<style>
  body { margin: 0; }
  /* A forced state is read at once; a transition would leave it half-way. */
  *, *::before, *::after { transition: none !important; }
  .wcag-preview { position: relative; min-height: 8rem; padding: 2.5rem 0.125rem; display: flex; flex-wrap: wrap; gap: 0.75rem; align-items: center; justify-content: center; }
  .wcag-preview .toast { position: absolute; z-index: 0; }
  /* On the doc page a code panel follows each preview; this stands in for it,
     so an example that is open by default does not lie over the next one. */
  .wcag-example { margin: 1rem 1rem 12rem; border: 1px solid transparent; }
</style>`;

const pageFor = (name, theme, dir, css) => `<!doctype html><html lang="en" dir="${dir}" data-theme="${theme}"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<style>${css}</style>${HEAD}</head>
<body class="bg-base text-on-base">${examples(name)
  .map((e, i) => `<section class="wcag-example" data-example="${i + 1}"><div class="wcag-preview ${e.cls}">${e.html}</div></section>`)
  .join('\n')}</body></html>`;

let built;
/** The Tailwind JS plugin build, with every utility the examples use. */
async function stylesheet() {
  return (built ??= (async () => {
    const plugin = join(ROOT, 'dist', 'plugin.js');
    if (!existsSync(plugin)) return null;
    const dir = mkdtempSync(join(tmpdir(), 'frutjam-wcag-'));
    try {
      const all = join(dir, 'examples.html');
      writeFileSync(all, COMPONENTS.flatMap((c) => examples(c).map((e) => `<div class="${e.cls}">${e.html}</div>`)).join('\n') + '<body class="bg-base text-on-base">');
      const input = `@import "tailwindcss";\n@plugin "${pathToFileURL(plugin).href}" { logs: false; }\n@source "${all.replace(/\\/g, '/')}";`;
      const { css } = await postcss([tailwindcss({ base: ROOT, optimize: false })]).process(input, { from: join(ROOT, 'wcag.css') });
      return css;
    } finally {
      try { rmSync(dir, { recursive: true, force: true }); } catch {}
    }
  })());
}

// ── Measured in the page ──────────────────────────────────────────────────

const PAGE_JS = `(() => {
  ${COLOR_JS}
  const px = (v) => parseFloat(v) || 0;
  const style = (el, pseudo) => getComputedStyle(el, pseudo);

  /** Short, stable description of an element for a report. */
  /** Text hidden from assistive technology: decoration, if anything. */
  const decorative = (el) => !!el.closest('[aria-hidden="true"]');
  const describe = (el) => {
    const ex = el.closest('[data-example]')?.dataset.example ?? '?';
    const cls = (el.getAttribute('class') || '').trim().split(/\\s+/).filter(Boolean).slice(0, 4).join('.');
    const label = (el.getAttribute('aria-label') || el.getAttribute('placeholder') || el.value || el.textContent || '').trim().replace(/\\s+/g, ' ').slice(0, 24);
    const type = el.type && el.localName === 'input' ? '[' + el.type + ']' : '';
    return '#' + ex + ' ' + el.localName + type + (cls ? '.' + cls : '') + (label ? ' "' + label + '"' : '');
  };

  const opacityOf = (el) => { let o = 1; for (let n = el; n && n.nodeType === 1; n = n.parentElement) o *= +style(n).opacity; return o; };
  const disabled = (el) => !!el.closest(':disabled, [aria-disabled="true"], .btn-disabled, .checkbox-disabled, .radio-disabled, .input-disabled, [inert]')
    || (el.closest('label') && [...el.closest('label').querySelectorAll('input, select, textarea, button')].some((c) => c.disabled));

  /** Painted media or a gradient under a point: nothing a style can tell the color of. */
  const isImage = (el) => {
    if (/^(img|video|canvas|picture|iframe)$/.test(el.localName)) return true;
    const cs = style(el);
    return cs.backgroundImage !== 'none' && !/^url\\(["']?data:image\\/svg/.test(cs.backgroundImage) ? true : false;
  };

  /**
   * What is painted behind el at (x, y): everything the hit test finds under
   * it, composited bottom-up, each background faded by the opacity around
   * it. With el itself included when self is true. null when el is not what
   * shows at that point (clipped or covered), 'image' over a picture.
   */
  const behind = (el, x, y, self = false) => {
    const list = document.elementsFromPoint(x, y);
    let i = list.indexOf(el);
    if (i < 0) {
      if (style(el).pointerEvents !== 'none') return null;
      // Not hit-testable, and under a sibling layer here (one half of a
      // diff): it is read on its own layer, the backgrounds it sits in.
      return backdrop(self ? el : el.parentElement);
    }
    const under = list.slice(self ? Math.max(i, 0) : i + 1);
    let acc = { r: 255, g: 255, b: 255, a: 1 };
    for (let k = under.length - 1; k >= 0; k--) {
      const n = under[k];
      if (n !== el && isImage(n)) return 'image';
      if (n === el && self && isImage(n)) return 'image';
      const c = parse(style(n).backgroundColor);
      if (c && c.a > 0) acc = over({ ...c, a: c.a * opacityOf(n) }, acc);
    }
    return acc;
  };

  const inView = (r) => r.right > 0 && r.bottom > 0 && r.left < innerWidth && r.top < innerHeight;
  const center = (r) => [Math.min(Math.max(r.left + r.width / 2, 1), innerWidth - 1), Math.min(Math.max(r.top + r.height / 2, 1), innerHeight - 1)];

  let ids = 0;

  // ── 1.4.3 ──
  const text = () => {
    const out = [];
    let n = 0;
    const seen = new Set();
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const items = [];
    for (let t = walker.nextNode(); t; t = walker.nextNode()) {
      const el = t.parentElement;
      if (!t.data.trim() || !el || seen.has(el)) continue;
      if (el.closest('script, style, template, svg, select, textarea, noscript')) continue;
      seen.add(el);
      items.push({ el, node: t });
    }
    // Field values, selects and placeholders: their text sits on the control.
    for (const el of document.querySelectorAll('input, select, textarea')) {
      if (/^(checkbox|radio|range|hidden|color|file|image)$/.test(el.type)) continue;
      if (el.localName === 'select' || el.value) items.push({ el, field: 'value' });
      if (!el.value && el.placeholder) items.push({ el, field: 'placeholder' });
    }
    for (const { el, node, field } of items) {
      if (disabled(el)) continue;
      if (!el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
      el.scrollIntoView({ block: 'center', inline: 'center' });
      let r;
      if (node) {
        const range = document.createRange();
        range.selectNodeContents(node);
        r = [...range.getClientRects()].find((x) => x.width > 1 && x.height > 1);
      } else r = el.getBoundingClientRect();
      if (!r || r.width <= 1 || r.height <= 1 || !inView(r)) continue;
      const cs = style(el, field === 'placeholder' ? '::placeholder' : undefined);
      if (style(el).backgroundClip === 'text' || style(el).webkitBackgroundClip === 'text') { out.push({ decorative: decorative(el), what: describe(el), unmeasured: 'gradient text' }); continue; }
      const [x, y] = center(r);
      // The text sits on its own element's fill and on whatever is under that.
      const bg = behind(el, x, y, true);
      if (bg === null) continue;
      const fg = parse(cs.color);
      const fade = opacityOf(el);
      const size = px(style(el).fontSize), weight = px(style(el).fontWeight);
      const min = size >= 24 || (size >= 18.66 && weight >= 700) ? 3 : 4.5;
      if (bg === 'image') {
        // A picture or a gradient: the caller reads the pixels behind the text.
        if (field) { out.push({ what: describe(el), unmeasured: 'field over an image' }); continue; }
        el.dataset.wcagText = ++ids;
        out.push({ decorative: decorative(el), what: describe(el), pixels: el.dataset.wcagText, min, fg: { ...fg, a: fg.a * fade } });
        continue;
      }
      const shown = over({ ...fg, a: fg.a * fade }, bg);
      const k = ratio(shown, bg);
      n++;
      if (k < min) out.push({ decorative: decorative(el), what: describe(el) + (field === 'placeholder' ? ' ::placeholder' : ''), fail: k.toFixed(2) + ':1, needs ' + min + ':1' });
    }
    return { n, out };
  };

  // ── 1.4.11: control edges ──
  const solidShadows = (v) => {
    if (!v || v === 'none') return [];
    const layers = []; let d = 0, s = 0;
    for (let i = 0; i < v.length; i++) { if (v[i] === '(') d++; else if (v[i] === ')') d--; else if (v[i] === ',' && !d) { layers.push(v.slice(s, i)); s = i + 1; } }
    layers.push(v.slice(s));
    return layers.map((l) => {
      l = l.trim();
      const inset = /\\binset\\b/.test(l);
      l = l.replace(/\\binset\\b/, '').trim();
      const m = /^(.*?)\\s+(-?[\\d.]+)px\\s+(-?[\\d.]+)px\\s+(-?[\\d.]+)px\\s+(-?[\\d.]+)px$/.exec(l) || /^(-?[\\d.]+)px\\s+(-?[\\d.]+)px\\s+(-?[\\d.]+)px\\s+(-?[\\d.]+)px\\s+(.*)$/.exec(l);
      if (!m) return null;
      const [color, xo, yo, blur, spread] = m[1].includes('px') || /^-?[\\d.]+$/.test(m[1]) ? [m[5], m[1], m[2], m[3], m[4]] : [m[1], m[2], m[3], m[4], m[5]];
      return { color, x: +xo, y: +yo, blur: +blur, spread: +spread, inset, raw: layers };
    }).filter(Boolean);
  };

  /** The best 3:1 candidate among the ways a control draws its edge. */
  const edgeContrast = (el) => {
    const cs = style(el);
    const r = el.getBoundingClientRect();
    const [x, y] = center(r);
    const outside = behind(el, x, y) ;
    const fill = behind(el, x, y, true);
    if (outside === null || fill === null) return null;
    if (outside === 'image' || fill === 'image') return 'image';
    const ks = [];
    const add = (c, against, how) => { const p = parse(c); if (p && p.a > 0) ks.push([ratio(over({ ...p, a: p.a * opacityOf(el) }, against), against), how]); };
    for (const side of ['Top', 'Right', 'Bottom', 'Left']) if (cs['border' + side + 'Style'] !== 'none' && px(cs['border' + side + 'Width']) >= 1) add(cs['border' + side + 'Color'], outside, 'border');
    if (cs.outlineStyle !== 'none' && px(cs.outlineWidth) >= 1) add(cs.outlineColor, px(cs.outlineOffset) < 0 ? fill : outside, 'outline');
    for (const s of solidShadows(cs.boxShadow)) if (!s.x && !s.y && !s.blur && s.spread >= 1) add(s.color, s.inset ? fill : outside, 'box-shadow');
    // The control's own fill against what is behind it.
    ks.push([ratio(fill, outside), 'fill']);
    ks.sort((a, b) => b[0] - a[0]);
    return ks[0];
  };

  const nonText = () => {
    const out = [];
    let n = 0;
    const check = (el, what, k) => {
      if (k === null) return;
      n++;
      if (k === 'image') { out.push({ what, unmeasured: 'over an image' }); return; }
      if (k[0] < 3) out.push({ what, fail: k[0].toFixed(2) + ':1 (' + k[1] + '), needs 3:1' });
    };
    for (const el of document.querySelectorAll('.input, .select, .textarea, .checkbox, .radio, .toggle, .file-input')) {
      if (disabled(el) || !el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
      // A wrapper input draws the edge; the field inside it has none of its own.
      if (el.parentElement?.closest('.input, .select, .textarea')) continue;
      el.scrollIntoView({ block: 'center', inline: 'center' });
      if (!inView(el.getBoundingClientRect())) continue;
      check(el, describe(el) + ' edge', edgeContrast(el));
    }
    for (const el of document.querySelectorAll('.toggle')) {
      if (disabled(el) || !el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
      el.scrollIntoView({ block: 'center', inline: 'center' });
      const r = el.getBoundingClientRect();
      if (!inView(r)) continue;
      const track = behind(el, ...center(r), true);
      if (!track || track === 'image') continue;
      const thumb = parse(style(el, '::before').backgroundColor);
      n++;
      if (thumb && ratio(over(thumb, track), track) < 3) out.push({ what: describe(el) + ' thumb on track', fail: ratio(over(thumb, track), track).toFixed(2) + ':1, needs 3:1' });
    }
    // A range paints its track and thumb in -webkit-/-moz- pseudo-elements no
    // engine reports; read the two colors it paints them with.
    for (const el of document.querySelectorAll('.range')) {
      if (disabled(el) || !el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
      el.scrollIntoView({ block: 'center', inline: 'center' });
      const r = el.getBoundingClientRect();
      if (!inView(r)) continue;
      const bg = behind(el, ...center(r));
      if (!bg || bg === 'image') continue;
      const cs = style(el);
      const track = parse(cs.getPropertyValue('--color-on-range'));
      const thumb = parse(cs.getPropertyValue('--color-range'));
      if (!track || !thumb) { out.push({ what: describe(el), unmeasured: 'range colors not readable' }); continue; }
      const t = over(track, bg);
      // A colored range rims its thumb in the track's color: the rim is what
      // shows the thumb against the page.
      const edge = parse(cs.getPropertyValue('--color-range-edge'));
      if (edge && edge.a > 0) {
        n++;
        if (ratio(over(edge, bg), bg) < 3) out.push({ what: describe(el) + ' thumb rim', fail: ratio(over(edge, bg), bg).toFixed(2) + ':1, needs 3:1' });
      }
      if (ratio(t, bg) < 3) out.push({ what: describe(el) + ' track', fail: ratio(t, bg).toFixed(2) + ':1, needs 3:1' });
      n++;
      if (ratio(over(thumb, t), t) < 3) out.push({ what: describe(el) + ' thumb on track', fail: ratio(over(thumb, t), t).toFixed(2) + ':1, needs 3:1' });
    }
    return { n, out };
  };

  // ── 2.4.7, 1.4.11 for the indicator, 2.4.11 ──
  const FOCUSABLE = 'a[href], button, input:not([type=hidden]), select, textarea, summary, [tabindex], [contenteditable=""], [contenteditable="true"]';
  const RING_PROPS = ['outlineStyle', 'outlineWidth', 'outlineColor', 'outlineOffset', 'boxShadow'];
  /** Where an indicator can be drawn: the element, its label, its siblings, the component around it. */
  const candidates = (el) => {
    const c = [el, ...(el.labels ?? [])];
    for (const s of el.parentElement?.children ?? []) if (s !== el) c.push(s);
    for (let n = el.parentElement, i = 0; n && n !== document.body && i < 5; n = n.parentElement, i++) c.push(n);
    return [...new Set(c)];
  };
  const snap = (el) => candidates(el).flatMap((n) => [undefined, '::before', '::after'].map((p) => {
    const cs = style(n, p);
    return { n, p, v: RING_PROPS.map((k) => cs[k]).join(' | '), cs: Object.fromEntries(RING_PROPS.map((k) => [k, cs[k]])) };
  }));

  const ringOf = (n, p, cs, rest) => {
    const holderBg = (self) => {
      // A ring drawn inside a pseudo-element with a solid fill (the diff
      // handle) lies on that fill, wherever the pseudo sits on its host.
      if (self && p) { const f = parse(style(n, p).backgroundColor); if (f && f.a === 1) return f; }
      const r = n.getBoundingClientRect(); const pt = center(r); return behind(n, pt[0], pt[1], self) ?? backdrop(self ? n : n.parentElement);
    };
    const rings = [];
    // outline-style: auto is the browser's own ring, drawn as the platform
    // draws it; it is visible, and its colors are not the page's to report.
    if (cs.outlineStyle === 'auto' && rest.outlineStyle !== 'auto') return [{ kind: 'browser ring', ua: true }];
    if (cs.outlineStyle !== 'none' && px(cs.outlineWidth) > 0 && (cs.outlineStyle + cs.outlineWidth + cs.outlineColor + cs.outlineOffset) !== (rest.outlineStyle + rest.outlineWidth + rest.outlineColor + rest.outlineOffset)) {
      const against = holderBg(px(cs.outlineOffset) < 0);
      if (against === 'image') return [{ kind: 'outline', unmeasured: true }];
      const c = parse(cs.outlineColor);
      rings.push({ kind: 'outline', width: px(cs.outlineWidth), k: ratio(over(c, against), against) });
    }
    if (cs.boxShadow !== rest.boxShadow) {
      const now = solidShadows(cs.boxShadow), was = new Set(solidShadows(rest.boxShadow).map((s) => s.color + s.spread + s.inset));
      const fresh = now.filter((s) => !s.x && !s.y && !s.blur && s.spread > 0 && !was.has(s.color + s.spread + s.inset));
      for (const s of fresh) {
        const onTop = now.slice(0, now.indexOf(s)).filter((o) => o.inset === s.inset && !o.x && !o.y && !o.blur && o.spread < s.spread);
        const width = s.spread - Math.max(0, ...onTop.map((o) => o.spread));
        const against = holderBg(s.inset);
        if (against === 'image') { rings.push({ kind: 'box-shadow', unmeasured: true }); continue; }
        const c = parse(s.color);
        rings.push({ kind: 'box-shadow', width, k: ratio(over(c, against), against) });
      }
    }
    return rings;
  };

  const focus = () => {
    const els = [...document.querySelectorAll(FOCUSABLE)].filter((el) => el.tabIndex >= 0 && !el.disabled && !el.closest('[inert]') && !el.closest('dialog:not([open]), [popover]:not(:popover-open)'));
    const seen = [];
    for (const el of els) {
      el.focus();
      if (document.activeElement !== el) continue;
      // Tab scrolls the focused element into view in every engine; focus()
      // does not in WebKit. Do what Tab does, and no more.
      el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      seen.push({ el, visible: el.matches(':focus-visible'), focused: snap(el) });
      // 2.4.11, measured now, while the browser has scrolled it into view.
      const holderRects = [el, ...(el.labels ?? [])].filter((n) => n.checkVisibility({ opacityProperty: true, visibilityProperty: true })).map((n) => n.getBoundingClientRect()).filter((r) => r.width > 0 && r.height > 0);
      const s = seen[seen.length - 1];
      s.rects = holderRects;
      const related = (hit) => hit && (el.contains(hit) || hit.contains(el) || [...(el.labels ?? [])].some((l) => l.contains(hit) || hit.contains(l)));
      let shown = false, inside = false;
      for (const r of holderRects) {
        if (!inView(r)) continue;
        inside = true;
        const pts = [[0.5, 0.5], [0.1, 0.1], [0.9, 0.1], [0.1, 0.9], [0.9, 0.9]].map(([a, b]) => [r.left + r.width * a, r.top + r.height * b]).filter(([x, y]) => x >= 0 && y >= 0 && x < innerWidth && y < innerHeight);
        if (pts.some(([x, y]) => related(document.elementFromPoint(x, y)))) { shown = true; break; }
      }
      s.obscured = holderRects.length ? (!inside ? 'out of view' : !shown ? 'covered' : null) : null;
    }
    document.activeElement?.blur();
    const out = [];
    for (const { el, visible, focused, obscured } of seen) {
      const what = describe(el);
      if (!visible) { out.push({ c: '2.4.7', what, unmeasured: ':focus-visible did not match' }); continue; }
      const rest = snap(el);
      const rings = [];
      // A ring on something nobody can see (the hidden checkbox of a swap) is no ring.
      const seenOn = (n) => n.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && opacityOf(n) > 0;
      focused.forEach((f, i) => { if (f.v !== rest[i].v && seenOn(f.n)) rings.push(...ringOf(f.n, f.p, f.cs, rest[i].cs)); });
      const measured = rings.filter((r) => !r.unmeasured && !r.ua);
      if (!rings.length) {
        // Maybe drawn where no style can be read (a range thumb): the caller looks at the pixels.
        el.dataset.wcagId = ++ids;
        out.push({ c: '2.4.7', what, pixels: el.dataset.wcagId });
      } else if (rings.some((r) => r.ua) && !measured.length) {
        // An element with no class is the author's own (a plain link in a
        // banner's text): its ring is the browser's business, not Frutjam's.
        if (el.getAttribute('class')) out.push({ c: '1.4.11', what: what + ' focus', unmeasured: 'draws no ring of its own, only the browser default' });
      }
      else if (measured.length) {
        const best = measured.sort((a, b) => (b.width >= 2) - (a.width >= 2) || b.k - a.k)[0];
        if (best.width < 2) out.push({ c: '2.4.7', what, fail: 'indicator ' + best.width + 'px, needs 2px' });
        if (best.k < 3) out.push({ c: '1.4.11', what: what + ' focus ' + best.kind, fail: best.k.toFixed(2) + ':1, needs 3:1' });
      } else out.push({ c: '1.4.11', what: what + ' focus indicator', unmeasured: 'over an image' });
      if (obscured) out.push({ c: '2.4.11', what, fail: 'focused element ' + obscured });
    }
    return { n: seen.length, out };
  };

  // ── 2.5.8 ──
  const TARGET = 'a[href], button, input:not([type=hidden]), select, textarea, summary, [role=button], [role=link], [role=tab], [role=option], [role=menuitem], [role=switch], [role=checkbox], [role=radio]';
  const clippedAway = (el, r) => {
    for (let n = el.parentElement; n && n !== document.body; n = n.parentElement) {
      const cs = style(n);
      if (/(hidden|clip|scroll|auto)/.test(cs.overflowX + cs.overflowY)) {
        const c = n.getBoundingClientRect();
        if (r.right <= c.left || r.left >= c.right || r.bottom <= c.top || r.top >= c.bottom) return true;
      }
    }
    return false;
  };
  const targets = () => {
    scrollTo(0, 0);
    const list = [];
    for (const el of document.querySelectorAll(TARGET)) {
      if (disabled(el) || el.closest('dialog:not([open]), [popover]:not(:popover-open)')) continue;
      const regions = [el, ...(el.labels ?? [])]
        .filter((n) => n.checkVisibility({ opacityProperty: n !== el || el.labels?.length > 0, visibilityProperty: true }))
        .map((n) => ({ n, r: n.getBoundingClientRect() }))
        .map(({ n, r }) => ({ n, r: { left: r.left + scrollX, right: r.right + scrollX, top: r.top + scrollY, bottom: r.bottom + scrollY, width: r.width, height: r.height } }))
        .filter(({ n, r }) => r.width > 0 && r.height > 0 && !clippedAway(n, n.getBoundingClientRect()));
      if (!regions.length) continue;
      const inline = el.localName === 'a' && style(el).display === 'inline' && el.parentElement && (el.parentElement.textContent.trim().length > el.textContent.trim().length + 2);
      const big = regions.find(({ r }) => r.width >= 23.99 && r.height >= 23.99);
      const main = regions.slice().sort((a, b) => b.r.width * b.r.height - a.r.width * a.r.height)[0];
      list.push({ el, regions, inline, ok: !!big, main });
    }
    const out = [];
    for (const t of list) {
      if (t.ok || t.inline) continue;
      const cx = (t.main.r.left + t.main.r.right) / 2, cy = (t.main.r.top + t.main.r.bottom) / 2;
      const hits = [];
      for (const o of list) {
        if (o === t) continue;
        if (o.regions.some(({ n }) => t.regions.some(({ n: m }) => n.contains(m) || m.contains(n)))) continue;
        const touches = o.regions.some(({ r }) => { const dx = Math.max(r.left - cx, 0, cx - r.right), dy = Math.max(r.top - cy, 0, cy - r.bottom); return dx * dx + dy * dy < 144 - 0.01; });
        const circle = !o.ok && !o.inline && Math.hypot((o.main.r.left + o.main.r.right) / 2 - cx, (o.main.r.top + o.main.r.bottom) / 2 - cy) < 24 - 0.01;
        if (touches || circle) hits.push(describe(o.el));
      }
      if (hits.length) out.push({ what: describe(t.el), fail: Math.round(t.main.r.width * 10) / 10 + '×' + Math.round(t.main.r.height * 10) / 10 + 'px, too close to ' + hits[0] });
    }
    return { n: list.length, out };
  };

  window.__wcag = { text, nonText, focus, targets, over, ratio };
})()`;

// ── Running it ────────────────────────────────────────────────────────────

const browsers = new Map();
after(async () => { for (const b of browsers.values()) await (await b)?.close().catch(() => {}); });

function browser(name) {
  if (!browsers.has(name)) {
    browsers.set(name, (async () => {
      if (!pw) return null;
      try {
        if (name === 'chromium') {
          const executablePath = findChrome();
          return await pw.chromium.launch(executablePath ? { executablePath } : {});
        }
        return await pw[name].launch();
      } catch {
        return null;
      }
    })());
  }
  return browsers.get(name);
}

/** Pictures in the examples come from the docs' own public folder; nothing else is fetched. */
async function routeAssets(ctx) {
  await ctx.route('**/*', (route) => {
    const url = new URL(route.request().url());
    if (url.hostname === 'cdn.frutjam.com') {
      const file = join(PUBLIC, decodeURIComponent(url.pathname));
      if (existsSync(file)) return route.fulfill({ path: file });
    }
    if (url.protocol === 'data:' || url.protocol === 'about:') return route.continue();
    return route.abort();
  });
}

/**
 * A focus indicator no computed style shows (a range draws its ring on the
 * thumb pseudo-element): screenshot the control focused and at rest and look
 * at what changed. It passes when the pixels that changed by 3:1 or more add
 * up to a ring round the area that changed: 1px round a square, 1.3px round
 * a circle (the 2px the styles declare, less antialiasing).
 */
async function pixelRing(page, id) {
  const el = page.locator(`[data-wcag-id="${id}"]`);
  const clip = await el.evaluate((n) => {
    n.focus();
    // As Tab would: WebKit's focus() does not scroll.
    n.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    const rs = [n, ...(n.labels ?? []), n.parentElement].filter((m) => m && m.checkVisibility()).map((m) => m.getBoundingClientRect()).filter((r) => r.width > 0 && r.height > 0);
    if (!rs.length) return null;
    const x = Math.max(0, Math.min(...rs.map((r) => r.left)) - 8), y = Math.max(0, Math.min(...rs.map((r) => r.top)) - 8);
    const r = Math.min(innerWidth, Math.max(...rs.map((r) => r.right)) + 8), b = Math.min(innerHeight, Math.max(...rs.map((r) => r.bottom)) + 8);
    return r > x && b > y ? { x, y, width: r - x, height: b - y, visible: n.matches(':focus-visible') } : null;
  });
  if (!clip) return { fail: 'no focus indicator' };
  if (!clip.visible) return { unmeasured: ':focus-visible did not match' };
  delete clip.visible;
  const shot = () => page.screenshot({ clip, animations: 'disabled', caret: 'hide' }).then((b) => b.toString('base64'));
  const focused = await shot();
  await el.evaluate((n) => n.blur());
  const rest = await shot();
  const r = await page.evaluate(async ([a, b]) => {
    const load = async (s) => {
      const bytes = Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
      const img = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
      const cv = Object.assign(document.createElement('canvas'), { width: img.width, height: img.height });
      const c = cv.getContext('2d', { willReadFrequently: true });
      c.drawImage(img, 0, 0);
      return c.getImageData(0, 0, img.width, img.height);
    };
    const [f, g] = [await load(a), await load(b)];
    const lum = (d, i) => { const k = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * k(d[i]) + 0.7152 * k(d[i + 1]) + 0.0722 * k(d[i + 2]); };
    let strong = 0, x0 = Infinity, y0 = Infinity, x1 = -1, y1 = -1;
    for (let y = 0; y < f.height; y++) for (let x = 0; x < f.width; x++) {
      const i = (y * f.width + x) * 4;
      const d = Math.abs(f.data[i] - g.data[i]) + Math.abs(f.data[i + 1] - g.data[i + 1]) + Math.abs(f.data[i + 2] - g.data[i + 2]);
      if (d < 24) continue;
      x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y);
      const [hi, lo] = [lum(f.data, i), lum(g.data, i)].sort((p, q) => q - p);
      if ((hi + 0.05) / (lo + 0.05) >= 3) strong++;
    }
    return x1 < 0 ? { changed: false } : { changed: true, strong, need: 2 * (x1 - x0 + 1 + y1 - y0 + 1) };
  }, [focused, rest]);
  if (!r.changed) return { fail: 'no focus indicator' };
  if (r.strong < r.need) return { c: '1.4.11', fail: 'focus indicator under 3:1 (seen in pixels)' };
  return {};
}

/**
 * Text over a picture or a gradient (a link's underline is one too): hide
 * the text, screenshot what is behind it, and measure the text's color
 * against those pixels. Passes when 95% of them give the contrast it needs,
 * so a stray antialiased pixel of a photo does not decide it.
 */
async function pixelText(page, { pixels: id, min, fg }) {
  const clip = await page.evaluate((id) => {
    const el = document.querySelector(`[data-wcag-text="${id}"]`);
    el.scrollIntoView({ block: 'center', inline: 'center' });
    const t = [...el.childNodes].find((n) => n.nodeType === 3 && n.data.trim());
    const range = document.createRange();
    range.selectNodeContents(t);
    const r = [...range.getClientRects()].find((x) => x.width > 1 && x.height > 1);
    for (const p of ['color', '-webkit-text-fill-color']) el.style.setProperty(p, 'transparent', 'important');
    el.style.setProperty('text-shadow', 'none', 'important');
    if (!r) return null;
    const x = Math.max(0, r.left), y = Math.max(0, r.top);
    const w = Math.min(innerWidth, r.right) - x, h = Math.min(innerHeight, r.bottom) - y;
    return w >= 1 && h >= 1 ? { x, y, width: w, height: h } : null;
  }, id);
  const shot = clip && (await page.screenshot({ clip, animations: 'disabled', caret: 'hide' })).toString('base64');
  await page.evaluate((id) => {
    const el = document.querySelector(`[data-wcag-text="${id}"]`);
    for (const p of ['color', '-webkit-text-fill-color', 'text-shadow']) el.style.removeProperty(p);
  }, id);
  if (!shot) return { unmeasured: 'text over an image, not on screen' };
  const k = await page.evaluate(async ([b64, fg]) => {
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    const img = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
    const cv = Object.assign(document.createElement('canvas'), { width: img.width, height: img.height });
    const c = cv.getContext('2d', { willReadFrequently: true });
    c.drawImage(img, 0, 0);
    const d = c.getImageData(0, 0, img.width, img.height).data;
    const ks = [];
    for (let i = 0; i < d.length; i += 4) {
      const bg = { r: d[i], g: d[i + 1], b: d[i + 2], a: 1 };
      ks.push(window.__wcag.ratio(window.__wcag.over(fg, bg), bg));
    }
    ks.sort((a, b) => a - b);
    return ks[Math.floor(ks.length * 0.05)];
  }, [shot, fg]);
  return k >= min ? {} : { fail: k.toFixed(2) + ':1 over an image or gradient, needs ' + min + ':1' };
}

/** One component in one engine: every theme and direction, every check. */
async function sweep(b, html, { themes = THEMES, dirs = DIRS } = {}) {
  const findings = [];
  const counts = {};
  const ctx = await b.newContext({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' });
  await routeAssets(ctx);
  try {
    for (const dir of dirs) {
      for (const theme of themes) {
        const page = await ctx.newPage();
        await page.setContent(html(theme, dir), { waitUntil: 'load' });
        await page.evaluate(PAGE_JS);
        const where = { theme, dir };
        const push = (c, { n, out }) => {
          counts[c] = (counts[c] ?? 0) + n;
          for (const f of out) if (f.fail || f.unmeasured) findings.push({ c: f.c ?? c, ...where, what: f.what, fail: f.fail, unmeasured: f.unmeasured, ...(f.decorative && { decorative: true }) });
        };
        const texts = await page.evaluate(() => window.__wcag.text());
        for (const f of texts.out) if (f.pixels) Object.assign(f, await pixelText(page, f));
        push('1.4.3', texts);
        push('1.4.11', await page.evaluate(() => window.__wcag.nonText()));
        // One real key press puts the page in keyboard modality, so the
        // programmatic focus that follows shows :focus-visible as a Tab would.
        await page.evaluate(() => { const s = document.createElement('button'); s.id = 'wcag-start'; s.style.cssText = 'position:fixed;top:0;left:0;opacity:0'; document.body.prepend(s); s.focus(); });
        await page.keyboard.press('Tab');
        await page.evaluate(() => document.getElementById('wcag-start')?.remove());
        const focused = await page.evaluate(() => window.__wcag.focus());
        for (const f of focused.out) if (f.pixels) Object.assign(f, await pixelRing(page, f.pixels));
        push('2.4.7', focused);
        // Size and spacing do not change with the colors.
        if (theme === themes[0]) push('2.5.8', await page.evaluate(() => window.__wcag.targets()));
        await page.close();
      }
    }
  } finally {
    await ctx.close();
  }
  return { findings, counts };
}

let cached;
/** Every component in every engine: findings[component] = [{ c, engine, theme, dir, what, fail | unmeasured }]. */
function results(t) {
  return (cached ??= (async () => {
    const css = await stylesheet();
    if (!css) return { skip: 'dist/plugin.js is missing: run npm run build first' };
    if (!pw) return { skip: 'playwright is not installed' };
    const out = Object.fromEntries(COMPONENTS.map((c) => [c, []]));
    const measured = Object.fromEntries(COMPONENTS.map((c) => [c, {}]));
    const ran = [];
    await Promise.all(ENGINES.map(async (engine) => {
      const b = await browser(engine);
      if (!b) return;
      ran.push(engine);
      for (const name of COMPONENTS) {
        const { findings, counts } = await sweep(b, (theme, dir) => pageFor(name, theme, dir, css));
        for (const f of findings) out[name].push({ engine, ...f });
        measured[name][engine] = counts;
      }
    }));
    if (!ran.length) return { skip: 'no browser engine could be started' };
    if (FULL && ran.length < ENGINES.length) return { skip: `${ENGINES.filter((e) => !ran.includes(e)).join(', ')} could not be started: npx playwright install --with-deps firefox webkit` };
    if (process.env.WCAG_REPORT) writeFileSync(process.env.WCAG_REPORT, JSON.stringify({ engines: ran, measured, findings: out }, null, 1));
    return { engines: ran, measured, findings: out };
  })());
}

/** Failures grouped by component, criterion and element, with where they happen. */
function failures(findings) {
  const out = {};
  for (const [name, list] of Object.entries(findings)) {
    for (const f of list) {
      const why = f.fail ? f.fail.replace(/[\d.]+:1/, 'n:1').replace(/[\d.]+×[\d.]+px/, 'n×npx') : `not verified: ${f.unmeasured}`;
      const key = `${f.c} ${f.what} — ${why}`;
      ((out[name] ??= {})[key] ??= new Set()).add(`${f.engine}/${f.theme}/${f.dir}`);
    }
  }
  return out;
}

test('every documented example meets the WCAG 2.2 AA criteria we test, in every engine, theme and direction', { timeout: 3600000, skip: !SWEEP && 'the sweep runs in npm run test:full (or set WCAG_COMPONENTS)' }, async (t) => {
  const r = await results(t);
  if (r.skip) return skip(t, r.skip);
  const lines = [];
  for (const name of COMPONENTS) {
    const entry = KNOWN[name] ?? {};
    const exempt = new Set(Object.keys(entry).filter((c) => entry[c]?.exempt));
    const known = new Set(Object.keys(entry).filter((c) => !exempt.has(c)));
    // An exemption covers decorative text only; it has to still be needed.
    const list = r.findings[name] ?? [];
    for (const c of exempt) if (!list.some((f) => f.c === c && f.decorative)) lines.push(`${name} ${c} is exempt in KNOWN but no aria-hidden text needs it: delete the entry`);
    const fails = failures({ [name]: list.filter((f) => !(exempt.has(f.c) && f.decorative)) })[name] ?? {};
    const criteria = new Set(Object.keys(fails).map((k) => k.split(' ')[0]));
    for (const c of criteria) if (!known.has(c)) {
      for (const [k, where] of Object.entries(fails)) if (k.startsWith(c + ' ')) lines.push(`${name} ${k}  [${[...where].slice(0, 3).join(', ')}${where.size > 3 ? `, +${where.size - 3}` : ''}]`);
    }
    for (const c of known) if (!criteria.has(c)) lines.push(`${name} ${c} is listed in KNOWN but passes now: delete the entry`);
  }
  assert.deepEqual(lines, [], `\n  ${lines.length} finding(s)\n\n  ${lines.slice(0, 80).join('\n  ')}${lines.length > 80 ? `\n  … and ${lines.length - 80} more` : ''}\n`);
});

/**
 * The sweep has to be able to fail. One page plants one failure of each kind,
 * and every engine has to report each of them.
 */
const PLANTED = `
<p style="color:#b8b8b8" data-plant="1.4.3">Pale text</p>
<input class="input" aria-label="Faint edge" style="border-color:#eeeeee" data-plant="1.4.11">
<button class="btn plant-no-ring" data-plant="2.4.7">No ring</button>
<div style="position:relative;display:inline-block">
  <button class="btn" data-plant="2.4.11">Covered</button>
  <div style="position:absolute;inset:-4px;background:#888"></div>
</div>
<span style="display:inline-flex;gap:2px"><button style="width:16px;height:16px;padding:0" aria-label="One" data-plant="2.5.8"></button><button style="width:16px;height:16px;padding:0" aria-label="Two"></button></span>`;

test('the sweep reports a planted failure of every kind, in every engine', { timeout: 300000 }, async (t) => {
  const css = await stylesheet();
  if (!css) return skip(t, 'dist/plugin.js is missing: run npm run build first');
  if (!pw) return skip(t, 'playwright is not installed');
  for (const engine of ENGINES) {
    await t.test(engine, async (t) => {
      const b = await browser(engine);
      if (!b) return skip(t, `${engine} is not installed: npx playwright install ${engine}`);
      const html = (theme, dir) => `<!doctype html><html lang="en" dir="${dir}" data-theme="${theme}"><head><meta charset="utf-8"><style>${css}</style>
<style>.plant-no-ring:focus-visible { outline: none !important; box-shadow: none !important; }</style></head>
<body class="bg-base text-on-base"><section data-example="1" style="padding:2rem">${PLANTED}</section></body></html>`;
      const { findings } = await sweep(b, html, { themes: ['light'], dirs: ['ltr'] });
      const caught = (c, text) => findings.some((f) => f.c === c && f.fail && f.what.includes(text));
      assert.ok(caught('1.4.3', 'Pale text'), 'pale text not reported');
      assert.ok(caught('1.4.11', 'Faint edge'), 'faint field edge not reported');
      assert.ok(caught('2.4.7', 'No ring'), 'missing focus ring not reported');
      assert.ok(caught('2.4.11', 'Covered'), 'covered focused button not reported');
      assert.ok(caught('2.5.8', 'One'), 'small, crowded target not reported');
      const unexpected = findings.filter((f) => f.fail && !/Pale text|Faint edge|No ring|Covered|One|Two/.test(f.what));
      assert.deepEqual(unexpected, [], 'the planted page reported something that was not planted');
    });
  }
});

/** The sentence a doc page carries when its component passes, and the one it carries otherwise. */
export const CLAIM = 'Meets WCAG 2.2 AA for contrast, focus and target size (1.4.3, 1.4.11, 2.4.7, 2.4.11, 2.5.8), verified by automated tests.';
export const NO_CLAIM = 'Built with accessibility in mind.';

test('a doc page says "WCAG 2.2 AA" only when its component passes the sweep', () => {
  const wrong = [];
  for (const name of ALL) {
    const text = readFileSync(join(PAGES, `${name}.mdx`), 'utf8');
    const claims = /WCAG(?: 2\.[12])? AA/.test(text);
    const failing = Object.keys(KNOWN[name] ?? {}).filter((c) => !KNOWN[name][c]?.exempt);
    if (failing.length) {
      if (claims) wrong.push(`${name}: fails ${failing.join(', ')}, but the page claims WCAG AA`);
      if (!text.includes(NO_CLAIM)) wrong.push(`${name}: the page should say "${NO_CLAIM}"`);
    } else if (!text.includes(CLAIM)) wrong.push(`${name}: passes, and the page should say "${CLAIM}"`);
  }
  assert.deepEqual(wrong, []);
});
