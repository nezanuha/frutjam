#!/usr/bin/env node
/**
 * The parts of the docs that packages/migrate/rename-map.json owns: the
 * tables of the migration guide (/docs/migration) and the shape tables
 * (/docs/shapes). Each sits in the English page between
 *
 *   {/* generated:NAME … *\/}   and   {/* /generated:NAME *\/}
 *
 * and everything around them is written by hand.
 *
 *   node scripts/docs-from-map.mjs           rewrite the regions
 *   node scripts/docs-from-map.mjs --check   list stale regions, exit 1
 *
 * scripts/migrate.test.mjs fails while a region is stale.
 */
import { readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"

const ROOT = fileURLToPath(new URL("..", import.meta.url))
const { loadMap } = await import(pathToFileURL(join(ROOT, "packages", "migrate", "map.js")).href)

export const PAGES = {
  migration: join(ROOT, "docs", "src", "content", "docs", "en", "docs", "migration.mdx"),
  shapes: join(ROOT, "docs", "src", "content", "docs", "en", "docs", "shapes.mdx"),
}

// ── Markdown for MDX ──────────────────────────────────────────────────────

const code = (s) => "`" + s + "`"
// Text outside code: braces would be MDX expressions, < a tag, | a cell.
const escapeText = (s) => s.replace(/[{}|]/g, (c) => "\\" + c).replace(/</g, "&lt;")
const escapeCode = (s) => s.replace(/\|/g, "\\|")

/**
 * Prose from the map, as MDX: names that are certainly code (a CSS variable,
 * a {placeholder} pattern, or with `names`, any hyphenated name) go in
 * backticks; the rest is escaped.
 */
function prose(text, { names = false } = {}) {
  if (!text) return ""
  const token = names ? /(--[\w{}-]*[\w}]|[\w-]*\{\w+\}[\w{}-]*|\b[a-z][a-z0-9]*(?:-[a-z0-9{}]+)+\b)/g : /(--[\w{}-]*[\w}]|[\w-]*\{\w+\}[\w{}-]*)/g
  return text
    .split(/(`[^`]*`)/)
    .map((part, i) => {
      if (i % 2) return escapeCode(part)
      const out = []
      let at = 0
      for (const m of part.matchAll(token)) {
        out.push(escapeText(part.slice(at, m.index)), code(escapeCode(m[0])))
        at = m.index + m[0].length
      }
      out.push(escapeText(part.slice(at)))
      return out.join("")
    })
    .join("")
}

// In a wrapper that scrolls: a long name in a cell does not break, and would
// make a phone-wide page scroll sideways.
const table = (head, rows) => ['<DocTable wrapper="overflow-x-auto">', "", `| ${head.join(" | ")} |`, `| ${head.map(() => "---").join(" | ")} |`, ...rows.map((r) => `| ${r.join(" | ")} |`), "", "</DocTable>"].join("\n")
const sentence = (s) => (s && !/[.!?:]$/.test(s) ? s + "." : s)

// ── The migration guide ───────────────────────────────────────────────────

function contextNote(entry) {
  const ctx = entry.context
  const notes = []
  if (ctx?.variant) notes.push(`with ${code(ctx.variant + ":")} it is reported, not rewritten`)
  if (ctx?.requires) notes.push(`only on an element that also has ${[ctx.requires].flat().map(code).join(" or ")}`)
  if (ctx?.unprefixed?.requires) notes.push(`only next to ${code(ctx.unprefixed.requires)}; on its own it is Tailwind's and is reported`)
  for (const [key, values] of Object.entries(entry.except ?? {})) notes.push(`${code(`{${key}}`)} here is every value but ${values.map(code).join(", ")}`)
  if (entry.onlyFrom2x) notes.push(`${entry.action === "flag" ? "reported" : "rewritten"} only in a 2.x project (see above)`)
  return notes
}

function replacement(entry) {
  if (entry.action === "rewrite") return code(escapeCode(entry.new))
  if (entry.action === "remove") return "removed: the codemod deletes it"
  if (entry.action === "hoist") return `${code(escapeCode(entry.new))}, set once on the ${code("rating")}`
  if (entry.action === "flag") return entry.new ? `${code(escapeCode(entry.new))}, reported for you to change` : "reported for you to check"
  return ""
}

const placeholders = (entries) => [...new Set(entries.flatMap((e) => [...`${e.old} ${e.new ?? ""}`.matchAll(/\{(\w+)\}/g)].map((m) => m[1])))]

function renameTables(map, released) {
  const out = []
  for (const family of map.families) {
    const entries = family.entries.filter((e) => e.action !== "internal" && (e.released ?? "2.x") === released)
    if (!entries.length) continue
    out.push(`### ${escapeText(family.title)}`, "")
    const whys = [...new Set(entries.map((e) => e.why ?? ""))]
    const shared = whys.length === 1
    if (shared && whys[0]) out.push(sentence(prose(whys[0])), "")
    const rows = entries.map((e) => {
      const context = contextNote(e).join("; ").replace(/^./, (c) => c.toUpperCase())
      const notes = [sentence(context), !shared && e.why ? sentence(prose(e.why)) : ""].filter(Boolean)
      return [code(escapeCode(e.old)), replacement(e), notes.join(" ")]
    })
    out.push(table([released === "2.x" ? "2.x" : "Pre-release", "4.0", "Notes"], rows), "")
    const sets = placeholders(entries)
    if (sets.length) {
      out.push(sets.map((k) => `${code(`{${k}}`)}: ${map.sets[k].join(", ")}.`).join(" "), "")
    }
  }
  return out.join("\n").trim()
}

function reusedNames(map) {
  const rows = []
  for (const family of map.families) {
    for (const e of family.entries) {
      if (!(e.onlyFrom2x ?? family.onlyFrom2x) || e.action === "internal" || e.reused === false) continue
      rows.push([code(escapeCode(e.old)), replacement(e), sentence(prose(e.why))])
    }
  }
  return table(["2.x name", "In a 2.x project", "Why"], rows)
}

function publicVariables(map) {
  const pv = map.publicVariables
  return [
    sentence(prose(pv.rule)),
    "",
    table(["Variable", "What it sets"], Object.entries(pv.knobs).map(([name, what]) => [code(name), sentence(prose(what))])),
    "",
    `For theme authors: ${pv.themeTokens.map(code).join(", ")}.`,
  ].join("\n")
}

function additions(map) {
  return map.additions
    .map((a) => {
      const names = a.name.split(/,\s*/).every((n) => /^[\w{}-]+$/.test(n)) ? a.name.split(/,\s*/).map(code).join(", ") : prose(a.name, { names: true })
      return `- ${names}: ${sentence(prose(a.why, { names: true }).replace(/^./, (c) => c.toLowerCase()))}`
    })
    .join("\n")
}

const unchanged = (map) => map.unchanged.map((u) => `- ${prose(u, { names: true })}`).join("\n")

// ── The shapes page ───────────────────────────────────────────────────────

const SHAPES = ["square", "circle", "pill", "rounded"]
// The map records what changed since 2.x; the shapes page describes 4.0.
const withoutHistory = (s) => s.replace(/\s*\((?:was|new)\b[^)]*\)/g, "").trim()

function shapeMeaning(map) {
  return table(["Modifier", "Means"], SHAPES.map((s) => [code(`-${s}`), sentence(prose(map.shapes.meaning[s]))]))
}

function shapeComponents(map) {
  const rows = Object.entries(map.shapes.components).map(([name, shapes]) => [
    code(name),
    escapeText(withoutHistory(shapes.default)),
    ...SHAPES.map((s) => (shapes[s] ? `${code(`${name}-${s}`)}: ${escapeText(withoutHistory(shapes[s]))}` : "—")),
  ])
  return [table(["Component", "Default", "-square", "-circle", "-pill", "-rounded"], rows), "", sentence(prose(map.shapes.values))].join("\n")
}

function shapeNotOffered(map) {
  return Object.entries(map.shapes.notOffered)
    .map(([names, why]) => `- ${names.split(/,\s*/).map(code).join(", ")}: ${escapeText(why)}.`)
    .join("\n")
}

// ── Regions ───────────────────────────────────────────────────────────────

export function regions(map = loadMap()) {
  return {
    migration: {
      "reused-names": reusedNames(map),
      renames: renameTables(map, "2.x"),
      "pre-release-renames": renameTables(map, "4.0-dev"),
      "public-variables": publicVariables(map),
      additions: additions(map),
      unchanged: unchanged(map),
    },
    shapes: {
      "shape-meaning": shapeMeaning(map),
      "shape-components": shapeComponents(map),
      "shape-not-offered": shapeNotOffered(map),
    },
  }
}

/** The page with every region replaced; throws on a missing marker. */
export function fill(text, parts, page = "page") {
  let out = text.replace(/\r\n/g, "\n")
  for (const [name, body] of Object.entries(parts)) {
    const re = new RegExp(`(\\{/\\* generated:${name}\\b[^\\n]*\\*/\\}\\n)[\\s\\S]*?(\\n\\{/\\* /generated:${name} \\*/\\})`)
    if (!re.test(out)) throw new Error(`${page}: no generated:${name} region`)
    out = out.replace(re, (_, open, close) => `${open}\n${body}\n${close}`)
  }
  return out
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === (await import("node:fs")).realpathSync(process.argv[1])
if (isMain) {
  const check = process.argv.includes("--check")
  const stale = []
  for (const [page, parts] of Object.entries(regions())) {
    const raw = readFileSync(PAGES[page], "utf8")
    const crlf = raw.includes("\r\n")
    const next = fill(raw, parts, page)
    if (next === raw.replace(/\r\n/g, "\n")) continue
    stale.push(page)
    if (!check) writeFileSync(PAGES[page], crlf ? next.replace(/\n/g, "\r\n") : next)
  }
  if (check && stale.length) {
    console.error(`Stale generated docs: ${stale.join(", ")}. Run node scripts/docs-from-map.mjs`)
    process.exit(1)
  }
  console.log(stale.length ? `${check ? "Stale" : "Updated"}: ${stale.join(", ")}` : "Generated docs are up to date.")
}
