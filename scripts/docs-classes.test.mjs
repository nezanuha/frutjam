/**
 * Every Frutjam class the docs use exists in the build.
 *
 * Collects the class names the documentation site uses (docs/src: every page
 * in every language, the blog, and the site's own components): class and
 * className attributes, the class column of <DocTable> tables, and names in
 * backticks in Markdown prose. Of those, it keeps the ones that belong to
 * Frutjam: a component or utility name (btn-*, card-*, heading-*, para-*,
 * wrapper-* …) or a Tailwind color utility on one of Frutjam's colors
 * (text-primary, bg-base-200, text-body …). Then it compiles all of them
 * through frutjam/postcss and Tailwind, and fails on every one that produced
 * no rule: a class a reader copies from the docs and that does nothing.
 *
 * A placeholder in backticks (`btn-{color}`, `heading-{number}`) is checked
 * through a sample value, so a documented pattern has to work too.
 */
import { test } from "node:test"
import assert from "node:assert/strict"
import postcss from "postcss"
import tailwindcss from "@tailwindcss/postcss"
import { readFileSync, readdirSync } from "node:fs"
import { join, relative, sep } from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"

const ROOT = fileURLToPath(new URL("..", import.meta.url))
const DOCS = join(ROOT, "docs", "src")

const walk = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap(e =>
  e.isDirectory() ? (e.name === "node_modules" ? [] : walk(join(dir, e.name))) : [join(dir, e.name)])

// Class families: component folders (button is btn), utility files, and the
// class names some components use besides their folder name.
const components = readdirSync(join(ROOT, "src", "components"))
const FAMILIES = [
  ...components.map(n => n === "button" ? "btn" : n),
  "rate", "tab", "step", "stats", "heading", "para", "wrapper", "prose-frutjam",
]
const COLORS = ["base", "on-base", "neutral", "on-neutral", "primary", "on-primary", "secondary", "on-secondary",
  "accent", "on-accent", "info", "on-info", "success", "on-success", "warning", "on-warning", "error", "on-error", "body"]
const familyRe = new RegExp(`^(${FAMILIES.join("|")})(-[a-z0-9-]+)?$`)
const colorRe = new RegExp(`^(text|bg|border|ring|fill|stroke|outline|divide|accent|caret|decoration|from|via|to)-(${COLORS.join("|")})(-[a-z0-9]+)?(\\/\\d+)?$`)
const isFrutjam = (cls) => familyRe.test(cls) || colorRe.test(cls)

// A sample for each placeholder the docs write in braces.
const SAMPLE = { color: "primary", size: "sm", style: "outline", number: "28", n: "28", value: "28", px: "28" }
const expand = (token) => token.replace(/\{(\w+)\}/g, (m, k) => SAMPLE[k.toLowerCase()] ?? m)

function tokensOf(file, text) {
  const lists = []
  for (const m of text.matchAll(/\bclass(?:Name)?="([^"]+)"/g)) lists.push(m[1])
  if (/\.mdx?$/.test(file)) {
    // the class column of reference tables
    for (const block of text.matchAll(/<DocTable[^>]*>([\s\S]*?)<\/DocTable>/g)) {
      for (const row of block[1].split("\n")) {
        const cell = /^\|\s*([^|]+?)\s*\|/.exec(row)
        if (cell && !/^-+$|^Class$/i.test(cell[1])) lists.push(cell[1].replace(/`/g, ""))
      }
    }
    // names in backticks, outside fenced code
    const prose = text.replace(/```[\s\S]*?```/g, "")
    for (const m of prose.matchAll(/`([a-z][\w-]*(?:\{\w+\}[\w-]*)*)`/g)) lists.push(m[1])
  }
  const out = []
  for (const list of lists) for (const raw of list.split(/\s+/)) {
    if (!raw || raw.includes("{") && !/\{\w+\}/.test(raw)) continue
    const cls = expand(raw.replace(/^([\w-]+:)+/, "").replace(/!$/, "").replace(/^!/, ""))
    if (/^[a-z][\w/-]*$/.test(cls) && isFrutjam(cls)) out.push({ cls, raw })
  }
  return out
}

// Classes that are not Frutjam's, quoted on purpose, by file.
const NOT_FRUTJAM = {
  // the daisyUI markup this post compares Frutjam's against
  "docs/src/content/blog/daisyui-css-only-alternative-tailwind-components.md": ["modal-box", "modal-action"],
}

const escapeClass = (cls) => cls.replace(/[^\w-]/g, ch => "\\" + ch)

// 2.x names the 3.0 codemod rewrites (packages/migrate/rename-map.json). Until
// `frutjam migrate` has run over the docs, they are reported, not failed.
// TODO(3.0): remove once the docs are migrated.
const { expandMap } = await import(pathToFileURL(join(ROOT, "packages", "migrate", "map.js")).href)
const PENDING = new Set(expandMap().filter(e => e.type !== "css-variable" && e.action !== "internal").map(e => e.old))

test("the docs use only Frutjam classes that the build defines", async () => {
  const files = walk(DOCS).filter(f => /\.(mdx|md|astro)$/.test(f))
  const uses = new Map()   // class → files
  for (const file of files) {
    const path = relative(ROOT, file).split(sep).join("/")
    for (const { cls } of tokensOf(file, readFileSync(file, "utf8"))) {
      if (NOT_FRUTJAM[path]?.includes(cls)) continue
      if (!uses.has(cls)) uses.set(cls, new Set())
      uses.get(cls).add(path)
    }
  }
  assert.ok(uses.size > 300, `found ${uses.size} Frutjam classes in the docs`)

  const { default: frutjam } = await import(pathToFileURL(join(ROOT, "index.js")).href)
  const css = (await postcss([frutjam({ logs: false }), tailwindcss({ base: ROOT, optimize: false })])
    .process(`@import "tailwindcss" source(none);\n@source inline("${[...uses.keys()].join(" ")}");\n`, { from: join(ROOT, "docs-classes.css") })).css
  const selectors = new Set()
  postcss.parse(css).walkRules(rule => {
    for (const m of rule.selector.matchAll(/\.((?:\\.|[\w-])+)/g)) selectors.add(m[1])
  })

  const pending = [...uses.keys()].filter(cls => PENDING.has(cls) && !selectors.has(escapeClass(cls)))
  if (pending.length) console.log(`# ${pending.length} 2.x names in the docs, pending frutjam migrate: ${pending.sort().join(" ")}`)
  const missing = [...uses].filter(([cls]) => !selectors.has(escapeClass(cls)) && !PENDING.has(cls))
    .map(([cls, where]) => {
      const list = [...where]
      return `${cls}  (${list.length} file${list.length > 1 ? "s" : ""}: ${list.slice(0, 3).join(", ")}${list.length > 3 ? ", …" : ""})`
    })
    .sort()
  assert.deepEqual(missing, [], `classes used in the docs that the build does not define:\n  ${missing.join("\n  ")}`)
})
