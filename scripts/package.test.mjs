/**
 * What npm installs works: the package is packed as `npm publish` would, and
 * both builds compile a button from the packed copy.
 *
 * Every other test runs on the repository, where all files are there. From
 * April 2026 `src/` was missing from the package, which index.js reads, so
 * frutjam/postcss stopped with ENOENT in every installed copy and no test saw
 * it.
 */
import { test } from "node:test"
import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync } from "node:fs"
import { join } from "node:path"
import { pathToFileURL } from "node:url"
import postcss from "postcss"
import tailwindcss from "@tailwindcss/postcss"
import { ROOT } from "./lib/chrome.mjs"

const run = (command, cwd) => {
  const r = spawnSync(command, { cwd, shell: true, encoding: "utf8" })
  assert.equal(r.status, 0, `${command}\n${r.stderr}`)
}

test("the packed package compiles through both builds", { timeout: 120000 }, async (t) => {
  if (!existsSync(join(ROOT, "dist/plugin.js"))) return t.skip("no build: npm run build")
  // inside node_modules, so the copy finds postcss as an installed one would
  const cache = join(ROOT, "node_modules", ".cache")
  mkdirSync(cache, { recursive: true })
  const dir = mkdtempSync(join(cache, "frutjam-pack-"))
  try {
    run(`npm pack --ignore-scripts --pack-destination "${dir}"`, ROOT)
    run(`tar -xzf ${readdirSync(dir).find((f) => f.endsWith(".tgz"))}`, dir)
    const at = (file) => pathToFileURL(join(dir, "package", file)).href
    const { default: frutjam } = await import(at("index.js"))
    const compile = async (name, before = []) => (await postcss([...before, tailwindcss({ base: ROOT, optimize: false })]).process(
      `@import "tailwindcss" source(none);\n@source inline("btn dark:btn");\n@plugin "${name}" { logs: false; dark-themes: ocean; }`, { from: join(ROOT, "package-test.css") })).css
    for (const css of [await compile("frutjam", [frutjam()]), await compile(at("dist/plugin.js"))]) {
      assert.match(css, /\.btn \{/)
      assert.match(css, /\[data-theme="?ocean"?\]/)
    }
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})
