/*
 * Build parity: the PostCSS plugin (frutjam/postcss) and the Tailwind plugin
 * (@plugin "frutjam") must emit the same CSS. Both outputs are flattened to
 * one entry per (at-rule context, selector, cascade layer) and compared by
 * what the cascade actually does with them, so that formatting, rule
 * grouping, declaration order between unrelated properties and dead
 * declarations do not count, while a lost fallback, a different value or a
 * rule in another layer does.
 */
import postcss from "postcss"
import { readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { pathToFileURL } from "node:url"

const splitTop = (s) => {
  const out = []
  let depth = 0, start = 0, quote = null
  for (let i = 0; i < s.length; i++) {
    const c = s[i]
    if (quote) { if (c === quote && s[i - 1] !== "\\") quote = null; continue }
    if (c === '"' || c === "'") quote = c
    else if (c === "(" || c === "[") depth++
    else if (c === ")" || c === "]") depth--
    else if (c === "," && depth === 0) { out.push(s.slice(start, i)); start = i + 1 }
  }
  out.push(s.slice(start))
  return out.map(x => x.trim()).filter(Boolean)
}

export const normSelector = (s) => s
  .replace(/\s+/g, " ")
  .replace(/\s*([>+~])\s*/g, " $1 ")
  .replace(/\[\s*([\w-]+)\s*([~|^$*]?=)\s*(["'])([\w-]+)\3\s*\]/g, "[$1$2$4]")
  .replace(/\(\s+/g, "(").replace(/\s+\)/g, ")")
  .replace(/\s*,\s*/g, ", ")
  // :is(.x) with one plain class is .x: same element, same specificity.
  .replace(/:is\((\.[\w-]+)\)/g, "$1")
  .trim()

export const normValue = (v) => v
  .replace(/\s+/g, " ")
  .replace(/\s*([,()])\s*/g, "$1")
  .replace(/\s*!important$/, " !important")
  .trim()

const normBlock = (node) => node.toString()
  .replace(/\/\*[\s\S]*?\*\//g, "")
  .replace(/\s+/g, " ")
  .replace(/\s*([{};:,])\s*/g, "$1")
  .replace(/;}/g, "}")
  .trim()

// A plugin's addBase() output always sits in @layer base, so the plugin can
// only reach @layer theme and @layer properties as sub-layers of base. Both
// stay below every frutjam base rule there, which is all the PostCSS build
// promises, so the two spellings are the same layer here.
const canonicalLayer = (layer) => layer.replace(/^base\.(theme|properties)\b/, "$1")

const WHOLE = new Set(["keyframes", "property", "font-face"])
const CONTEXT = new Set(["media", "supports", "container", "starting-style", "scope"])

/**
 * Map<key, Map<layer, {prop, value}[]>>. key is the at-rule context plus one
 * selector; keyframes, @property and @font-face are keyed by their prelude and
 * stored whole, under the layer "*" (their layer does not change what they do
 * when no other layer defines the same name).
 */
export function flatten(css) {
  const out = new Map()
  const push = (key, layer, item) => {
    if (!out.has(key)) out.set(key, new Map())
    const layers = out.get(key)
    if (!layers.has(layer)) layers.set(layer, [])
    layers.get(layer).push(item)
  }
  const visit = (node, sels, ctx, layer) => {
    for (const n of node.nodes ?? []) {
      if (n.type === "decl") {
        for (const s of sels) push(`${ctx.join(" ")} ${s}`.trim(), canonicalLayer(layer), { prop: n.prop, value: normValue(n.value) + (n.important ? " !important" : "") })
      } else if (n.type === "rule") {
        const kids = splitTop(n.selector)
        const next = sels.length
          ? sels.flatMap(p => kids.map(k => k.includes("&") ? k.replaceAll("&", p) : `${p} ${k}`))
          : kids
        visit(n, next.map(normSelector), ctx, layer)
      } else if (n.type === "atrule") {
        if (n.name === "layer") {
          if (n.nodes) visit(n, sels, ctx, layer ? `${layer}.${n.params}` : n.params)
        } else if (WHOLE.has(n.name)) {
          const key = `@${n.name} ${n.params.trim()}`
          const layers = out.get(key) ?? new Map()
          layers.set("*", [{ prop: "", value: normBlock(n) }])
          out.set(key, layers)
        } else if (CONTEXT.has(n.name)) {
          visit(n, sels, [...ctx, `@${n.name} ${normValue(n.params)}`], layer)
        } else {
          visit(n, sels, [...ctx, `@${n.name} ${n.params}`], layer)
        }
      }
    }
  }
  visit(postcss.parse(css), [], [], "")
  return out
}

// A value the parser always accepts: anything with var() (validated only at
// computed-value time), or plain strings, numbers, keywords and lengths. A
// declaration followed by one of these for the same property can never apply.
// Anything else (color-mix(), oklch(), dvh, prefixed values) may be a fallback
// pair and is kept.
const RISKY_UNIT = /\d(dv[hwib]|sv[hwib]|lv[hwib]|cq[whib]|cqmin|cqmax)\b/
const certain = (prop, value) =>
  prop.startsWith("--") ||
  value.includes("var(") ||
  (/^(\s*("[^"]*"|'[^']*'|#[0-9a-f]{3,8}|-?[\w.%]+|[,/]))*\s*(!important)?$/i.test(value) && !RISKY_UNIT.test(value))

/** The declarations of one rule that can still apply, in order. */
export function live(decls) {
  const keep = []
  for (let i = 0; i < decls.length; i++) {
    const { prop, value } = decls[i]
    const important = value.endsWith("!important")
    const dead = decls.slice(i + 1).some(d =>
      d.prop === prop && certain(d.prop, d.value) && (d.value.endsWith("!important") || !important))
    if (dead) continue
    // an exact repeat later on makes this one redundant
    if (decls.slice(i + 1).some(d => d.prop === prop && d.value === value)) continue
    keep.push(decls[i])
  }
  return keep
}

// Two properties whose order matters: a shorthand and one of its longhands.
const SHORTHAND_EXTRA = { inset: ["top", "right", "bottom", "left"], gap: ["row-gap", "column-gap"], "place-items": ["align-items", "justify-items"], "place-content": ["align-content", "justify-content"], "place-self": ["align-self", "justify-self"] }
const related = (a, b) => a !== b && (
  a.startsWith(b + "-") || b.startsWith(a + "-") ||
  SHORTHAND_EXTRA[a]?.includes(b) || SHORTHAND_EXTRA[b]?.includes(a))

/** null when equivalent, otherwise a list of human-readable differences. */
export function compareDecls(a, b) {
  const la = live(a), lb = live(b)
  const problems = []
  const show = (d) => `${d.prop}: ${d.value}`
  const byProp = (list) => {
    const m = new Map()
    for (const d of list) m.set(d.prop, [...(m.get(d.prop) ?? []), d.value])
    return m
  }
  const ma = byProp(la), mb = byProp(lb)
  for (const prop of new Set([...ma.keys(), ...mb.keys()])) {
    const va = ma.get(prop) ?? [], vb = mb.get(prop) ?? []
    const ca = prop.startsWith("--") ? va.slice(-1) : va
    const cb = prop.startsWith("--") ? vb.slice(-1) : vb
    if (ca.join(" ; ") !== cb.join(" ; ")) {
      problems.push(`${prop}: postcss [${ca.join(" ; ") || "missing"}] vs plugin [${cb.join(" ; ") || "missing"}]`)
    }
  }
  if (!problems.length) {
    // same declarations: a shorthand and its longhand must keep their order
    const props = [...ma.keys()].filter(p => !p.startsWith("--"))
    for (const p of props) for (const q of props) {
      if (p >= q || !related(p, q)) continue
      const seq = (list) => list.filter(d => d.prop === p || d.prop === q).map(show).join(" ; ")
      if (seq(la) !== seq(lb)) problems.push(`order of ${p} / ${q}: postcss [${seq(la)}] vs plugin [${seq(lb)}]`)
    }
  }
  return problems.length ? problems : null
}

/** Every difference between two compiled stylesheets, as readable lines. */
export function diffBuilds(postcssCss, pluginCss) {
  const A = flatten(postcssCss), B = flatten(pluginCss)
  const out = { missing: [], extra: [], layers: [], decls: [] }
  for (const [key, la] of A) {
    const lb = B.get(key)
    if (!lb) { out.missing.push(key); continue }
    const layersA = [...la.keys()].sort().join(", "), layersB = [...lb.keys()].sort().join(", ")
    if (layersA !== layersB) { out.layers.push(`${key}: postcss in [${layersA}] vs plugin in [${layersB}]`); continue }
    for (const [layer, decls] of la) {
      const problems = compareDecls(decls, lb.get(layer))
      if (problems) out.decls.push(`${key} (@layer ${layer || "none"})\n    ${problems.join("\n    ")}`)
    }
  }
  for (const key of B.keys()) if (!A.has(key)) out.extra.push(key)
  return out
}

// ── Compiling both builds ────────────────────────────────────────────────────


const walkCss = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap(e =>
  e.isDirectory() ? walkCss(join(dir, e.name)) : e.name.endsWith(".css") ? [join(dir, e.name)] : [])

/**
 * Every class the library can emit, so that both builds compile all of it:
 * each class name written anywhere in src (with the prefix, when there is
 * one), the color and shadow utilities frutjam's theme adds to Tailwind, and
 * a few utilities under every custom variant frutjam defines.
 */
export function candidates(root, prefix = "") {
  const src = join(root, "src")
  const files = walkCss(src).map(f => readFileSync(f, "utf8").replace(/\/\*[\s\S]*?\*\//g, ""))
  const classes = new Set()
  for (const css of files) {
    for (const m of css.matchAll(/@utility\s+([\w-]+)\s*\{/g)) classes.add(m[1])
    for (const m of css.matchAll(/\.(-?[a-z][\w-]*)/g)) classes.add(m[1])
  }
  const variants = new Set(files.flatMap(css => [...css.matchAll(/@custom-variant\s+([\w-]+)/g)].map(m => m[1])))
  const theme = readFileSync(join(src, "theme/base.css"), "utf8")
  const themeUtils = [
    ...[...theme.matchAll(/--color-([\w-]+)\s*:/g)].flatMap(m => ["bg", "text", "border", "fill", "ring"].map(u => `${u}-${m[1]}`)),
    ...[...theme.matchAll(/--shadow-([\w-]+)\s*:/g)].map(m => `shadow-${m[1]}`),
    ...[...theme.matchAll(/--text-color-([\w-]+)\s*:/g)].flatMap(m => [`text-${m[1]}/50`, `hover:text-${m[1]}`]),
  ]
  const p = prefix ? prefix + "-" : ""
  const own = [...classes].flatMap(c => p ? [c, p + c] : [c])
  const samples = ["btn", "card", "checkbox", "input", "link"].map(c => p + c).concat("bg-primary", "text-primary", "border-line", "text-primary/50")
  const variantUtils = [...variants].flatMap(v => samples.map(c => `${v}:${c}`))
  return [...new Set([...own, ...themeUtils, ...variantUtils])].filter(c => !/^\d/.test(c))
}

/**
 * Compile the library through both builds with the same options and the same
 * class list. options are written into the @plugin block of each, as a
 * project would: a list without quotes, a string in quotes.
 */
export async function compileBoth(root, options = {}) {
  const { default: tailwindcss } = await import("@tailwindcss/postcss")
  const { default: frutjam } = await import(pathToFileURL(join(root, "index.js")).href)
  const opts = Object.entries({ logs: false, ...options }).map(([k, v]) => `${k}: ${Array.isArray(v) ? v.join(", ") : typeof v === "string" ? JSON.stringify(v) : v};`).join(" ")
  const list = candidates(root, options.prefix).join(" ")
  const head = `@import "tailwindcss" source(none);\n@source inline("${list}");\n`
  const viaPostcss = await postcss([frutjam(), tailwindcss({ base: root, optimize: false })])
    .process(`${head}@plugin "frutjam" { ${opts} }\n`, { from: join(root, "parity-postcss.css") })
  const viaPlugin = await postcss([tailwindcss({ base: root, optimize: false })])
    .process(`${head}@plugin "${pathToFileURL(join(root, "dist/plugin.js")).href}" { ${opts} }\n`, { from: join(root, "parity-plugin.css") })
  return { postcss: viaPostcss.css, plugin: viaPlugin.css }
}
