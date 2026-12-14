/**
 * Frutjam never takes a name Tailwind already uses.
 *
 * 2.x shipped three: text-base (Tailwind's 1rem font size became a color),
 * neutral-{50…950} (Tailwind's gray palette, repainted at runtime because
 * Frutjam set --color-neutral-* in @layer base) and mask-circle (Tailwind's
 * radial mask shape). Each check below would have caught one of them:
 *
 *   - every @utility Frutjam defines compiles to nothing in plain Tailwind;
 *   - every utility Frutjam's theme keys create compiles to nothing in plain
 *     Tailwind (a --color-base key makes text-base a color);
 *   - the built CSS sets none of Tailwind's theme variables;
 *   - and the themed grays, base-50…950, have every step Tailwind's palettes
 *     have, each darker-on-light than the last.
 *
 * Run: npm test   (after npm run build)
 */
import { test } from "node:test"
import assert from "node:assert/strict"
import postcss from "postcss"
import tailwindcss from "@tailwindcss/postcss"
import { readFileSync, readdirSync, existsSync } from "node:fs"
import { join } from "node:path"
import { fileURLToPath } from "node:url"
import { createRequire } from "node:module"

const ROOT = fileURLToPath(new URL("..", import.meta.url))
const SRC = join(ROOT, "src")
const DIST = join(ROOT, "dist")
const STEPS = ["50", "100", "200", "300", "400", "500", "600", "700", "800", "900", "950"]

const walk = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap(e =>
  e.isDirectory() ? walk(join(dir, e.name)) : e.name.endsWith(".css") ? [join(dir, e.name)] : [])

/** The class names plain Tailwind (no Frutjam) generates a rule for. */
async function tailwindMakes(names) {
  const css = (await postcss([tailwindcss({ base: ROOT, optimize: false })])
    .process(`@import "tailwindcss" source(none);\n@source inline("${names.join(" ")}");\n`, { from: join(ROOT, "clash.css") })).css
  const made = new Set()
  postcss.parse(css).walkRules(rule => {
    for (const m of rule.selector.matchAll(/\.((?:\\.|[\w-])+)/g)) made.add(m[1].replace(/\\/g, ""))
  })
  return names.filter(n => made.has(n))
}

// table: Frutjam's .table builds on Tailwind's display: table, on purpose.
const SHARED_ON_PURPOSE = new Set(["table"])

test("no Frutjam class is also a Tailwind utility", async () => {
  const names = new Set()
  for (const file of walk(SRC)) {
    for (const m of readFileSync(file, "utf8").matchAll(/@utility\s+([\w-]+)\s*\{/g)) names.add(m[1])
  }
  assert.ok(names.size > 500, `found ${names.size} @utility names`)
  const clashes = (await tailwindMakes([...names])).filter(n => !SHARED_ON_PURPOSE.has(n))
  assert.deepEqual(clashes, [], `Frutjam classes Tailwind also defines: ${clashes.join(", ")}`)
})

// Theme namespace → utilities it feeds (Tailwind 4.3).
const UTILITIES_OF = {
  "--color-": ["bg", "text", "border", "divide", "outline", "ring", "ring-offset", "shadow", "fill", "stroke", "from", "decoration", "caret", "accent", "placeholder"],
  "--text-color-": ["text"],
  "--background-color-": ["bg", "from", "via", "to"],
  "--border-color-": ["border", "divide"],
  "--divide-color-": ["divide"],
  "--outline-color-": ["outline"],
  "--ring-color-": ["ring", "inset-ring"],
  "--ring-offset-color-": ["ring-offset"],
  "--box-shadow-color-": ["shadow", "inset-shadow"],
  "--drop-shadow-color-": ["drop-shadow"],
  "--text-shadow-color-": ["text-shadow"],
  "--text-decoration-color-": ["decoration"],
  "--caret-color-": ["caret"],
  "--accent-color-": ["accent"],
  "--placeholder-color-": ["placeholder"],
  "--fill-": ["fill"],
  "--stroke-": ["stroke"],
  "--shadow-": ["shadow"],
  "--radius-": ["rounded", "rounded-s", "rounded-e", "rounded-t", "rounded-r", "rounded-b", "rounded-l", "rounded-ss", "rounded-se", "rounded-ee", "rounded-es", "rounded-tl", "rounded-tr", "rounded-br", "rounded-bl"],
}

function themeKeys() {
  const keys = []
  postcss.parse(readFileSync(join(SRC, "theme", "base.css"), "utf8")).walkAtRules("theme", node => {
    node.walkDecls(decl => keys.push(decl.prop))
  })
  return keys
}

test("no utility made from Frutjam's theme keys is also a Tailwind utility", async () => {
  const prefixes = Object.keys(UTILITIES_OF).sort((a, b) => b.length - a.length)
  const names = new Set()
  for (const prop of themeKeys()) {
    const prefix = prefixes.find(p => prop.startsWith(p))
    assert.ok(prefix, `theme/base.css: ${prop} is in no namespace this test knows`)
    for (const utility of UTILITIES_OF[prefix]) names.add(`${utility}-${prop.slice(prefix.length)}`)
  }
  assert.ok(names.has("bg-base") && !names.has("text-base"), "the bare base key is registered per utility, not for text")
  const clashes = await tailwindMakes([...names])
  assert.deepEqual(clashes, [], `theme utilities Tailwind already defines: ${clashes.join(", ")}`)
})

test("the built CSS sets none of Tailwind's theme variables", () => {
  const require = createRequire(join(ROOT, "package.json"))
  const tailwindTheme = readFileSync(require.resolve("tailwindcss/theme.css"), "utf8")
  const theirs = new Set([...tailwindTheme.matchAll(/(--[\w-]+)\s*:/g)].map(m => m[1]))
  const files = ["base.css", "themes/snowberry.css", "themes/darkberry.css", "frutjam.components.css", "plugin.js"]
  for (const file of files) {
    const path = join(DIST, file)
    if (!existsSync(path)) { assert.fail(`${file} is missing: run npm run build`) }
    const ours = new Set([...readFileSync(path, "utf8").matchAll(/["']?(--[\w-]+)["']?\s*:/g)].map(m => m[1]))
    const shared = [...ours].filter(v => theirs.has(v))
    assert.deepEqual(shared, [], `${file} sets Tailwind theme variables: ${shared.join(", ")}`)
  }
})

test("base-50…950 has every step, each further from base than the last", () => {
  const tokens = readFileSync(join(SRC, "base", "tokens.css"), "utf8")
  const share = {}
  for (const m of tokens.matchAll(/--color-base-(\d+):\s*color-mix\(in oklch, var\(--color-on-base\)\s+(\d+)%, var\(--color-base\)\s+(\d+)%\)/g)) {
    assert.equal(Number(m[2]) + Number(m[3]), 100, `base-${m[1]}: the shares add up to 100%`)
    share[m[1]] = Number(m[2])
  }
  assert.deepEqual(Object.keys(share).sort((a, b) => a - b), STEPS, "base-50…950 defines exactly Tailwind's steps")
  const values = STEPS.map(s => share[s])
  for (let i = 1; i < values.length; i++) {
    assert.ok(values[i] > values[i - 1], `base-${STEPS[i]} (${values[i]}% on-base) is further from base than base-${STEPS[i - 1]} (${values[i - 1]}%)`)
  }
  const registered = themeKeys().filter(k => /^--color-base-\d+$/.test(k)).map(k => k.slice("--color-base-".length))
  assert.deepEqual(registered, STEPS, "theme/base.css registers every base step, in order")
})
