/**
 * Long-form content, as rendered: rich-text, code-block, and wide content in
 * a collapsible, in headless Chrome, through the CDN bundle and through
 * `@plugin "frutjam"`, read back with getComputedStyle and measured.
 *
 *  1. rich-text styles the bare elements in it: h1 to h6 at the sizes of
 *     heading-1 to heading-6, in em of the text size, links underlined in
 *     the primary text color, inline code on a chip, lists with markers. The
 *     blocks are spaced by the flow, one line of text: one step between
 *     blocks, 2.5 above an h1 or h2 and 2 above a smaller heading, 0.75
 *     under an h1 or h2 and 0.5 under a smaller one.
 *  2. It leaves alone an element with a class (a heading-sm stays 14px, a
 *     btn is not underlined), everything in not-rich-text, and everything in
 *     a code-block, its preview included.
 *  3. rich-text-sm and rich-text-lg scale the whole column, headings and
 *     flow included, whichever order the classes come out in.
 *  4. Headings in Arabic script or right-to-left text keep normal letter
 *     spacing; the left-to-right ones keep their negative tracking.
 *  5. code-block-code reads left to right in a right-to-left page, scrolls a
 *     long line inside the frame, never selects its line numbers, and the
 *     text-code-* utilities are the --color-code-* tokens.
 *  6. A collapsible is never wider than its box: a long line in it scrolls
 *     in its own box instead of being cut off. In a collapsible-peek, only
 *     the overlay's own content takes the pointer: a link that peeks
 *     through can be clicked, and so can the trigger.
 *  7. The panels that scroll on their own (code-block, sidebar, combobox
 *     list) have a thin scrollbar in --color-line-strong on a clear track,
 *     and whatever scrolls inside rich-text inherits the color. The app
 *     shell's sidebar and aside scroll from lg and xl only: shell.test.mjs
 *     checks them at 1440px. (Tailwind 4.3 has scrollbar-thin, so the
 *     library has no utility of that name.)
 *  8. Body text in rich-text is the color it is outside: a paragraph, a
 *     classed one (para), a list, and a paragraph in a list item or a quote
 *     never take --color-body twice. Outside rich-text too, a paragraph or a
 *     list right inside a list item is the item's color, while an element
 *     in the item that sets its own color gives its paragraphs the usual
 *     share of it.
 *
 * Run: npm test   (after npm run build)
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import postcss from 'postcss';
import tailwindcss from '@tailwindcss/postcss';
import { ROOT, page, inChrome } from './lib/chrome.mjs';

const THEMES = ['snowberry', 'darkberry'];
const LONG = 'const message = "' + 'a long line of code that runs past the edge of the frame '.repeat(4) + '";';
const CODE = ['comment', 'keyword', 'string', 'number', 'function', 'tag', 'attribute', 'punctuation'];

const article = (cls, attrs = '', id = cls) => `
<div class="${cls}" ${attrs} data-probe="${id}.root">
  <h1 data-probe="${id}.h1">Getting started</h1>
  <p data-probe="${id}.p1">Install it with <code data-probe="${id}.code">npm</code> and read <a href="#" data-probe="${id}.a">the guide</a>.</p>
  <p data-probe="${id}.p2">A second paragraph.</p>
  <h2 data-probe="${id}.h2">Usage</h2>
  <p data-probe="${id}.after-h2">What follows a heading belongs to it.</p>
  <h3 data-probe="${id}.h3">Options</h3>
  <ul data-probe="${id}.ul"><li>One</li><li>Two</li></ul>
  <h4 data-probe="${id}.h4">Defaults</h4>
  <h5 data-probe="${id}.h5">Colors</h5>
  <h6 data-probe="${id}.h6">Sizes</h6>
</div>`;

function body() {
  return [
    `<div style="inline-size:640px">`,
    article('rich-text'),
    article('rich-text rich-text-sm', '', 'sm'),
    article('rich-text-lg rich-text', '', 'lg'),
    // Classed elements keep their component, not-rich-text and code-block opt out.
    `<div class="rich-text">
      <p>Lead.</p>
      <h2 class="heading-sm" data-probe="classed.heading">Small heading</h2>
      <p><a href="#" class="btn" data-probe="classed.btn">Button</a></p>
      <div class="not-rich-text"><h1 data-probe="off.h1">Off</h1><p><code data-probe="off.code">x</code></p></div>
      <div class="code-block">
        <div class="code-block-preview"><h1 data-probe="preview.h1">Example</h1><a href="#" data-probe="preview.a">Link</a><code data-probe="preview.code">x</code></div>
        <pre class="code-block-code"><code data-probe="block.code">&lt;h1&gt;Example&lt;/h1&gt;</code></pre>
      </div>
    </div>`,
    // An example of rich-text in a code-block preview, on a rich-text page and
    // on its own; and in not-rich-text. The nearest of the two wins.
    `<div class="rich-text">
      <p>Lead.</p>
      <div class="code-block"><div class="code-block-preview"><div class="rich-text" data-probe="nested.root"><h1 data-probe="nested.h1">Example</h1><p><code data-probe="nested.code">x</code></p><div class="not-rich-text"><h1 data-probe="nested.off">Off</h1></div></div></div></div>
      <div class="not-rich-text"><div class="rich-text"><h1 data-probe="nested.not">Back on</h1></div></div>
    </div>`,
    `<div class="code-block"><div class="code-block-preview"><div class="rich-text"><h1 data-probe="alone.h1">Example</h1></div></div></div>`,
    // Tracking: Arabic script and right-to-left text.
    `<div class="rich-text"><h2 data-probe="track.ltr">Usage</h2></div>`,
    `<div class="rich-text" dir="rtl"><h2 data-probe="track.rtl">الاستخدام</h2></div>`,
    `<div class="rich-text" lang="ar"><h2 data-probe="track.ar">الاستخدام</h2></div>`,
    `</div>`,
    // A code block in a right-to-left page, with numbered lines and a long one.
    `<div dir="rtl" style="inline-size:480px" data-probe="frame.box">
      <div class="code-block" data-probe="frame">
        <div class="code-block-header"><span class="code-block-title">JS</span></div>
        <pre class="code-block-code code-block-lines" tabindex="0" data-probe="frame.pre"><code><span class="code-block-line" data-probe="frame.line"><span class="text-code-keyword">const</span> a = 1;</span>
<span class="code-block-line">${LONG}</span></code></pre>
      </div>
    </div>`,
    // The same, folded into a collapsible, as a docs site shows a snippet.
    `<div style="inline-size:480px" data-probe="fold.box">
      <div class="collapsible collapsible-open">
        <div class="collapsible-content"><div data-probe="fold.wrap"><pre class="code-block-code" tabindex="0" data-probe="fold.pre"><code>${LONG}</code></pre></div></div>
      </div>
    </div>`,
    `<div class="collapsible collapsible-peek" style="inline-size:480px"><input type="checkbox" class="collapsible-toggle" id="peek-hit"><div class="collapsible-content"><div><a href="#" data-probe="peek.link" data-hit>A link that peeks through</a><p>More text.</p><p>More text.</p><p>More text.</p></div></div><label for="peek-hit" class="collapsible-overlay"><span class="btn btn-sm" data-probe="peek.trigger" data-hit>Read more</span></label></div>`,
    ...CODE.map((c) => `<span class="text-code-${c}" data-probe="syntax.${c}">x</span><i data-probe="token.${c}" style="color:var(--color-code-${c})">x</i>`),
    `<i data-probe="token.primary-text" style="color:var(--color-primary-text)">x</i>`,
    `<i data-probe="token.base-soft" style="background-color:var(--color-base-soft)">x</i>`,
    `<i data-probe="token.line-strong" style="color:var(--color-line-strong)">x</i>`,
    `<p data-probe="body.outside">Body text outside rich-text.</p>`,
    `<div class="rich-text"><p data-probe="body.p">Bare.</p><p class="para" data-probe="body.para">Classed.</p><ul data-probe="body.ul"><li><p data-probe="body.li-p">In an item.</p></li></ul><table><tbody><tr><td data-probe="body.td">Cell</td></tr></tbody></table></div>`,
    `<div class="rich-text"><blockquote data-probe="body.quote"><p data-probe="body.quote-p">Quoted.</p></blockquote></div>`,
    `<ul data-probe="base.ul"><li><p data-probe="base.li-p">In an item.</p><ul data-probe="base.ul-ul"><li>Nested</li></ul><ol data-probe="base.ol"><li>Nested</li></ol><menu data-probe="base.menu"><li>Nested</li></menu><div style="color:rgb(180 0 0)"><p data-probe="base.colored-p">Set apart.</p></div></li></ul>`,
    `<div style="color:rgb(180 0 0)"><p data-probe="base.ref-p">Set apart, outside a list.</p></div>`,
    // Panels that scroll on their own.
    `<div class="rich-text"><div style="overflow:auto" data-probe="bar.in-rich-text"></div></div>`,
    `<pre class="code-block-code" data-probe="bar.code-block"><code>x</code></pre>`,
    `<aside class="sidebar" data-probe="bar.sidebar"><nav class="sidebar-nav" data-probe="bar.sidebar-nav"></nav></aside>`,
    `<div class="combobox"><ul class="combobox-list" data-probe="bar.combobox-list"><li>x</li></ul></div>`,
  ].join('\n');
}

const MEASURE = `(() => {
  const out = {};
  for (const el of document.querySelectorAll('[data-probe]')) {
    const cs = getComputedStyle(el), r = el.getBoundingClientRect();
    const before = getComputedStyle(el, '::before');
    out[el.dataset.probe] = {
      size: parseFloat(cs.fontSize),
      leading: +(parseFloat(cs.lineHeight) / parseFloat(cs.fontSize)).toFixed(3),
      top: parseFloat(cs.marginBlockStart),
      tracking: cs.letterSpacing === 'normal' ? 0 : +(parseFloat(cs.letterSpacing) / parseFloat(cs.fontSize)).toFixed(4),
      color: cs.color,
      bg: cs.backgroundColor,
      underline: cs.textDecorationLine.includes('underline'),
      font: cs.fontFamily,
      list: cs.listStyleType,
      direction: cs.direction,
      align: cs.textAlign,
      width: r.width,
      scroll: el.scrollWidth,
      client: el.clientWidth,
      overflow: cs.overflowX,
      numbers: before.content,
      select: before.userSelect || before.webkitUserSelect,
      barWidth: cs.scrollbarWidth,
      barColor: cs.scrollbarColor,
    };
    // data-hit: does the pointer reach it, or does something lie on top?
    if (el.hasAttribute('data-hit')) {
      el.scrollIntoView({ block: 'center' });
      const box = el.getBoundingClientRect();
      const top = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
      out[el.dataset.probe].hit = Boolean(top && (top === el || el.contains(top)));
    }
  }
  return JSON.stringify(out);
})()`;

async function pluginStylesheet() {
  const plugin = join(ROOT, 'dist', 'plugin.js');
  if (!existsSync(plugin)) return null;
  const classes = [...new Set([...body().matchAll(/class="([^"]+)"/g)].flatMap((m) => m[1].split(/\s+/)))].join(' ');
  const input = `@import "tailwindcss";\n@plugin "${pathToFileURL(plugin).href}" { logs: false; }\n@source inline("${classes}");`;
  const { css } = await postcss([tailwindcss({ base: ROOT, optimize: false })]).process(input, { from: join(ROOT, 'content-plugin.css') });
  return css;
}

let cached;
async function results(t) {
  cached ??= (async () => {
    const pages = Object.fromEntries(THEMES.map((th) => [th, page(th, body())]));
    const bundle = await inChrome(t, pages, MEASURE);
    if (!bundle) return null;
    const stylesheet = await pluginStylesheet();
    const viaPlugin = stylesheet ? await inChrome(t, pages, MEASURE, { stylesheet }) : {};
    return { ...bundle, ...Object.fromEntries(Object.entries(viaPlugin).map(([th, r]) => [`${th} @plugin`, r])) };
  })();
  return cached;
}

const report = (title, failures) =>
  assert.deepEqual(failures, [], `\n  ${failures.length} ${title}\n\n  ${failures.slice(0, 60).join('\n  ')}\n`);

const near = (a, b, tolerance = 0.1) => Math.abs(a - b) <= tolerance;

test('rich-text styles bare elements and spaces the blocks by the flow', { timeout: 180000 }, async (t) => {
  const r = await results(t);
  if (!r) return;
  const failures = [];
  for (const [theme, m] of Object.entries(r)) {
    const at = (p) => `${theme} ${p}`;
    const expect = (p, key, value) => { if (!near(m[p][key], value)) failures.push(`${at(p)}: ${key} ${m[p][key]}, expected ${value}`); };
    // 16px text: h1 to h6 are heading-1 to heading-6, 36 to 16px, with
    // their leading; the flow is one line of text, 16px.
    for (const [h, px, leading] of [['h1', 36, 1.15], ['h2', 30, 1.2], ['h3', 24, 1.25], ['h4', 20, 1.3], ['h5', 18, 1.35], ['h6', 16, 1.4]]) {
      expect(`rich-text.${h}`, 'size', px);
      expect(`rich-text.${h}`, 'leading', leading);
    }
    expect('rich-text.p1', 'size', 16);
    expect('rich-text.p1', 'leading', 1.6);
    expect('rich-text.h1', 'top', 0);
    expect('rich-text.p2', 'top', 16);
    expect('rich-text.h2', 'top', 40);
    expect('rich-text.h3', 'top', 32);
    expect('rich-text.p1', 'top', 12);
    expect('rich-text.after-h2', 'top', 12);
    expect('rich-text.ul', 'top', 8);
    expect('rich-text.h4', 'top', 32);
    expect('rich-text.h5', 'top', 8);
    const a = m['rich-text.a'], code = m['rich-text.code'];
    if (!a.underline) failures.push(`${at('rich-text.a')}: a bare link is not underlined`);
    if (a.color !== m['token.primary-text'].color) failures.push(`${at('rich-text.a')}: ${a.color}, not --color-primary-text`);
    if (code.bg !== m['token.base-soft'].bg) failures.push(`${at('rich-text.code')}: inline code on ${code.bg}, not --color-base-soft`);
    if (!/mono/i.test(code.font)) failures.push(`${at('rich-text.code')}: inline code in ${code.font}`);
    if (m['rich-text.ul'].list !== 'disc') failures.push(`${at('rich-text.ul')}: list-style ${m['rich-text.ul'].list}`);
  }
  report('rich-text problem(s)', failures);
});

test('rich-text leaves classed elements, not-rich-text and code-block alone', { timeout: 180000 }, async (t) => {
  const r = await results(t);
  if (!r) return;
  const failures = [];
  for (const [theme, m] of Object.entries(r)) {
    const at = (p) => `${theme} ${p}`;
    if (!near(m['classed.heading'].size, 14)) failures.push(`${at('classed.heading')}: heading-sm in rich-text is ${m['classed.heading'].size}px, not 14px`);
    if (m['classed.btn'].underline) failures.push(`${at('classed.btn')}: a btn in rich-text is underlined`);
    for (const p of ['off.h1', 'preview.h1']) if (near(m[p].size, 36)) failures.push(`${at(p)}: styled as a rich-text h1`);
    // The base layer puts every <code> on a chip; rich-text also sets it at
    // 0.875em. Out of rich-text, it keeps the size around it.
    for (const p of ['off.code', 'preview.code']) if (near(m[p].size, 14)) failures.push(`${at(p)}: styled as rich-text inline code (${m[p].size}px)`);
    if (!near(m['rich-text.code'].size, 14)) failures.push(`${at('rich-text.code')}: rich-text inline code is ${m['rich-text.code'].size}px, not 0.875em`);
    if (m['block.code'].bg === m['token.base-soft'].bg) failures.push(`${at('block.code')}: the code in a code-block is on a chip`);
    if (m['preview.a'].color === m['token.primary-text'].color && m['preview.a'].underline) failures.push(`${at('preview.a')}: a link in a code-block preview is styled by rich-text`);
  }
  report('opt-out problem(s)', failures);
});

test('a rich-text inside not-rich-text or a code-block preview turns it back on, one level deep', { timeout: 180000 }, async (t) => {
  const r = await results(t);
  if (!r) return;
  const failures = [];
  for (const [theme, m] of Object.entries(r)) {
    for (const p of ['nested.h1', 'nested.not', 'alone.h1']) if (!near(m[p].size, 36)) failures.push(`${theme} ${p}: ${m[p].size}px, not a rich-text h1 (36px)`);
    if (!near(m['nested.code'].size, 14)) failures.push(`${theme} nested.code: ${m['nested.code'].size}px, not rich-text inline code (14px)`);
    if (near(m['nested.off'].size, 36)) failures.push(`${theme} nested.off: not-rich-text inside the nested rich-text is styled`);
  }
  report('nesting problem(s)', failures);
});

test('rich-text-sm and rich-text-lg scale the column, headings and flow included', { timeout: 180000 }, async (t) => {
  const r = await results(t);
  if (!r) return;
  const failures = [];
  for (const [theme, m] of Object.entries(r)) {
    for (const [id, px] of [['sm', 14], ['lg', 18]]) {
      const expect = (p, key, value) => { if (!near(m[`${id}.${p}`][key], value)) failures.push(`${theme} ${id}.${p}: ${key} ${m[`${id}.${p}`][key]}, expected ${value}`); };
      expect('p1', 'size', px);
      expect('p1', 'leading', 1.7);
      expect('ul', 'size', px);
      expect('h1', 'size', px * 2.25);
      expect('h2', 'size', px * 1.875);
      expect('h6', 'size', px);
      expect('p2', 'top', px);
      expect('h2', 'top', px * 2.5);
      expect('h3', 'top', px * 2);
    }
  }
  report('size problem(s)', failures);
});

test('rich-text headings in Arabic script or right-to-left text keep normal letter spacing', { timeout: 180000 }, async (t) => {
  const r = await results(t);
  if (!r) return;
  const failures = [];
  for (const [theme, m] of Object.entries(r)) {
    if (!(m['track.ltr'].tracking < 0)) failures.push(`${theme} track.ltr: no negative tracking to turn off (${m['track.ltr'].tracking}em)`);
    for (const p of ['track.rtl', 'track.ar']) if (m[p].tracking !== 0) failures.push(`${theme} ${p}: letter spacing ${m[p].tracking}em, expected normal`);
  }
  report('tracking problem(s)', failures);
});

test('code-block: left to right in an RTL page, a long line scrolls inside the frame, line numbers are not text', { timeout: 180000 }, async (t) => {
  const r = await results(t);
  if (!r) return;
  const failures = [];
  for (const [theme, m] of Object.entries(r)) {
    const pre = m['frame.pre'], at = (p) => `${theme} ${p}`;
    if (pre.direction !== 'ltr') failures.push(`${at('frame.pre')}: direction ${pre.direction} in an RTL page`);
    if (pre.align !== 'left') failures.push(`${at('frame.pre')}: text-align ${pre.align}`);
    if (!near(m.frame.width, m['frame.box'].width, 0.5)) failures.push(`${at('frame')}: ${m.frame.width}px wide in a ${m['frame.box'].width}px box`);
    if (!(pre.scroll > pre.client)) failures.push(`${at('frame.pre')}: the long line does not scroll (${pre.scroll} in ${pre.client})`);
    if (!/counter\(code-block-line\)/.test(m['frame.line'].numbers)) failures.push(`${at('frame.line')}: no line number (${m['frame.line'].numbers})`);
    if (m['frame.line'].select !== 'none') failures.push(`${at('frame.line')}: the line number can be selected (${m['frame.line'].select})`);
    for (const c of CODE) if (m[`syntax.${c}`].color !== m[`token.${c}`].color) failures.push(`${theme} text-code-${c}: ${m[`syntax.${c}`].color}, not --color-code-${c} (${m[`token.${c}`].color})`);
  }
  report('code-block problem(s)', failures);
});

test('a collapsible is never wider than its box, and a peek\'s overlay lets the pointer through to what peeks', { timeout: 180000 }, async (t) => {
  const r = await results(t);
  if (!r) return;
  const failures = [];
  for (const [theme, m] of Object.entries(r)) {
    const box = m['fold.box'].width;
    if (m['fold.wrap'].width > box + 0.5) failures.push(`${theme}: the collapsible's wrapper is ${m['fold.wrap'].width}px wide in a ${box}px box, so the line is cut off`);
    if (!(m['fold.pre'].scroll > m['fold.pre'].client)) failures.push(`${theme}: the long line does not scroll (${m['fold.pre'].scroll} in ${m['fold.pre'].client})`);
    for (const probe of ['peek.link', 'peek.trigger']) if (!m[probe].hit) failures.push(`${theme}: ${probe} is under the overlay; the pointer does not reach it`);
  }
  report('collapsible problem(s)', failures);
});

test('the panels that scroll on their own, and what scrolls in rich-text: a scrollbar in the strong line color', { timeout: 180000 }, async (t) => {
  const r = await results(t);
  if (!r) return;
  const failures = [];
  for (const [theme, m] of Object.entries(r)) {
    const thumb = m['token.line-strong'].color;
    for (const p of ['bar.code-block', 'bar.sidebar', 'bar.sidebar-nav', 'bar.combobox-list', 'bar.in-rich-text']) {
      if (p !== 'bar.in-rich-text' && m[p].barWidth !== 'thin') failures.push(`${theme} ${p}: scrollbar-width ${m[p].barWidth}`);
      if (m[p].barColor !== `${thumb} rgba(0, 0, 0, 0)`) failures.push(`${theme} ${p}: scrollbar-color ${m[p].barColor}, expected ${thumb} on a clear track`);
    }
  }
  report('scrollbar problem(s)', failures);
});

test('body text is the color it is outside rich-text, however deep, and list items do not fade it', { timeout: 180000 }, async (t) => {
  const r = await results(t);
  if (!r) return;
  const failures = [];
  for (const [theme, m] of Object.entries(r)) {
    const body = m['body.outside'].color;
    for (const p of ['body.p', 'body.para', 'body.ul', 'body.li-p', 'body.td']) if (m[p].color !== body) failures.push(`${theme} ${p}: ${m[p].color}, not the body color outside rich-text (${body})`);
    if (m['body.quote-p'].color !== m['body.quote'].color) failures.push(`${theme} body.quote-p: ${m['body.quote-p'].color} in a quote set in ${m['body.quote'].color}`);
    for (const p of ['base.ul', 'base.li-p', 'base.ul-ul', 'base.ol', 'base.menu']) if (m[p].color !== body) failures.push(`${theme} ${p}: ${m[p].color}, not the body color (${body})`);
    if (m['base.colored-p'].color !== m['base.ref-p'].color) failures.push(`${theme} base.colored-p: ${m['base.colored-p'].color}, not ${m['base.ref-p'].color} as outside a list`);
  }
  report('body color problem(s)', failures);
});
