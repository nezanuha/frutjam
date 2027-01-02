/**
 * The form system, in three browser engines: fields and their errors, input
 * groups, the dropzone, one-time codes and the calendar.
 *
 *  - A control in a field fills it; a width utility on the control wins.
 *  - Before the visitor has touched a control its error is hidden and it
 *    looks valid, also when it is required and empty.
 *  - Once the browser finds it invalid, after it is left or the form is
 *    submitted, it renders exactly as with aria-invalid="true", and the error
 *    shows. Both go away when the value is right.
 *  - aria-invalid="true" shows the error without any of that, for a form that
 *    a server checked.
 *  - Outside a field nothing changes on :user-invalid.
 *
 * FORMS_ENGINES=chromium (comma-separated) limits a run to some engines.
 */
import { test, after } from "node:test"
import assert from "node:assert/strict"
import { existsSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { ROOT, COLOR_JS } from "./lib/chrome.mjs"
import { launchEngine } from "./lib/pointer.mjs"
import { compile } from "./lib/visual.mjs"

const PLUGIN = join(ROOT, "dist", "plugin.js")
const ENGINES = (process.env.FORMS_ENGINES ?? "chromium,firefox,webkit").split(",")
let pw = null
try { pw = await import("playwright") } catch {}
const skip = !pw ? "no Playwright" : !existsSync(PLUGIN) ? "run npm run build first" : false

const browsers = new Map()
after(() => Promise.all([...browsers.values()].map((b) => b?.close())))

/** Runs fn in each engine, on a page with this markup. */
function inEngines(name, html, fn) {
  for (const engine of ENGINES) {
    test(`${name} (${engine})`, { skip, timeout: 120000 }, async (t) => {
      if (!browsers.has(engine)) browsers.set(engine, await launchEngine(pw, engine))
      if (!browsers.get(engine)) return process.env.TEST_FULL ? assert.fail(`${engine} does not start`) : t.skip(`${engine} is not installed`)
      const css = await compile(PLUGIN, [{ cls: "", html }])
      const context = await browsers.get(engine).newContext({ viewport: { width: 600, height: 800 } })
      const page = await context.newPage()
      try {
        await page.setContent(`<!doctype html><html data-theme="light"><style>${css}</style><style>*, ::before, ::after { transition: none !important; animation: none !important }</style><body class="bg-base p-4">${html}</body></html>`)
        await fn(page, engine)
      } finally { await context.close() }
    })
  }
}

/** The parts of a control's look that say "invalid". */
const look = (page, selector) => page.$eval(selector, (el) => {
  const s = getComputedStyle(el)
  return [s.borderTopColor, s.backgroundColor, s.color, s.boxShadow, s.getPropertyValue("--color-ring")].join(" | ")
})
const shown = (page, selector) => page.$eval(selector, (el) => getComputedStyle(el).display !== "none")

const control = {
  input: (a) => `<input class="input" type="text" ${a}>`,
  select: (a) => `<select class="select" ${a}><option value="">Pick one</option><option value="a">A</option></select>`,
  textarea: (a) => `<textarea class="textarea" ${a}></textarea>`,
  checkbox: (a) => `<input class="checkbox" type="checkbox" ${a}>`,
  radio: (a) => `<input class="radio" type="radio" ${a}>`,
  toggle: (a) => `<input class="toggle" type="checkbox" ${a}>`,
}
const wrapped = (a) => `<label class="input"><span>@</span><input type="text" ${a}></label>`
const FIELDS = `<form id="form" onsubmit="return false">${Object.entries(control).map(([k, html]) => `
  <div class="field" id="f-${k}">${html(`id="${k}" name="${k}" required`)}<p class="field-error" id="e-${k}">Wrong</p></div>
  ${html(`id="aria-${k}" name="aria-${k}" aria-invalid="true"`)}`).join("")}
  <div class="field" id="f-wrap">${wrapped('id="wrap" required')}<p class="field-error" id="e-wrap">Wrong</p></div>
  ${wrapped('id="aria-wrap" aria-invalid="true"')}
  <button id="send">Send</button></form>
  <form id="bare" onsubmit="return false"><input class="input" id="outside" required><button id="send-bare">Send</button></form>
  <div class="field"><input class="input" aria-invalid="true"><p class="field-error" id="e-server">From the server</p></div>
  <p class="field-error" id="e-alone">On its own</p>
  <div class="field"><input class="input w-24" id="narrow"></div>`

inEngines("a field shows an error once the browser or ARIA says so", FIELDS, async (page) => {
  const kinds = [...Object.keys(control), "wrap"]
  const el = (k) => (k === "wrap" ? "label:has(#wrap)" : `#${k}`)
  const aria = (k) => (k === "wrap" ? "label:has(#aria-wrap)" : `#aria-${k}`)
  const bare = await look(page, "#outside")

  for (const k of kinds) {
    assert.equal(await shown(page, `#e-${k}`), false, `${k}: no error before it is touched`)
    assert.notEqual(await look(page, el(k)), await look(page, aria(k)), `${k}: does not look invalid before it is touched`)
  }
  assert.equal(await shown(page, "#e-server"), true, "aria-invalid shows the error")
  assert.equal(await shown(page, "#e-alone"), true, "an error outside a field is always visible")

  await page.click("#send")
  await page.evaluate(() => document.activeElement.blur())
  for (const k of kinds) {
    assert.equal(await shown(page, `#e-${k}`), true, `${k}: the error shows after a submit`)
    assert.equal(await look(page, el(k)), await look(page, aria(k)), `${k}: renders as aria-invalid`)
  }

  await page.fill("#input", "text")
  await page.check("#checkbox")
  await page.selectOption("#select", "a")
  await page.evaluate(() => document.activeElement.blur())
  for (const k of ["input", "checkbox", "select"]) assert.equal(await shown(page, `#e-${k}`), false, `${k}: the error goes when the value is right`)

  await page.click("#send-bare")
  await page.evaluate(() => document.activeElement.blur())
  assert.equal(await look(page, "#outside"), bare, "outside a field nothing changes")
})

inEngines("a control fills its field, and a fieldset can shrink", `${FIELDS}
  <fieldset class="fieldset w-40" id="set"><legend class="fieldset-legend">A name</legend><div class="field"><input class="input" id="in-set"></div></fieldset>
  <div class="field field-horizontal"><input type="checkbox" class="checkbox" id="c"><div class="field-content"><label class="field-label" id="l">Text</label><p class="field-description">More</p></div></div>`, async (page) => {
  const box = (s) => page.$eval(s, (e) => { const { x, y, width, height } = e.getBoundingClientRect(); return { x, y, width, height } })
  for (const k of ["input", "select", "textarea"]) assert.equal((await box(`#${k}`)).width, (await box(`#f-${k}`)).width, k)
  assert.equal((await box("label:has(#wrap)")).width, (await box("#f-wrap")).width, "wrapper")
  assert.equal((await box("#narrow")).width, 96, "w-24 wins")
  assert.equal((await box("#in-set")).width, 160, "the fieldset is as narrow as it is told")
  const c = await box("#c"), l = await box("#l")
  assert.ok(Math.abs(c.y + c.height / 2 - (l.y + l.height / 2)) <= 1, `the checkbox is centered on the first line: ${JSON.stringify([c, l])}`)
  assert.ok(l.x > c.x + c.width)
})

const GROUP = ["ltr", "rtl"].map((dir) => `<div dir="${dir}">
  <div class="input w-80" id="g-${dir}"><select class="input-addon" id="s-${dir}"><option>+49</option></select><input id="i-${dir}"><button type="button" class="input-addon" id="b-${dir}">Copy</button></div>
  <label class="input input-pill input-xl w-80" id="p-${dir}"><span class="input-addon" id="a-${dir}">https://</span><input></label></div>`).join("")

inEngines("an input add-on fills its end of the field, in both directions", GROUP, async (page) => {
  const rect = (s) => page.$eval(s, (e) => { const r = e.getBoundingClientRect(); return { left: r.left, right: r.right, top: r.top, bottom: r.bottom } })
  const near = (a, b, what) => assert.ok(Math.abs(a - b) < 0.6, `${what}: ${a} and ${b}`)
  for (const dir of ["ltr", "rtl"]) {
    const [start, end] = dir === "ltr" ? ["left", "right"] : ["right", "left"]
    const s = dir === "ltr" ? 1 : -1
    const g = await rect(`#g-${dir}`), sel = await rect(`#s-${dir}`), btn = await rect(`#b-${dir}`), i = await rect(`#i-${dir}`)
    near(sel[start], g[start] + s, `${dir}: the select touches the start edge`)
    near(btn[end], g[end] - s, `${dir}: the button touches the end edge`)
    near(sel.top, g.top + 1, `${dir}: full height`)
    near(sel.bottom, g.bottom - 1, `${dir}: full height`)
    assert.ok((i[start] - sel[end]) * s >= 0 && (btn[start] - i[end]) * s >= 0, `${dir}: nothing overlaps`)
    near((await rect(`#a-${dir}`))[start], (await rect(`#p-${dir}`))[start] + s, `${dir}: pill`)
  }
  const ring = (s) => page.$eval(s, (e) => getComputedStyle(e).outlineStyle)
  await page.focus("#i-ltr")
  assert.equal(await ring("#g-ltr"), "solid", "the field has the ring of its input")
  await page.keyboard.press("Tab")
  if (await page.evaluate(() => document.activeElement.id === "b-ltr")) {
    assert.equal(await ring("#b-ltr"), "solid", "the button has its own ring")
    assert.notEqual(await ring("#g-ltr"), "solid", "and the field none")
  }
})

/*
 * WebKit gives the focus of a date or time input to its first segment, which
 * is inside the input's own shadow tree: the input matches :focus-within, and
 * not :focus-visible. That is Safari on a Mac, and WebKit on Linux. On Windows
 * its build has plain text fields instead, so an element with a shadow tree of
 * its own stands in for one, in every engine.
 */
const DATES = ["date", "time", "datetime-local", "month", "week"]
inEngines("a date or time input has the focus ring, also when the browser focuses a part inside it", `<button id="start">Start</button>${DATES.map((type) => `
  <input type="${type}" class="input" id="${type}"><label class="input" id="w-${type}"><input type="${type}" id="in-${type}"></label>
  <div type="${type}" class="input" id="host-${type}"></div>`).join("")}<div class="input" id="host-other"></div>`, async (page) => {
  await page.evaluate(() => {
    for (const host of document.querySelectorAll("[id^=host-]")) host.attachShadow({ mode: "open" }).innerHTML = '<input value="01" style="all: unset; width: 3em">'
  })
  const ring = (id) => page.$eval(`#${id}`, (e) => { const s = getComputedStyle(e); return `${s.outlineStyle} ${s.outlineWidth} ${s.outlineColor}` })
  const active = () => page.evaluate(() => document.activeElement.id)
  await page.focus("#date")
  const want = await ring("date")
  assert.match(want, /^solid 2px/)
  await page.evaluate(() => document.activeElement.blur())
  for (const type of DATES) {
    for (const [target, drawn] of [[type, type], [`in-${type}`, `w-${type}`], [`host-${type}`, `host-${type}`]]) {
      assert.match(await ring(drawn), /^none/, `${drawn}: no ring at rest`)
      const { x, y, height } = await page.locator(`#${target}`).boundingBox()
      const how = {
        "by script": () => page.evaluate((id) => { const e = document.getElementById(id); (e.shadowRoot?.querySelector("input") ?? e).focus() }, target),
        "by mouse": () => page.mouse.click(x + 18, y + height / 2),
      }
      for (const [name, focus] of Object.entries(how)) {
        await focus()
        assert.equal(await active(), target, `${target} takes the focus ${name}`)
        assert.equal(await ring(drawn), want, `${drawn}: the ring, focused ${name}`)
        if (drawn !== target) assert.match(await ring(target), /^none/, `${target}: the wrapper has the ring, not the input in it`)
        await page.keyboard.press("Escape")
        await page.evaluate(() => document.activeElement.blur())
      }
    }
  }
  await page.evaluate(() => document.querySelector("#host-other").shadowRoot.querySelector("input").focus())
  assert.match(await ring("host-other"), /^none/, "only these types: another element answers for its own focus")
})

inEngines("the arrow of a select is at its end, clear of the text", `${["ltr", "rtl"].map((dir) => `<div dir="${dir}"><select class="select" data-d="${dir}"><option>One</option></select><div class="input"><select class="input-addon" data-d="${dir}"><option>One</option></select><input></div></div>`).join("")}`, async (page) => {
  const all = await page.$$eval("select", (els) => els.map((e) => { const s = getComputedStyle(e); return { dir: e.dataset.d, x: s.backgroundPositionX, left: parseFloat(s.paddingLeft), right: parseFloat(s.paddingRight), icon: parseFloat(s.backgroundSize) } }))
  for (const s of all) {
    const rtl = s.dir === "rtl"
    // At the left edge: an offset in px. At the right: 100% less an offset.
    assert.equal(/^(left )?[\d.]+px$/.test(s.x), rtl, `${s.dir}: ${s.x}`)
    const offset = Number(s.x.match(/([\d.]+)px/)[1])
    assert.ok((rtl ? s.left : s.right) >= offset + s.icon, `${s.dir}: the padding leaves room: ${JSON.stringify(s)}`)
  }
})

const ZONE = (a = "") => `<label class="dropzone w-80"><svg viewBox="0 0 24 24"></svg><span class="dropzone-title">Choose a file</span><span class="dropzone-description">PNG, up to 5 MB</span><input type="file" class="dropzone-input" ${a}></label>`

inEngines("a dropzone is the browser's file input, over the whole box", `<form id="form" onsubmit="return false"><div class="field">${ZONE('id="file" required')}<p class="field-error" id="err">Add a file</p></div><button id="send">Send</button></form>${ZONE('id="bad" aria-invalid="true"')}${ZONE('id="off" disabled')}`, async (page, engine) => {
  const box = await page.$eval(".dropzone", (e) => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height } })
  for (const [x, y] of [[6, 6], [box.w - 6, 6], [box.w / 2, box.h / 2], [6, box.h - 6], [box.w - 6, box.h - 6]]) {
    assert.equal(await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.id, [box.x + x, box.y + y]), "file", `the input is at ${x}, ${y}`)
  }
  assert.ok(await page.evaluate(() => !document.elementFromPoint(300, document.querySelector(".dropzone").getBoundingClientRect().bottom + 2)?.matches("input")), "and nowhere else")

  const zone = (id) => `.dropzone:has(#${id})`
  const edge = (id) => page.$eval(zone(id), (e) => getComputedStyle(e).borderTopColor)
  const red = await edge("bad")
  assert.notEqual(await edge("file"), red)
  await page.click("#send")
  assert.equal(await edge("file"), red, "red after a submit without a file")
  assert.equal(await shown(page, "#err"), true)
  await page.focus("#file")
  if (engine !== "webkit") await page.keyboard.press("Shift+Tab").then(() => page.keyboard.press("Tab"))
  assert.equal(await page.$eval(zone("file"), (e) => getComputedStyle(e).outlineStyle), "solid", "the box shows the focus")

  const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.mouse.click(box.x + 6, box.y + 6)])
  await chooser.setFiles({ name: "photo.png", mimeType: "image/png", buffer: Buffer.from("x") })
  assert.equal(await page.$eval("#file", (e) => e.files[0].name), "photo.png")
  assert.equal(await shown(page, "#err"), false, "the error goes with a file")

  // A real drop needs the DevTools protocol.
  if (engine !== "chromium") return
  const cdp = await page.context().newCDPSession(page)
  const data = { items: [], files: [join(ROOT, "package.json")], dragOperationsMask: 1 }
  for (const type of ["dragEnter", "dragOver", "drop"]) await cdp.send("Input.dispatchDragEvent", { type, x: box.x + 10, y: box.y + 10, data })
  await page.waitForFunction(() => document.querySelector("#file").files[0]?.name === "package.json", null, { timeout: 5000 })
})

inEngines("a one-time code puts each character in its cell, and never scrolls", ["xs", "md", "2xl"].map((s) => `<label class="input input-otp input-${s}" id="w-${s}"><input id="o-${s}" maxlength="6"></label>`).join("") + '<div dir="rtl"><label class="input input-otp [--otp-length:4]" id="w-rtl"><input id="o-rtl" maxlength="4"></label></div>', async (page) => {
  for (const [s, n] of [["xs", 6], ["md", 6], ["2xl", 6], ["rtl", 4]]) {
    await page.click(`#o-${s}`)
    await page.keyboard.type("407193".slice(0, n))
    const m = await page.$eval(`#o-${s}`, (e) => {
      const w = e.parentElement, r = w.getBoundingClientRect(), c = getComputedStyle(e), ctx = document.createElement("canvas").getContext("2d")
      ctx.font = `${c.fontWeight} ${c.fontSize} ${c.fontFamily}`
      return { width: r.width - 2, height: r.height, scroll: e.scrollLeft, pad: parseFloat(c.paddingLeft), step: ctx.measureText("0").width + parseFloat(c.letterSpacing), char: ctx.measureText("0").width, x: e.getBoundingClientRect().x - r.x }
    })
    const cell = m.width / n
    assert.ok(Math.abs(cell - m.height) < 0.6, `${s}: the cells are square: ${JSON.stringify(m)}`)
    assert.equal(m.scroll, 0, `${s}: does not scroll when it is full`)
    assert.ok(Math.abs(m.step - cell) < 0.35, `${s}: one character per cell: ${JSON.stringify(m)}`)
    assert.ok(Math.abs(m.pad + m.char / 2 - cell / 2) < 0.6, `${s}: in the middle of it: ${JSON.stringify(m)}`)
  }
})

const CAL = ["light", "dark", "snowberry", "darkberry"].map((theme) => `<div data-theme="${theme}" class="bg-base text-on-base p-4" id="${theme}">
  <calendar-date class="calendar" value="2027-01-14" today="2027-01-20" min="2027-01-05" show-outside-days><svg slot="previous" aria-label="Previous"></svg><svg slot="next" aria-label="Next"></svg><calendar-month></calendar-month></calendar-date>
  <calendar-range class="calendar" value="2027-01-12/2027-01-21" today="2027-01-01"><calendar-month></calendar-month></calendar-range></div>`).join("")

inEngines("the calendar: text, the selected days, the size of a day and the focus ring, in every theme", CAL, async (page) => {
  await page.addScriptTag({ type: "module", content: readFileSync(join(ROOT, "node_modules", "cally", "dist", "cally.js"), "utf8") })
  await page.waitForFunction(() => [...document.querySelectorAll("calendar-month")].every((m) => m.shadowRoot?.querySelector("td button")))
  const measured = await page.evaluate(`(() => { ${COLOR_JS}
    const out = []
    for (const root of document.querySelectorAll("[data-theme]:not(html)")) {
      const page = parse(getComputedStyle(root).backgroundColor)
      for (const month of root.querySelectorAll("calendar-month")) for (const el of month.shadowRoot.querySelectorAll("td button, th, [part~=heading]")) {
        const s = getComputedStyle(el), fill = over(parse(s.backgroundColor), page), r = el.getBoundingClientRect()
        out.push({ theme: root.id, what: month.parentElement.localName + " " + el.textContent.trim() + " [" + el.getAttribute("part").trim() + "]", part: el.getAttribute("part"), day: el.matches("button"), off: el.getAttribute("aria-disabled") === "true" || el.disabled, fill: s.backgroundColor, ratio: ratio(over(parse(s.color), fill), fill), w: r.width, h: r.height })
      }
    }
    return out })()`)
  assert.ok(measured.length > 4 * 70, `measured ${measured.length}`)
  assert.deepEqual(measured.filter((m) => !m.off && m.ratio < 4.5).map((m) => `${m.theme} ${m.what}: ${m.ratio.toFixed(2)}:1`), [])
  assert.deepEqual(measured.filter((m) => m.day && (m.w < 35.5 || m.h < 35.5)).map((m) => `${m.theme} ${m.what}: ${m.w}x${m.h}`), [])
  const fills = (theme, test) => new Set(measured.filter((m) => m.theme === theme && m.day && test(m.part)).map((m) => m.fill))
  for (const theme of ["light", "dark", "snowberry", "darkberry"]) {
    const ends = fills(theme, (p) => /range-(start|end)/.test(p) || (/\bselected\b/.test(p) && !/range/.test(p)))
    const inner = fills(theme, (p) => /range-inner/.test(p))
    assert.equal(ends.size, 1, `${theme}: a selected day and both ends of a range look alike: ${[...ends]}`)
    assert.equal(inner.size, 1, `${theme}: the days between them too`)
    assert.notDeepEqual([...ends], [...inner])
  }
  // The keyboard: the next day has the ring, and is not filled until it is chosen.
  const focused = () => page.evaluate(() => { const b = document.querySelector("#light calendar-month").shadowRoot.activeElement, s = getComputedStyle(b); return { text: b.textContent.trim(), outline: s.outlineStyle, fill: s.backgroundColor, pressed: b.getAttribute("aria-pressed") } })
  await page.evaluate(() => document.querySelector("#light calendar-month").shadowRoot.querySelector("button[tabindex='0']").focus())
  await page.keyboard.press("ArrowRight")
  const day = await focused()
  assert.equal(day.text, "15")
  assert.equal(day.outline, "solid", "the focused day has a ring")
  assert.match(day.fill, /transparent|(,|\/) ?0\)$/, "and no fill")
  await page.keyboard.press("Enter")
  assert.equal(await page.evaluate(() => document.querySelector("#light calendar-date").value), "2027-01-15")
  assert.ok((await focused()).fill !== day.fill, "a chosen day is filled, also while it has the focus")
})
