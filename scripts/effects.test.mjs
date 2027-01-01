/**
 * The utilities of src/utilities/effects.css and the glass button, as
 * rendered through the Tailwind plugin.
 *
 *  - Text on glass and on btn-glass, at rest, hovered and pressed, reaches
 *    4.5:1 over black, white and the primary color, in all four themes.
 *  - With prefers-reduced-transparency both are opaque.
 *  - bg-grid and bg-dots leave the background color alone.
 *  - focus-ring draws the ring a button draws, on keyboard focus only.
 */
import { test, before, after } from "node:test"
import assert from "node:assert/strict"
import { existsSync } from "node:fs"
import { join } from "node:path"
import { ROOT, COLOR_JS, findChrome } from "./lib/chrome.mjs"
import { launchEngine } from "./lib/pointer.mjs"
import { compile } from "./lib/visual.mjs"

const PLUGIN = join(ROOT, "dist", "plugin.js")
let pw = null
try { pw = await import("playwright") } catch {}
const chrome = findChrome()
const skip = !pw || !chrome ? "no Chrome" : !existsSync(PLUGIN) ? "run npm run build first" : false

const THEMES = ["light", "dark", "snowberry", "darkberry"]
const UNDER = ["black", "white", "var(--color-primary)"]
const BODY = THEMES.map((theme) => `<section data-theme="${theme}">
  ${UNDER.map((color) => `<div style="background:${color}; padding: 1rem">
    <p class="glass" data-glass="${theme} over ${color}">Text</p>
    ${["", "btn-primary", "btn-warning"].map((role) => `<button class="btn btn-glass ${role}" data-glass="${theme} btn ${role} over ${color}">Text</button>`).join("")}
  </div>`).join("")}
  <div class="bg-primary bg-grid" data-pattern="grid">x</div><div class="bg-primary bg-dots" data-pattern="dots">x</div><div class="bg-primary" data-pattern="none">x</div>
</section>`).join("") + `<button class="btn" id="btn">Button</button><a class="focus-ring" id="own" href="#">Own</a>`

let browser, page, cdp
before(async () => {
  if (skip) return
  const css = await compile(PLUGIN, [{ cls: "", html: BODY }])
  browser = await launchEngine(pw, "chromium", chrome)
  page = await browser.newPage()
  await page.setContent(`<!doctype html><html data-theme="light"><style>${css}</style><style>* { transition: none !important }</style><body>${BODY}</body></html>`)
  cdp = await page.context().newCDPSession(page)
  await cdp.send("DOM.enable")
  await cdp.send("CSS.enable")
})
after(() => browser?.close())

/** Contrast of each probe's text on its fill, over the color painted behind it. */
const measure = () => page.evaluate(`(() => { ${COLOR_JS}
  return [...document.querySelectorAll("[data-glass]")].map((el) => {
    const fill = parse(getComputedStyle(el).backgroundColor)
    const under = parse(getComputedStyle(el.parentElement).backgroundColor)
    const shown = over(fill, under)
    return { what: el.dataset.glass, alpha: fill.a, ratio: ratio(over(parse(getComputedStyle(el).color), shown), shown) }
  }) })()`)

test("text on glass keeps 4.5:1 over black, white and the primary color", { skip, timeout: 60000 }, async () => {
  const { root } = await cdp.send("DOM.getDocument", { depth: -1 })
  const { nodeIds } = await cdp.send("DOM.querySelectorAll", { nodeId: root.nodeId, selector: ".btn-glass" })
  const fills = {}
  for (const [state, forcedPseudoClasses] of Object.entries({ rest: [], hover: ["hover"], pressed: ["hover", "active"] })) {
    await Promise.all(nodeIds.map((nodeId) => cdp.send("CSS.forcePseudoState", { nodeId, forcedPseudoClasses })))
    const all = await measure()
    assert.equal(all.length, THEMES.length * UNDER.length * 4)
    assert.deepEqual(all.filter((m) => m.ratio < 4.5).map((m) => `${m.what}, ${state}: ${m.ratio.toFixed(2)}:1`), [])
    assert.ok(all.every((m) => m.alpha < 1), "something shows through")
    fills[state] = await page.evaluate(() => getComputedStyle(document.querySelector(".btn-glass")).backgroundColor)
  }
  assert.equal(new Set(Object.values(fills)).size, 3, "hover and press each change the fill")
  await Promise.all(nodeIds.map((nodeId) => cdp.send("CSS.forcePseudoState", { nodeId, forcedPseudoClasses: [] })))
})

test("glass is opaque with prefers-reduced-transparency", { skip }, async () => {
  await cdp.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-transparency", value: "reduce" }] })
  const all = await measure()
  await cdp.send("Emulation.setEmulatedMedia", { features: [] })
  assert.deepEqual(all.filter((m) => m.alpha !== 1).map((m) => m.what), [])
})

test("bg-grid and bg-dots keep the background color under them", { skip }, async () => {
  const seen = await page.evaluate(() => [...document.querySelectorAll("[data-pattern]")].map((el) => { const cs = getComputedStyle(el); return [el.dataset.pattern, cs.backgroundColor, cs.backgroundImage !== "none"] }))
  for (let i = 0; i < seen.length; i += 3) {
    const [grid, dots, none] = seen.slice(i, i + 3)
    assert.ok(grid[2] && dots[2] && !none[2])
    assert.equal(grid[1], none[1])
    assert.equal(dots[1], none[1])
  }
})

test("focus-ring is the ring of a button, and not shown on a click", { skip }, async () => {
  const ring = (id) => page.evaluate((i) => { const cs = getComputedStyle(document.getElementById(i)); return [cs.outlineStyle, cs.outlineWidth, cs.outlineColor, cs.outlineOffset].join(" ") }, id)
  const rest = await ring("own")
  assert.match(rest, /^none/)
  await page.click("#own")
  assert.equal(await ring("own"), rest)
  await page.focus("#btn")
  await page.keyboard.press("Shift+Tab")
  await page.keyboard.press("Tab")
  const btn = await ring("btn")
  await page.keyboard.press("Tab")
  assert.match(btn, /^solid 2px/)
  assert.equal(await ring("own"), btn)
})
