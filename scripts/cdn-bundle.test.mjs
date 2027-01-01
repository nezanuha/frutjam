/**
 * dist/frutjam.min.css comes from the library alone.
 *
 * Until 4.0.0-beta.3 Tailwind also read every other file of the repository
 * while building it, so each edit of a docs page changed the published file,
 * and it carried one-off values of the docs site. Its utilities are the ones
 * in src/cdn-utilities.txt now.
 */
import { test } from "node:test"
import assert from "node:assert/strict"
import { spawn } from "node:child_process"
import { copyFileSync, cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, unlinkSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { ROOT } from "./lib/chrome.mjs"

const PAGE = "docs/src/content/docs/en/components/button.mdx"
const LIST = readFileSync(join(ROOT, "src/cdn-utilities.txt"), "utf8").trim().split(/\s+/)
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

test("frutjam.min.css has every utility of its list, and no one-off values", () => {
  const css = readFileSync(join(ROOT, "dist/frutjam.min.css"), "utf8")
  assert.deepEqual(LIST.filter((name) => !has(css, name)), [])
  assert.deepEqual(LIST.filter((name) => /[[\]!]/.test(name)), [], "arbitrary values belong to a project, not to the bundle")
  assert.equal(new Set(LIST).size, LIST.length, "a name is listed twice")
})
