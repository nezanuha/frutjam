/**
 * dist/frutjam.min.css has every class of Frutjam, none of Tailwind's, and
 * comes from the library alone.
 *
 * Until 4.0.0-beta.3 Tailwind also read every other file of the repository
 * while building it, so each edit of a docs page changed the published file,
 * and it carried whichever of Tailwind's utilities those files used. A page
 * that wants Tailwind's loads its browser build next to this file, so the two
 * have to work together: the last test does that in Chrome.
 */
import { test } from "node:test"
import assert from "node:assert/strict"
import { spawn } from "node:child_process"
import { copyFileSync, cpSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, unlinkSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import postcss from "postcss"
import { ROOT, findChrome } from "./lib/chrome.mjs"
import { launchEngine } from "./lib/pointer.mjs"

let pw = null
try { pw = await import("playwright") } catch {}

const PAGE = "docs/src/content/docs/en/components/button.mdx"
const BUNDLE = join(ROOT, "dist/frutjam.min.css")
const has = (css, name) => css.includes(`.${name.replace(/[^\w-]/g, "\\$&")}`)

/** The bundle as the build script writes it, in a copy of the library whose button page is edited. */
async function build(edit, patch = (script) => script) {
  const dir = mkdtempSync(join(tmpdir(), "frutjam-cdn-"))
  const modules = join(dir, "node_modules")
  try {
    symlinkSync(join(ROOT, "node_modules"), modules, "junction")
    cpSync(join(ROOT, "src"), join(dir, "src"), { recursive: true })
    for (const file of ["index.js", "package.json"]) copyFileSync(join(ROOT, file), join(dir, file))
    mkdirSync(join(dir, "scripts"))
    writeFileSync(join(dir, "scripts/build-cdn.mjs"), patch(readFileSync(join(ROOT, "scripts/build-cdn.mjs"), "utf8")))
    mkdirSync(join(dir, PAGE, ".."), { recursive: true })
    writeFileSync(join(dir, PAGE), readFileSync(join(ROOT, PAGE), "utf8") + edit)
    const code = await new Promise((done, fail) => spawn(process.execPath, ["scripts/build-cdn.mjs"], { cwd: dir, stdio: ["ignore", "ignore", "inherit"] }).on("error", fail).on("close", done))
    assert.equal(code, 0, "the build script failed")
    return readFileSync(join(dir, "dist/frutjam.min.css"), "utf8")
  } finally {
    unlinkSync(modules) // the link only, before anything is removed through it
    rmSync(dir, { recursive: true, force: true })
  }
}

test("editing a docs page does not change frutjam.min.css", { timeout: 300000 }, async () => {
  const edit = '\n<p class="text-gray-700 mt-[13px] columns-3">An edit.</p>\n'
  const [as, edited, open] = await Promise.all([build(""), build(edit), build(edit, (script) => script.replaceAll(" source(none)", ""))])
  assert.ok(as === edited, "the bundle changed with the page")
  // The edit is one Tailwind would pick up, or the line above proves nothing.
  assert.ok(has(open, "mt-[13px]"), "the script without source(none) reads the page")
  assert.ok(!has(edited, "mt-[13px]"))
})

/** The class names a stylesheet has a rule for, and the ones Frutjam defines. */
const classes = (css) => {
  const out = new Set()
  postcss.parse(css).walkRules((rule) => { for (const m of rule.selector.matchAll(/\.((?:\\.|[\w-])+)/g)) out.add(m[1].replace(/\\/g, "")) })
  return out
}
const source = (dir = "src") => readdirSync(join(ROOT, dir), { withFileTypes: true }).map((e) =>
  e.isDirectory() ? source(`${dir}/${e.name}`) : e.name.endsWith(".css") ? readFileSync(join(ROOT, dir, e.name), "utf8") : "").join("\n")

test("frutjam.min.css has every class of Frutjam and none of Tailwind's", () => {
  const ours = new Set([...source().matchAll(/@utility\s+([\w-]+)\s*\{/g)].map((m) => m[1]))
  // Frutjam's names for one utility each, made by keys of its theme.
  const named = ["text-muted", "text-subtle", "bg-base", "bg-raised", "bg-sunken", ...["field", "box", "overlay"].map((n) => `rounded-${n}`), ...["raised", "floating", "overlay"].map((n) => `shadow-${n}`),
    ...["comment", "keyword", "string", "number", "function", "tag", "attribute", "punctuation"].map((n) => `text-code-${n}`)]
  for (const name of named) ours.add(name)
  const built = classes(readFileSync(BUNDLE, "utf8"))
  assert.ok(ours.size > 700, `the scan sees the library: ${ours.size} classes`)
  assert.deepEqual([...ours].filter((name) => !built.has(name)), [], "missing from the bundle")
  // A component's own rules name a few more, such as is-active inside a menu:
  // those are in the source as written, and Tailwind's never are.
  const written = classes(source().replace(/@utility\s+([\w-]+)\s*\{/g, ".$1 {"))
  assert.deepEqual([...built].filter((name) => !ours.has(name) && !written.has(name)), [], "not a class of Frutjam")
  for (const name of ["flex", "p-4", "hidden", "bg-primary", "rounded-2xl"]) assert.ok(!built.has(name), name)
})

test("Tailwind's browser build next to it: utilities win over a component", { skip: !pw || !findChrome() ? "no Chrome" : false }, async () => {
  const browser = await launchEngine(pw, "chromium")
  try {
    const page = await browser.newPage({ viewport: { width: 1000, height: 600 } })
    await page.setContent(`<!doctype html><html data-theme="light"><head><style>${readFileSync(BUNDLE, "utf8")}</style></head>
      <body><div class="card p-10 md:mt-8 hover:btn">A card</div><button class="btn btn-primary">A button</button></body></html>`)
    const read = () => page.evaluate(() => {
      const [card, btn] = [".card", "button"].map((s) => getComputedStyle(document.querySelector(s)))
      return { padding: card.paddingLeft, margin: card.marginTop, radius: card.borderRadius, button: [btn.backgroundColor, btn.paddingLeft, btn.borderRadius, btn.height].join() }
    })
    const alone = await read()
    assert.notEqual(alone.padding, "40px", "p-10 is not Frutjam's")
    await page.addScriptTag({ path: join(ROOT, "node_modules/@tailwindcss/browser/dist/index.global.js") })
    await page.waitForFunction(() => getComputedStyle(document.querySelector(".card")).paddingLeft === "40px", null, { timeout: 10000 })
    assert.deepEqual(await read(), { ...alone, padding: "40px", margin: "32px" }, "nothing else changed")
  } finally {
    await browser?.close()
  }
})
