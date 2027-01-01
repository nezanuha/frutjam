/**
 * What npm installs works: the package is packed as `npm publish` would, and
 * both builds run from the packed copy.
 *
 * Every other test runs on the repository, where all files are there. From
 * 2.0.0 to 2.5.2 the package had no src/, which index.js read, so
 * frutjam/postcss stopped with ENOENT in every installed copy and no test saw
 * it. The packed copy reads dist/source.json instead, so this also compares
 * what the two make of the whole library.
 */
import { test } from "node:test"
import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync } from "node:fs"
import { join } from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"
import postcss from "postcss"
import tailwindcss from "@tailwindcss/postcss"
import { candidates, diffBuilds } from "./lib/parity.mjs"

const ROOT = fileURLToPath(new URL("..", import.meta.url))

const run = (command, cwd) => {
  const r = spawnSync(command, { cwd, shell: true, encoding: "utf8" })
  assert.equal(r.status, 0, `${command}\n${r.stderr}`)
}

test("the packed package compiles the library through both builds, as the repository does", { timeout: 120000 }, async () => {
  // inside node_modules, so the copy finds postcss as an installed one would
  const cache = join(ROOT, "node_modules", ".cache")
  mkdirSync(cache, { recursive: true })
  const dir = mkdtempSync(join(cache, "frutjam-pack-"))
  try {
    run(`npm pack --ignore-scripts --pack-destination "${dir}"`, ROOT)
    run(`tar -xzf ${readdirSync(dir).find((f) => f.endsWith(".tgz"))}`, dir)
    const packed = join(dir, "package")
    assert.ok(!existsSync(join(packed, "src")), "the package has no src/, so the copy cannot be reading it")
    const list = candidates(ROOT).join(" ")
    const compile = async (name, before = []) => (await postcss([...before, tailwindcss({ base: ROOT, optimize: false })]).process(
      `@import "tailwindcss" source(none);\n@source inline("${list}");\n@plugin "${name}" { logs: false; }`, { from: join(ROOT, "package-test.css") })).css
    const load = async (root) => (await import(pathToFileURL(join(root, "index.js")).href)).default

    const installed = await compile("frutjam", [(await load(packed))()])
    assert.match(installed, /\.btn \{/)
    const d = diffBuilds(await compile("frutjam", [(await load(ROOT))()]), installed)
    assert.deepEqual([...d.missing, ...d.extra, ...d.layers, ...d.decls], [], "frutjam/postcss: packed and repository differ")

    assert.match(await compile(pathToFileURL(join(packed, "dist/plugin.js")).href), /\.btn \{/)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})
