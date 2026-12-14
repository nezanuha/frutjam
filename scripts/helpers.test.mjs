/**
 * The frutjam/js helpers and frutjam/react hooks use the class names the CSS
 * has: with the plugin's prefix (prefix: fj → fj-tab-active), they are passed
 * the same prefix and every class they read or write carries it.
 *
 * The helpers run in headless Chrome against real markup, unprefixed and with
 * prefix 'fj'. The hooks run there too, on a stand-in for React that returns
 * each hook's first render, which is all the class names depend on.
 *
 * Run: npm test   (after npm run build)
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, page, inChrome } from './lib/chrome.mjs';

const read = (dir, name) => readFileSync(join(ROOT, 'packages', dir, `${name}.js`), 'utf8');

/** An ES module as a classic script: its imports are on the page already. */
const strip = (src) => src.replace(/^import .*$/gm, '').replace(/^export /gm, '');

const JS = ['classes', 'collapsible', 'tooltip', 'toast', 'tabs', 'carousel', 'combobox'].map((n) => strip(read('js', n))).join('\n');

/** React as far as a first render goes; useState hands out globalThis.__states in order. */
const FAKE_REACT = `
  const useRef = (v) => ({ current: v });
  const useCallback = (f) => f;
  const useId = () => 'r';
  globalThis.__states = [];
  const useState = (v) => [globalThis.__states.length ? globalThis.__states.shift() : v, () => {}];
`;
const REACT = FAKE_REACT + ['useCollapsible', 'useTooltip', 'useTabs', 'useCombobox', 'useCarousel'].map((n) => strip(read('react', n))).join('\n');

const markup = (p) => `
  <div id="tabs"><button class="${p}tab">A</button><button class="${p}tab">B</button><button class="${p}tab">C</button></div>
  <div id="panels"><div>1</div><div>2</div><div>3</div></div>
  <div id="coll" class="${p}collapsible"><button class="${p}collapsible-title" aria-expanded="false">Title</button><div class="${p}collapsible-content">Body</div></div>
  <div id="coll2" class="${p}collapsible"><button class="${p}collapsible-title" aria-expanded="false">Title</button><div class="${p}collapsible-content">Body</div></div>
  <div id="tip" class="${p}tooltip" data-tip="Tip">Hover</div>
  <div id="tip2" class="${p}tooltip" data-tip="Tip">Hover</div>
  <div id="toasts" class="${p}toast"></div>
  <div id="car" class="${p}carousel"><div class="${p}carousel-item">1</div><div class="${p}carousel-item">2</div><div class="${p}carousel-item">3</div></div>
  <div id="cbx" class="${p}combobox ${p}combobox-error">
    <input class="${p}input">
    <ul class="${p}combobox-list"><li class="${p}combobox-item">Apple</li><li class="${p}combobox-item">Banana</li></ul>
  </div>
  <div id="ref" style="background-color: var(--color-error-soft)"></div>
  <script>${JS}\n${REACT}</script>`;

const EXPRESSION = `(() => {
  const prefix = document.documentElement.dataset.prefix || undefined;
  const $ = (id) => document.getElementById(id);
  const out = {};

  const tabs = createTabs($('tabs'), $('panels'), { prefix });
  tabs.activate(1);
  out.tabs = [...$('tabs').children].map((b) => b.className + ' ' + b.getAttribute('aria-selected'));
  out.panels = [...$('panels').children].map((p) => p.hidden);
  tabs.next();
  out.tabsNext = [...$('tabs').children].findIndex((b) => b.getAttribute('aria-selected') === 'true');

  const coll = createCollapsible($('coll'), { prefix });
  coll.open();
  out.collapsible = [$('coll').className, $('coll').firstElementChild.getAttribute('aria-expanded'), coll.isOpen()];

  const tip = createTooltip($('tip'), { prefix });
  tip.show();
  out.tooltip = [$('tip').className, tip.isOpen()];

  out.toast = createToastManager($('toasts'), { prefix }).success('Saved', { duration: 0 }).className;
  out.carousel = createCarousel($('car'), { prefix }).count();

  createCombobox($('cbx'), { prefix });
  const input = $('cbx').querySelector('input');
  input.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown' }));
  input.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown' }));
  const item = $('cbx').querySelector('li');
  out.combobox = [$('cbx').className, item.className, item.getAttribute('aria-selected'), input.getAttribute('aria-activedescendant') === item.id];
  out.comboboxColor = [getComputedStyle(item).backgroundColor, getComputedStyle($('ref')).backgroundColor];

  const t = useTabs(1, { prefix });
  out.useTabs = [t.tabProps(0).className, t.tabProps(1).className];
  globalThis.__states = [true, '', 1, ''];
  const c = useCombobox({ items: ['a', 'b'], prefix });
  out.useCombobox = [c.containerProps.className, c.optionProps('a', 0).className, c.optionProps('b', 1).className];
  const rc = useCollapsible({ prefix });
  rc.ref.current = $('coll2');
  rc.open();
  out.useCollapsible = [$('coll2').className, rc.isOpen()];
  const rt = useTooltip({ prefix });
  rt.ref.current = $('tip2');
  rt.show();
  out.useTooltip = [$('tip2').className, rt.isOpen()];
  const rcar = useCarousel({ prefix });
  rcar.ref.current = $('car');
  rcar.goTo(2);
  out.useCarousel = 'ran';
  return JSON.stringify(out);
})()`;

const expected = (p) => ({
  tabs: [`${p}tab false`, `${p}tab ${p}tab-active true`, `${p}tab false`],
  panels: [true, false, true],
  tabsNext: 2,
  collapsible: [`${p}collapsible ${p}collapsible-open`, 'true', true],
  tooltip: [`${p}tooltip ${p}tooltip-open`, true],
  toast: `${p}alert ${p}alert-success`,
  carousel: 3,
  combobox: [`${p}combobox ${p}combobox-error ${p}combobox-open`, `${p}combobox-item ${p}combobox-active`, 'true', true],
  useTabs: [`${p}tab`, `${p}tab ${p}tab-active`],
  useCombobox: [`${p}combobox ${p}combobox-open`, `${p}combobox-item`, `${p}combobox-item ${p}combobox-active`],
  useCollapsible: [`${p}collapsible ${p}collapsible-open`, true],
  useTooltip: [`${p}tooltip ${p}tooltip-open`, true],
  useCarousel: 'ran',
});

test('the JS helpers and React hooks write the classes the CSS has, with and without a prefix', { timeout: 120000 }, async (t) => {
  const still = '<style>*, *::before, *::after { transition: none !important; }</style>';
  const pages = {
    plain: page('light', markup(''), still),
    prefixed: page('light', markup('fj-'), still).replace('<html ', '<html data-prefix="fj" '),
  };
  const results = await inChrome(t, pages, EXPRESSION);
  if (!results) return;
  for (const [name, p] of [['plain', ''], ['prefixed', 'fj-']]) {
    const { comboboxColor, ...got } = results[name];
    assert.deepEqual(got, expected(p), name);
    // The stylesheet is unprefixed, so only the plain page is styled: there
    // the highlighted item takes the combobox-error set on the wrapper.
    if (name === 'plain') assert.equal(comboboxColor[0], comboboxColor[1], 'the wrapper\'s combobox-error reaches the highlighted item');
  }
});

test('no helper hardcodes a class name', () => {
  // Class names go through classNamer(prefix); a literal one ignores the prefix.
  const LITERAL = /classList\.(?:add|remove|toggle|contains)\(\s*['"`]|(?:querySelector(?:All)?|closest)\(\s*['"`][^'"`]*\.[a-z]|className(?:\s*=|:)\s*['"`]/;
  const offenders = [];
  for (const dir of ['js', 'react']) {
    for (const file of readdirSync(join(ROOT, 'packages', dir)).filter((f) => f.endsWith('.js'))) {
      readFileSync(join(ROOT, 'packages', dir, file), 'utf8').split('\n').forEach((line, i) => {
        if (LITERAL.test(line)) offenders.push(`packages/${dir}/${file}:${i + 1}: ${line.trim()}`);
      });
    }
  }
  assert.deepEqual(offenders, []);
});
