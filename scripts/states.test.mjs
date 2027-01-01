/**
 * Interaction states, as rendered: hover, pressed, keyboard focus, selected
 * and disabled, on every interactive component in every theme.
 *
 * A stylesheet can only be asked what it does at rest; nothing short of a
 * browser will say what a ghost button looks like under the pointer. This
 * loads the built CSS in headless Chrome and forces :hover, :active, :focus
 * and :focus-visible on each probe with CSS.forcePseudoState (the DevTools
 * "force element state" switch), then reads back getComputedStyle.
 *
 * What it holds the components to:
 *
 *  1. Hover and pressed: ghost, outline and dashed buttons, menu items and
 *     list options lay a translucent tint, never a solid fill. A soft button
 *     darkens its own pale fill and keeps its text color; it never turns into
 *     the solid role fill. A solid button changes on hover and changes again,
 *     distinctly, when pressed.
 *  2. Focus: :focus-visible draws a ring, at least 2px and 3:1 against the
 *     surface it is drawn on (WCAG 1.4.11). :focus without :focus-visible, a
 *     mouse click, leaves the outline exactly as it was at rest.
 *  3. Text keeps 4.5:1 against its own background in every state.
 *  4. ARIA equals class: btn-active, aria-pressed, aria-expanded,
 *     aria-current and :checked render one way; menu-active, aria-current and
 *     aria-selected another; tab-active, aria-selected and a checked radio a
 *     third; and so on for open and disabled. Compared in every state.
 *  5. Disabled, native or by ARIA: dimmed to --disabled-opacity, and no hover
 *     or pressed fill.
 *  6. Motion: interactive controls transition color and shadow only, and
 *     nothing transitions under prefers-reduced-motion.
 *  7. Invalid: aria-invalid="true" renders exactly as the -error class on
 *     every form control, and its edge and focus ring are the error color
 *     at 3:1 against the surface, in every state.
 *
 * A probe is an element with data-probe. Its other data- attributes say what
 * to check:
 *   data-text      its text reaches 4.5:1 in every state
 *   data-ring      :focus-visible gives it a ring (inset rings are measured
 *                  against the probe's own fill, outset ones against what is
 *                  behind it)
 *   data-fill      translucent | tint | solid | none: what hover and press do
 *   data-lifts     muted text that goes to the full text color under the pointer
 *   data-solid     with tint: the solid button of the same role
 *   data-same      a group whose computed styles must be identical
 *   data-unlike    a probe whose styles this one must differ from (so a
 *                  group that matches nothing cannot pass by being plain)
 *   data-disabled  dimmed, no hover or press
 *   data-error     border | shadow | outline | fill: invalid; that edge is
 *                  the error color and 3:1 against the surface in every
 *                  state, and the :focus-visible ring is the error color
 *   data-force / data-no-force  force the state on that child instead of the
 *                  probe, for a ring drawn round a hidden or masked control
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
import { ROOT, page, inChrome, COLOR_JS } from './lib/chrome.mjs';

const THEMES = ['light', 'dark', 'snowberry', 'darkberry'];
const COLORS = ['', 'primary', 'secondary', 'accent', 'neutral', 'info', 'success', 'warning', 'error'];
const TEXT = 4.5;
const RING = 3;
const DISABLED_OPACITY = '0.5';

const STATES = {
  rest: [],
  hover: ['hover'],
  active: ['hover', 'active'],
  focus: ['focus'],
  'focus-visible': ['focus', 'focus-visible'],
};
const FORCE = '[data-probe]:not([data-no-force]), [data-force]';

/** Measured transitions would leave a forced state half-way; turn them off. */
const NO_TRANSITIONS = '<style>*, *::before, *::after { transition: none !important; }</style>';

// ── The page ──────────────────────────────────────────────────────────────

const id = (...parts) => parts.map((p) => p || 'default').join('.');

function body() {
  const out = [];

  // Buttons: every style in every color.
  const fills = { '': 'solid', soft: 'tint', outline: 'translucent', dashed: 'translucent', ghost: 'translucent', link: 'none' };
  const btns = [];
  for (const [style, fill] of Object.entries(fills)) {
    for (const c of COLORS) {
      const cls = ['btn', style && `btn-${style}`, c && `btn-${c}`].filter(Boolean).join(' ');
      const solid = fill === 'tint' ? ` data-solid="${id('btn', 'solid', c)}"` : '';
      btns.push(`<button class="${cls}" data-probe="${id('btn', style || 'solid', c)}" data-text data-ring data-fill="${fill}"${solid}>Label</button>`);
    }
  }
  btns.push('<a href="#" class="btn btn-primary" data-probe="a.btn" data-text data-ring data-fill="solid">Link button</a>');
  btns.push('<a href="#" class="btn btn-ghost" data-probe="a.btn-ghost" data-text data-ring data-fill="translucent">Link button</a>');
  out.push(`<section>${btns.join('')}</section>`);

  // Selected buttons: the class and every ARIA state, per style.
  const sel = [];
  for (const style of ['', 'soft', 'outline', 'ghost']) {
    const cls = ['btn', style && `btn-${style}`, 'btn-primary'].filter(Boolean).join(' ');
    const g = `data-same="btn-selected-${style || 'solid'}" data-text data-unlike="${id('btn', style || 'solid', 'primary')}"`;
    sel.push(
      `<button class="${cls} btn-active" data-probe="btn-active.${style || 'solid'}" ${g}>On</button>`,
      `<button class="${cls}" aria-pressed="true" data-probe="aria-pressed.${style || 'solid'}" ${g}>On</button>`,
      `<button class="${cls}" aria-expanded="true" data-probe="aria-expanded.${style || 'solid'}" ${g}>On</button>`,
      `<a href="#" class="${cls}" aria-current="page" data-probe="aria-current.${style || 'solid'}" ${g}>On</a>`,
      `<input type="checkbox" class="${cls}" aria-label="On" checked data-probe="checked.${style || 'solid'}" ${g}>`,
    );
  }
  out.push(`<section>${sel.join('')}</section>`);

  // Disabled buttons: native, ARIA and the class.
  out.push(`<section>
<button class="btn btn-primary" data-probe="btn.disabled" data-disabled data-same="btn-disabled" disabled>Off</button>
<button class="btn btn-primary" data-probe="btn.aria-disabled" data-disabled data-same="btn-disabled" aria-disabled="true">Off</button>
<button class="btn btn-primary btn-disabled" data-probe="btn.btn-disabled" data-disabled data-same="btn-disabled">Off</button>
<button class="btn btn-ghost btn-primary" data-probe="btn-ghost.disabled" data-disabled data-same="btn-ghost-disabled" disabled>Off</button>
<button class="btn btn-ghost btn-primary" data-probe="btn-ghost.aria-disabled" data-disabled data-same="btn-ghost-disabled" aria-disabled="true">Off</button>
</section>`);

  // Loading: the button's own colors, not dimmed, its label still readable.
  out.push(`<section>${['', 'soft', 'outline', 'ghost'].map((s) => `<button class="btn ${s && `btn-${s}`} btn-primary btn-loading" data-probe="btn-loading.${s || 'solid'}" data-text>Saving</button>`).join('')}</section>`);

  // Menu: hover tint, one selected look, disabled.
  out.push(`<ul class="menu" style="width:14rem">
<li><a href="#" class="menu-item" data-probe="menu.item" data-text data-ring data-fill="translucent">Item</a></li>
<li><a href="#" class="menu-item menu-active" data-probe="menu.menu-active" data-same="menu-selected" data-unlike="menu.item" data-text data-ring>Item</a></li>
<li><a href="#" class="menu-item" aria-current="page" data-probe="menu.aria-current" data-same="menu-selected" data-text data-ring>Item</a></li>
<li><a href="#" class="menu-item" aria-selected="true" data-probe="menu.aria-selected" data-same="menu-selected" data-text data-ring>Item</a></li>
<li><button class="menu-item" disabled data-probe="menu.disabled" data-disabled data-same="menu-disabled">Item</button></li>
<li><button class="menu-item" aria-disabled="true" data-probe="menu.aria-disabled" data-disabled data-same="menu-disabled">Item</button></li>
</ul>
<i data-probe="token.base-selected" style="display:block;width:8px;height:8px;background-color:var(--color-base-selected)"></i>`);

  // Nav links: hover tint, the current page, disabled. aria-current="false" is not current.
  out.push(`<nav>
<a href="#" class="nav-link" data-probe="nav.link" data-text data-ring data-fill="translucent" data-lifts>Link</a>
<button class="nav-link" data-probe="nav.button" data-same="nav-rest" data-text data-ring data-fill="translucent" data-lifts>Link</button>
<a href="#" class="nav-link" aria-current="false" data-probe="nav.not-current" data-same="nav-rest" data-text data-ring data-fill="translucent" data-lifts>Link</a>
<a href="#" class="nav-link" aria-current="page" data-probe="nav.current" data-same="nav-current" data-unlike="nav.link" data-text data-ring>Link</a>
<a href="#" class="nav-link" aria-current="true" data-probe="nav.current-true" data-same="nav-current" data-text data-ring>Link</a>
<button class="nav-link" disabled data-probe="nav.disabled" data-disabled data-same="nav-disabled">Link</button>
<button class="nav-link" aria-disabled="true" data-probe="nav.aria-disabled" data-disabled data-same="nav-disabled">Link</button>
</nav>`);

  // Tabs, in the two styles that paint the selected tab differently.
  for (const s of ['underline', 'box', 'lift']) {
    const g = `data-same="tab-${s}-selected" data-unlike="tab.${s}" data-text data-ring`;
    out.push(`<div role="tablist" class="tabs tabs-${s}">
<button role="tab" class="tab" data-probe="tab.${s}" data-text data-ring>Tab</button>
<button role="tab" class="tab tab-active" data-probe="tab-active.${s}" ${g}>Tab</button>
<button role="tab" class="tab" aria-selected="true" data-probe="aria-selected.${s}" ${g}>Tab</button>
<input type="radio" class="tab" name="tab-${s}" aria-label="Tab" checked data-probe="checked.${s}" ${g}>
<button role="tab" class="tab" disabled data-probe="tab-disabled.${s}" data-disabled data-same="tab-${s}-disabled">Tab</button>
<button role="tab" class="tab" aria-disabled="true" data-probe="tab-aria-disabled.${s}" data-disabled data-same="tab-${s}-disabled">Tab</button>
</div>`);
  }

  // Disclosure: accordion summary, collapsible titles and the open state.
  out.push(`<div class="accordion"><details><summary data-probe="accordion.summary" data-text data-ring>Question</summary><p>Answer</p></details></div>
<div class="collapsible collapsible-open"><button class="collapsible-title">Title</button><div class="collapsible-content" data-probe="open.class" data-same="collapsible-open" data-unlike="open.none"><div>Body</div></div></div>
<details class="collapsible" open><summary class="collapsible-title">Title</summary><div class="collapsible-content" data-probe="open.details" data-same="collapsible-open"><div>Body</div></div></details>
<div class="collapsible"><button class="collapsible-title" aria-expanded="true" data-probe="collapsible.title" data-text data-ring>Title</button><div class="collapsible-content" data-probe="open.aria-expanded" data-same="collapsible-open"><div>Body</div></div></div>
<div class="collapsible"><input type="checkbox" class="collapsible-toggle" id="ct1" checked><label for="ct1" class="collapsible-title">Title</label><div class="collapsible-content" data-probe="open.toggle" data-same="collapsible-open"><div>Body</div></div></div>
<div class="collapsible"><button class="collapsible-title" aria-expanded="false">Title</button><div class="collapsible-content" data-probe="open.none"><div>Body</div></div></div>
<div class="collapsible"><input type="checkbox" class="collapsible-toggle" id="ct2" data-force><label for="ct2" class="collapsible-title" data-probe="collapsible.label" data-no-force data-text data-ring>Title</label><div class="collapsible-content"><div>Body</div></div></div>`);

  // Form controls.
  const dis = (cls, tag, extra, group, own) => [
    `<${tag} class="${cls}" ${extra} disabled data-probe="${group}.disabled" data-disabled data-same="${group}">`,
    `<${tag} class="${cls}" ${extra} aria-disabled="true" data-probe="${group}.aria-disabled" data-disabled data-same="${group}">`,
    own ? `<${tag} class="${cls} ${own}" ${extra} data-probe="${group}.class" data-disabled data-same="${group}">` : '',
  ].join('');
  out.push(`<section>
<input type="checkbox" class="checkbox" aria-label="x" data-probe="checkbox" data-ring>
<input type="checkbox" class="checkbox checkbox-primary" aria-label="x" checked data-probe="checkbox.checked" data-ring>
${dis('checkbox', 'input', 'type="checkbox" aria-label="x"', 'checkbox-disabled', 'checkbox-disabled')}
<input type="radio" class="radio" name="r1" aria-label="x" data-probe="radio" data-ring>
<input type="radio" class="radio" name="r2" aria-label="x" checked data-probe="radio.checked" data-ring>
${dis('radio', 'input', 'type="radio" aria-label="x"', 'radio-disabled', 'radio-disabled')}
<input type="checkbox" class="toggle" aria-label="x" data-probe="toggle" data-ring>
<input type="checkbox" class="toggle" aria-label="x" checked data-probe="toggle.checked" data-ring>
${dis('toggle', 'input', 'type="checkbox" aria-label="x"', 'toggle-disabled')}
<input class="input" aria-label="x" data-probe="input" data-ring>
<label class="input" data-probe="input.wrapper" data-no-force data-ring><input aria-label="x" data-force></label>
${dis('input', 'input', 'aria-label="x"', 'input-disabled', 'input-disabled')}
<select class="select" aria-label="x" data-probe="select" data-ring><option>One</option></select>
${dis('select', 'select', 'aria-label="x"', 'select-disabled').replaceAll('>', '><option>One</option></select>')}
<textarea class="textarea" aria-label="x" data-probe="textarea" data-ring></textarea>
${dis('textarea', 'textarea', 'aria-label="x"', 'textarea-disabled').replaceAll('>', '></textarea>')}
<div class="rating" data-probe="rating" data-no-force data-ring><input type="radio" name="rate" class="rating-item mask mask-shape-star" aria-label="1 star" data-force><input type="radio" name="rate" class="rating-item mask mask-shape-star" aria-label="2 stars"></div>
<label class="swap" data-probe="swap" data-no-force data-ring><input type="checkbox" aria-label="x" data-force><span class="swap-on">ON</span><span class="swap-off">OFF</span></label>
</section>`);

  // Invalid: aria-invalid="true" renders exactly as the -error class, in every
  // state, on every form control, with the edge (border, the checkbox's
  // shadow, the radio's outline, the toggle's track) and the ring in the error
  // color. A wrapper input is invalid when the input inside it is.
  const invalid = (group, unlike, edge, cls, err, extra, inner = '', close = '') => [
    `<${cls.tag} class="${cls.name} ${err}" ${extra} data-probe="invalid.${group}.class" data-same="invalid-${group}" data-unlike="${unlike}" data-error="${edge}" data-ring>${inner}${close}`,
    `<${cls.tag} class="${cls.name}" ${extra} aria-invalid="true" data-probe="invalid.${group}.aria" data-same="invalid-${group}" data-error="${edge}" data-ring>${inner}${close}`,
  ].join('\n');
  out.push(`<section>
<input type="file" class="input" aria-label="x" data-probe="file" data-ring>
${invalid('input', 'input', 'border', { tag: 'input', name: 'input' }, 'input-error', 'aria-label="x"')}
${invalid('file', 'file', 'border', { tag: 'input', name: 'input' }, 'input-error', 'type="file" aria-label="x"')}
<label class="input input-error" data-probe="invalid.wrapper.class" data-same="invalid-wrapper" data-unlike="input.wrapper" data-error="border" data-no-force data-ring><input aria-label="x" data-force></label>
<label class="input" data-probe="invalid.wrapper.aria" data-same="invalid-wrapper" data-error="border" data-no-force data-ring><input aria-label="x" aria-invalid="true" data-force></label>
${invalid('select', 'select', 'border', { tag: 'select', name: 'select' }, 'select-error', 'aria-label="x"', '<option>One</option>', '</select>')}
${invalid('textarea', 'textarea', 'border', { tag: 'textarea', name: 'textarea' }, 'textarea-error', 'aria-label="x"', '', '</textarea>')}
${invalid('checkbox', 'checkbox', 'shadow', { tag: 'input', name: 'checkbox' }, 'checkbox-error', 'type="checkbox" aria-label="x"')}
${invalid('checkbox-checked', 'checkbox.checked', 'shadow', { tag: 'input', name: 'checkbox' }, 'checkbox-error', 'type="checkbox" aria-label="x" checked')}
${invalid('radio', 'radio', 'outline', { tag: 'input', name: 'radio' }, 'radio-error', 'type="radio" name="ri1" aria-label="x"')}
${invalid('radio-checked', 'radio.checked', 'outline', { tag: 'input', name: 'radio' }, 'radio-error', 'type="radio" name="ri2" aria-label="x" checked')}
${invalid('toggle', 'toggle', 'fill', { tag: 'input', name: 'toggle' }, 'toggle-error', 'type="checkbox" aria-label="x"')}
${invalid('toggle-checked', 'toggle.checked', 'fill', { tag: 'input', name: 'toggle' }, 'toggle-error', 'type="checkbox" aria-label="x" checked')}
<i data-probe="token.error" style="display:block;width:8px;height:8px;background-color:var(--color-error)"></i>
<i data-probe="token.ring" style="display:block;width:8px;height:8px;background-color:var(--color-ring)"></i>
</section>`);

  // Swap's on state: class, aria-pressed and a checked box.
  out.push(`<section>
<span class="swap swap-active"><span class="swap-on" data-probe="swap-on.class" data-same="swap-on" data-unlike="swap-on.off">ON</span><span class="swap-off">OFF</span></span>
<button class="swap" aria-pressed="true"><span class="swap-on" data-probe="swap-on.aria-pressed" data-same="swap-on">ON</span><span class="swap-off">OFF</span></button>
<label class="swap"><input type="checkbox" aria-label="x" checked><span class="swap-on" data-probe="swap-on.checked" data-same="swap-on">ON</span><span class="swap-off">OFF</span></label>
<span class="swap"><span class="swap-on" data-probe="swap-on.off">ON</span><span class="swap-off">OFF</span></span>
</section>`);

  // Links, crumbs, a tag's remove button, a stretched card link, list options.
  out.push(`<section>
<a href="#" class="link" data-probe="link" data-text data-ring>Link</a>
<a href="#" class="link link-primary" data-probe="link.primary" data-text data-ring>Link</a>
<a href="#" class="link link-hover" data-probe="link.hover" data-text data-ring>Link</a>
<a href="#" class="breadcrumb-link" data-probe="breadcrumb-link" data-text data-ring>Crumb</a>
<span class="tag">Tag <button class="tag-remove" aria-label="Remove" data-probe="tag-remove" data-ring>×</button></span>
<a href="#" class="badge" data-probe="badge.link" data-ring data-brand-ring>Badge</a>
<a href="#" class="badge badge-primary badge-outline" data-probe="badge.outline.link" data-ring data-brand-ring>Badge</a>
<div class="alert alert-info" tabindex="0" data-probe="alert.focusable" data-ring data-brand-ring>Alert</div>
<div class="alert alert-warning alert-dashed" tabindex="0" data-probe="alert.dashed.focusable" data-ring data-brand-ring>Alert</div>
<div class="card" data-probe="card" data-no-force data-ring><div class="card-content"><a href="#" class="card-link" data-force>Card title</a></div></div>
<div class="card card-primary" data-probe="card.primary" data-no-force data-ring><div class="card-content"><a href="#" class="card-link" data-force>Card title</a></div></div>
<ul class="combobox-list" style="position:static;opacity:1;visibility:visible;display:block"><li class="combobox-item" role="option" data-probe="combobox-item" data-text data-fill="translucent">Option</li></ul>
</section>`);

  return out.map((s) => `<div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-block:8px">${s}</div>`).join('\n');
}

// ── Measured in the page, once per forced state ───────────────────────────

const MEASURE = `(() => {
  ${COLOR_JS}
  const px = (v) => parseFloat(v) || 0;
  const splitTop = (s) => { const r = []; let d = 0, st = 0; for (let i = 0; i < s.length; i++) { const c = s[i]; if (c === '(') d++; else if (c === ')') d--; else if (c === ',' && d === 0) { r.push(s.slice(st, i)); st = i + 1; } } r.push(s.slice(st)); return r.map((x) => x.trim()); };
  // The edge a control draws as its boundary, by kind (data-error).
  const edgeOf = (cs, kind) => {
    if (kind === 'border') return cs.borderTopStyle !== 'none' && px(cs.borderTopWidth) > 0 ? parse(cs.borderTopColor) : null;
    if (kind === 'outline') return cs.outlineStyle !== 'none' && px(cs.outlineWidth) > 0 ? parse(cs.outlineColor) : null;
    if (kind === 'fill') return parse(cs.backgroundColor);
    // shadow: the solid ring, the widest unblurred shadow with no offset
    let best = null;
    for (const sh of splitTop(cs.boxShadow)) {
      const m = /^(.*?)\\s+(-?[\\d.]+)px\\s+(-?[\\d.]+)px\\s+(-?[\\d.]+)px\\s+(-?[\\d.]+)px$/.exec(sh);
      if (!m || +m[2] || +m[3] || +m[4] || +m[5] <= 0) continue;
      if (!best || +m[5] > best.spread) best = { spread: +m[5], color: m[1] };
    }
    return best && parse(best.color);
  };
  const out = [];
  for (const el of document.querySelectorAll('[data-probe]')) {
    const cs = getComputedStyle(el);
    const own = parse(cs.backgroundColor);
    const behind = backdrop(el.parentElement);
    const fill = backdrop(el);
    const text = parse(cs.color);
    const ring = cs.outlineStyle !== 'none' && px(cs.outlineWidth) > 0 ? parse(cs.outlineColor) : null;
    // An outline drawn inside the box sits on the probe's own fill.
    const ringOn = px(cs.outlineOffset) < 0 ? fill : behind;
    out.push({
      probe: el.dataset.probe,
      d: { ...el.dataset },
      bg: own,
      fill,
      text: +ratio(over(text, fill), fill).toFixed(2),
      ring: ring && { width: px(cs.outlineWidth), ratio: +ratio(over(ring, ringOn), ringOn).toFixed(2), color: ring },
      edge: el.dataset.error ? (() => { const e = edgeOf(cs, el.dataset.error); return e && { color: e, ratio: +ratio(over(e, behind), behind).toFixed(2) }; })() : undefined,
      outline: [cs.outlineStyle, cs.outlineWidth, cs.outlineColor, cs.outlineOffset].join(' '),
      opacity: cs.opacity,
      sig: [cs.backgroundColor, cs.color, cs.borderColor, cs.borderStyle, cs.outlineStyle, cs.outlineColor,
            cs.outlineWidth, cs.boxShadow, cs.opacity, cs.cursor, cs.gridTemplateRows].join(' | '),
    });
  }
  return JSON.stringify(out);
})()`;

/** Colors as a short string, for messages and equality. */
const hex = (c) => (c ? `rgba(${[c.r, c.g, c.b].map(Math.round).join(',')},${+c.a.toFixed(2)})` : 'none');
/** Euclidean distance in sRGB bytes: "is this the same color", nothing finer. */
const dist = (a, b) => Math.hypot(a.r - b.r, a.g - b.g, a.b - b.b);

/**
 * The same components through the Tailwind JS plugin (`@plugin "frutjam"`),
 * the other way the CSS reaches a page. It is built by a different pipeline,
 * and once lost a whole block of .btn there while the bundle was fine.
 */
async function pluginStylesheet() {
  const plugin = join(ROOT, 'dist', 'plugin.js');
  if (!existsSync(plugin)) return null;
  const classes = [...new Set([...body().matchAll(/class="([^"]+)"/g)].flatMap((m) => m[1].split(/\s+/)))].join(' ');
  const input = `@import "tailwindcss";\n@plugin "${pathToFileURL(plugin).href}" { logs: false; }\n@source inline("${classes}");`;
  const { css } = await postcss([tailwindcss({ base: ROOT, optimize: false })]).process(input, { from: join(ROOT, 'states-plugin.css') });
  return css;
}

async function measure(t) {
  const pages = Object.fromEntries(THEMES.map((th) => [th, page(th, body(), NO_TRANSITIONS)]));
  const bundle = await inChrome(t, pages, MEASURE, { states: STATES, force: FORCE });
  if (!bundle) return null;
  const stylesheet = await pluginStylesheet();
  if (!stylesheet) return bundle;
  const viaPlugin = await inChrome(t, pages, MEASURE, { states: STATES, force: FORCE, stylesheet });
  // "darkberry" for the bundle, "darkberry @plugin" for the JS plugin build.
  return { ...bundle, ...Object.fromEntries(Object.entries(viaPlugin).map(([th, r]) => [`${th} @plugin`, r])) };
}

/** results[theme][state] → Map(probe → measurement) */
const index = (results) => {
  const m = {};
  for (const [theme, states] of Object.entries(results)) {
    m[theme] = {};
    for (const [state, probes] of Object.entries(states)) m[theme][state] = new Map(probes.map((p) => [p.probe, p]));
  }
  return m;
};

const report = (title, failures) =>
  assert.deepEqual(failures, [], `\n  ${failures.length} ${title}\n\n  ${failures.slice(0, 60).join('\n  ')}${failures.length > 60 ? `\n  … and ${failures.length - 60} more` : ''}\n`);

// ── The checks ────────────────────────────────────────────────────────────

/** Every check reads one measurement of all four themes. */
let cached;
const results = async (t) => (cached ??= measure(t).then((r) => r && index(r)));

test('hover and press tint ghost, outline and soft controls, and step solid ones', { timeout: 180000 }, async (t) => {
  const r = await results(t);
  if (!r) return;
  const failures = [];
  for (const theme of Object.keys(r)) {
    const S = r[theme];
    for (const [probe, rest] of S.rest) {
      const kind = rest.d.fill;
      if (!kind) continue;
      const hover = S.hover.get(probe), active = S.active.get(probe);
      const at = `${theme} ${probe}`;
      if (kind === 'translucent') {
        for (const [name, m] of [['hover', hover], ['pressed', active]]) {
          if (!(m.bg.a > 0 && m.bg.a < 1)) failures.push(`${at} ${name} fill ${hex(m.bg)} is not a translucent tint`);
        }
        if (!(active.bg.a > hover.bg.a)) failures.push(`${at} pressed tint ${hex(active.bg)} is no stronger than hover ${hex(hover.bg)}`);
      } else if (kind === 'tint') {
        const solid = S.rest.get(rest.d.solid);
        // The colourless default is base-soft both solid and soft: nothing to tell apart.
        const distinct = dist(solid.fill, rest.fill) >= 3;
        for (const [name, m] of [['hover', hover], ['pressed', active]]) {
          if (dist(m.fill, rest.fill) < 3) failures.push(`${at} ${name} fill does not change`);
          if (distinct && dist(m.fill, rest.fill) >= dist(m.fill, solid.fill)) failures.push(`${at} ${name} fill ${hex(m.fill)} is nearer the solid fill ${hex(solid.fill)} than its own ${hex(rest.fill)}`);
        }
      } else if (kind === 'solid') {
        if (dist(hover.fill, rest.fill) < 3) failures.push(`${at} hover does not change the fill`);
        if (dist(active.fill, hover.fill) < 3) failures.push(`${at} pressed ${hex(active.fill)} is not distinct from hover ${hex(hover.fill)}`);
      } else if (kind === 'none') {
        for (const [name, m] of [['hover', hover], ['pressed', active]]) {
          if (m.bg.a !== 0) failures.push(`${at} ${name} paints a fill ${hex(m.bg)}`);
        }
      }
    }
  }
  report('hover/press fill(s) wrong', failures);
});

test('a soft or tinted control keeps its text color under the pointer', { timeout: 180000 }, async (t) => {
  const r = await results(t);
  if (!r) return;
  const failures = [];
  for (const theme of Object.keys(r)) {
    for (const [probe, rest] of r[theme].rest) {
      if (!['tint', 'translucent'].includes(rest.d.fill) || 'lifts' in rest.d) continue;
      for (const state of ['hover', 'active']) {
        const m = r[theme][state].get(probe);
        if (m.sig.split(' | ')[1] !== rest.sig.split(' | ')[1]) failures.push(`${theme} ${probe} ${state} changes the text color, as a flip to the solid style would`);
      }
    }
  }
  report('text color flip(s)', failures);
});

test(':focus-visible draws a 3:1 ring, and a mouse click (:focus alone) draws nothing', { timeout: 180000 }, async (t) => {
  const r = await results(t);
  if (!r) return;
  const failures = [];
  let lowest = { ratio: Infinity };
  let rings = 0;
  for (const theme of Object.keys(r)) {
    const brand = r[theme].rest.get('token.ring').fill;
    for (const [probe, rest] of r[theme].rest) {
      if (!('ring' in rest.d)) continue;
      rings++;
      const fv = r[theme]['focus-visible'].get(probe);
      const click = r[theme].focus.get(probe);
      const at = `${theme} ${probe}`;
      if (!fv.ring) failures.push(`${at} has no ring under :focus-visible`);
      else {
        if (fv.ring.width < 2) failures.push(`${at} ring is ${fv.ring.width}px, needs 2px`);
        if (fv.ring.ratio < RING) failures.push(`${at} ring is ${fv.ring.ratio}:1 against its surface, needs ${RING}:1`);
        if (fv.ring.ratio < lowest.ratio) lowest = { ratio: fv.ring.ratio, at };
        // Components that only sometimes take focus (a badge link, an alert
        // with tabindex) draw the library's ring, not the browser's outline.
        if ('brandRing' in rest.d && dist(fv.ring.color, brand) > 3) failures.push(`${at} ring ${hex(fv.ring.color)} is not --color-ring ${hex(brand)}`);
      }
      if (click.outline !== rest.outline) failures.push(`${at} :focus without :focus-visible changes the outline (${rest.outline} → ${click.outline})`);
    }
  }
  t.diagnostic(`${rings} rings measured; lowest ${lowest.ratio}:1 (${lowest.at})`);
  report('focus ring problem(s)', failures);
});

test('text keeps 4.5:1 in every state', { timeout: 180000 }, async (t) => {
  const r = await results(t);
  if (!r) return;
  const failures = [];
  let lowest = { text: Infinity };
  for (const theme of Object.keys(r)) {
    for (const [state, probes] of Object.entries(r[theme])) {
      for (const [probe, m] of probes) {
        if (!('text' in m.d) || 'disabled' in m.d) continue;
        if (m.text < lowest.text) lowest = { text: m.text, at: `${theme} ${probe} ${state}` };
        if (m.text < TEXT) failures.push(`${theme} ${probe} ${state}: ${m.text}:1`);
      }
    }
  }
  t.diagnostic(`lowest text contrast ${lowest.text}:1 (${lowest.at})`);
  report(`text contrast failure(s) below ${TEXT}:1`, failures);
});

test('ARIA states render exactly like their classes, in every state', { timeout: 180000 }, async (t) => {
  const r = await results(t);
  if (!r) return;
  const failures = [];
  for (const theme of Object.keys(r)) {
    for (const [state, probes] of Object.entries(r[theme])) {
      const groups = new Map();
      for (const m of probes.values()) if (m.d.same) groups.set(m.d.same, [...(groups.get(m.d.same) ?? []), m]);
      for (const [group, members] of groups) {
        const [first, ...rest] = members;
        for (const m of rest) {
          // Pointer events are left out on purpose: aria-disabled stops them, :disabled keeps the cursor.
          if (m.sig !== first.sig) failures.push(`${theme} ${state} ${group}: ${m.probe} ≠ ${first.probe}\n      ${m.sig}\n      ${first.sig}`);
        }
        if (state === 'rest' && first.d.unlike) {
          const other = probes.get(first.d.unlike);
          if (other.sig === first.sig) failures.push(`${theme} ${group} looks the same as ${first.d.unlike}: the selected/open style never applied`);
        }
      }
    }
  }
  report('ARIA/class mismatch(es)', failures);
});

test('aria-invalid draws the -error edge and ring: the error color, 3:1 in every state', { timeout: 180000 }, async (t) => {
  const r = await results(t);
  if (!r) return;
  const failures = [];
  let lowest = { ratio: Infinity };
  for (const theme of Object.keys(r)) {
    const error = r[theme].rest.get('token.error').fill;
    for (const [state, probes] of Object.entries(r[theme])) {
      for (const [probe, m] of probes) {
        if (!m.d.error) continue;
        const at = `${theme} ${probe} ${state}`;
        if (!m.edge) { failures.push(`${at}: no ${m.d.error} edge`); continue; }
        if (dist(m.edge.color, error) > 3) failures.push(`${at}: ${m.d.error} ${hex(m.edge.color)} is not the error color ${hex(error)}`);
        if (m.edge.ratio < RING) failures.push(`${at}: ${m.d.error} is ${m.edge.ratio}:1 against its surface, needs ${RING}:1`);
        if (m.edge.ratio < lowest.ratio) lowest = { ratio: m.edge.ratio, at };
        if (state === 'focus-visible' && m.ring && dist(m.ring.color, error) > 3) failures.push(`${at}: ring ${hex(m.ring.color)} is not the error color ${hex(error)}`);
      }
    }
  }
  t.diagnostic(`lowest invalid edge ${lowest.ratio}:1 (${lowest.at})`);
  report('invalid edge/ring problem(s)', failures);
});

test('a selected menu item uses the selected token, not a gray block', { timeout: 180000 }, async (t) => {
  const r = await results(t);
  if (!r) return;
  const failures = [];
  for (const theme of Object.keys(r)) {
    const token = r[theme].rest.get('token.base-selected').fill;
    for (const p of ['menu.menu-active', 'menu.aria-current']) {
      const m = r[theme].rest.get(p);
      if (dist(m.fill, token) > 2) failures.push(`${theme} ${p} fill ${hex(m.fill)} is not --color-base-selected ${hex(token)}`);
    }
  }
  report('selected fill(s) wrong', failures);
});

test('disabled controls dim to --disabled-opacity and ignore hover and press', { timeout: 180000 }, async (t) => {
  const r = await results(t);
  if (!r) return;
  const failures = [];
  for (const theme of Object.keys(r)) {
    for (const [probe, rest] of r[theme].rest) {
      if (!('disabled' in rest.d)) continue;
      if (rest.opacity !== DISABLED_OPACITY) failures.push(`${theme} ${probe} opacity ${rest.opacity}, expected ${DISABLED_OPACITY}`);
      for (const state of ['hover', 'active']) {
        const m = r[theme][state].get(probe);
        if (hex(m.bg) !== hex(rest.bg)) failures.push(`${theme} ${probe} ${state} changes the fill ${hex(rest.bg)} → ${hex(m.bg)}`);
      }
    }
  }
  report('disabled problem(s)', failures);
});

// ── Motion ────────────────────────────────────────────────────────────────

/** What an interactive control may transition: color and shadow, nothing that moves. */
const COLOR_PROPS = new Set(['color', 'background-color', 'border-color', 'outline-color', 'text-decoration-color', 'box-shadow', 'fill', 'stroke']);
/** An underline that draws itself in is decoration, kept, and removed under reduced motion. */
const UNDERLINE = new Set(['btn.link.default', ...COLORS.filter(Boolean).map((c) => `btn.link.${c}`), 'link.hover', 'breadcrumb-link']);
const UNDERLINE_PROPS = new Set(['background-size', 'background-position']);

const MOTION = `(() => {
  const out = [];
  for (const el of document.querySelectorAll('[data-probe]')) {
    const parts = [el, ...el.querySelectorAll('*')];
    const durations = [];
    for (const n of parts) for (const pseudo of [null, '::before', '::after']) {
      const cs = getComputedStyle(n, pseudo);
      durations.push(...cs.transitionDuration.split(',').map((s) => parseFloat(s) || 0));
    }
    const cs = getComputedStyle(el);
    out.push({ probe: el.dataset.probe, ring: 'ring' in el.dataset, props: cs.transitionProperty, longest: Math.max(...durations),
      ownDuration: Math.max(...cs.transitionDuration.split(',').map((s) => parseFloat(s) || 0)) });
  }
  return JSON.stringify(out);
})()`;

test('controls transition color and shadow only, and nothing under prefers-reduced-motion', { timeout: 180000 }, async (t) => {
  const pages = Object.fromEntries(THEMES.slice(0, 1).map((th) => [th, page(th, body())]));
  const normal = await inChrome(t, pages, MOTION);
  if (!normal) return;
  const reduced = await inChrome(t, pages, MOTION, { media: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  const failures = [];
  for (const m of Object.values(normal).flat()) {
    if (!m.ring || m.ownDuration === 0) continue;
    const allowed = UNDERLINE.has(m.probe) ? new Set([...COLOR_PROPS, ...UNDERLINE_PROPS]) : COLOR_PROPS;
    const bad = m.props.split(',').map((s) => s.trim()).filter((p) => !allowed.has(p));
    if (bad.length) failures.push(`${m.probe} transitions ${bad.join(', ')}`);
  }
  for (const m of Object.values(reduced).flat()) {
    if (m.longest > 0) failures.push(`${m.probe} still transitions (${m.longest}s) under prefers-reduced-motion: reduce`);
  }
  report('motion problem(s)', failures);
});
