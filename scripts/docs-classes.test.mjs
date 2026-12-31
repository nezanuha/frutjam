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
 *
 * A 2.x name that 4.0 renamed (packages/migrate/rename-map.json) fails like
 * any other in English pages, the blog and the site's components. A translated
 * page may keep one until it is translated again: in its prose, or in code
 * when the page no longer lines up with English, so npm run i18n:sync cannot
 * copy the code over. Those pages are stale and are listed, not failed.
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
  "rate", "tab", "step", "stats", "heading", "para", "wrapper",
]
const COLORS = ["base", "on-base", "neutral", "on-neutral", "primary", "on-primary", "secondary", "on-secondary",
  "accent", "on-accent", "info", "on-info", "success", "on-success", "warning", "on-warning", "error", "on-error", "body",
  // the semantic tokens: bg-canvas, text-muted, border-strong, ring-ring …
  "canvas", "raised", "sunken", "muted", "subtle", "line", "strong", "ring"]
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

const { expandMap, loadMap } = await import(pathToFileURL(join(ROOT, "packages", "migrate", "map.js")).href)
const map = loadMap()

// Classes that are not Frutjam's, quoted on purpose, by file.
const NOT_FRUTJAM = {
  // the daisyUI markup this post compares Frutjam's against
  "docs/src/content/blog/daisyui-css-only-alternative-tailwind-components.md": ["modal-box", "modal-action"],
  // the shape modifiers a component does not offer, and why
  "docs/src/content/docs/en/docs/shapes.mdx": Object.keys(map.shapes.notOffered).flatMap(k => k.split(/,\s*/)),
}

const escapeClass = (cls) => cls.replace(/[^\w-]/g, ch => "\\" + ch)

// Names 4.0 renamed or removed (packages/migrate/rename-map.json).
const OLD = new Set(expandMap().filter(e => !["css-variable", "variant"].includes(e.type) && e.action !== "internal").map(e => e.old))
// The migration guide quotes every one of them.
const MIGRATION_GUIDE = "docs/src/content/docs/en/docs/migration.mdx"
// Translations that are stale (docs/scripts/i18n-status.mjs): the English page
// changed after they were made, or no longer lines up with them.
const { i18nStatus } = await import(pathToFileURL(join(ROOT, "docs", "scripts", "i18n-status.mjs")).href)
const STALE = new Set(i18nStatus().rows.flatMap(({ page, states }) => Object.entries(states)
  .filter(([, state]) => state.endsWith("stale")).map(([lang]) => `docs/src/content/docs/${lang}/${page}.mdx`)))
const staleTranslation = (path) => STALE.has(path)

test("the docs use only Frutjam classes that the build defines", async () => {
  const files = walk(DOCS).filter(f => /\.(mdx|md|astro)$/.test(f))
  const uses = new Map()   // class → files
  for (const file of files) {
    const path = relative(ROOT, file).split(sep).join("/")
    for (const { cls } of tokensOf(file, readFileSync(file, "utf8"))) {
      if (NOT_FRUTJAM[path]?.includes(cls)) continue
      if (path === MIGRATION_GUIDE && OLD.has(cls)) continue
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

  const undefinedNames = [...uses].filter(([cls]) => !selectors.has(escapeClass(cls)))
  // A stale translation still quoting a 2.x name is listed, not failed.
  const stale = undefinedNames.filter(([cls, where]) => OLD.has(cls) && [...where].every(staleTranslation))
  if (stale.length) console.log(`# ${stale.length} 2.x names left in stale translated pages, until they are translated again: ${stale.map(([cls]) => cls).sort().join(" ")}`)
  const missing = undefinedNames.filter(([cls, where]) => !(OLD.has(cls) && [...where].every(staleTranslation)))
    .map(([cls, where]) => {
      where = [...where].filter(path => !OLD.has(cls) || !staleTranslation(path))
      const list = [...where]
      return `${cls}  (${list.length} file${list.length > 1 ? "s" : ""}: ${list.slice(0, 3).join(", ")}${list.length > 3 ? ", …" : ""})`
    })
    .sort()
  assert.deepEqual(missing, [], `classes used in the docs that the build does not define:\n  ${missing.join("\n  ")}`)
})
