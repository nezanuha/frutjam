import postcss from "postcss"
import postcssJs from "postcss-js"
import tailwindcss from "@tailwindcss/postcss"
import autoprefixer from "autoprefixer"
import { buildUtilityMap, resolveCopy } from "../index.js"
import { writeFileSync, mkdirSync, readFileSync, readdirSync, statSync, existsSync } from "fs"
import { fileURLToPath } from "url"
import { dirname, join, basename, extname } from "path"

const __filename = fileURLToPath(import.meta.url)
const __dir = dirname(__filename)
const rootDir = join(__dir, "..")
const srcDir = join(rootDir, "src")
const distDir = join(rootDir, "dist")

const pkg = JSON.parse(readFileSync(join(rootDir, "package.json"), "utf8"))
const version = pkg.version
const year = new Date().getFullYear()
const banner = `/*! frutjam v${version} (c) ${year} Nezanuha | MIT License | https://frutjam.com */\n`

// ── Helpers ──────────────────────────────────────────────────────────────────

function readFile(p) { return readFileSync(p, "utf8") }

function resolveImports(css, baseDir) {
  return css.replace(
    /@import\s+["']([^"']+)["'];?\s*/g,
    (_, importPath) => {
      const fullPath = join(baseDir, importPath)
      const importedCSS = readFile(fullPath)
      return resolveImports(importedCSS, dirname(fullPath))
    }
  )
}

function extractUtilityNames(css) {
  const names = []
  const re = /@utility\s+([\w-]+\*?)\s*\{/g
  let m
  while ((m = re.exec(css)) !== null) names.push(m[1])
  return [...new Set(names)]
}

// Collect ALL @custom-variant definitions so cross-component variant references compile
function collectAllVariants() {
  const parts = [
    resolveImports(readFile(join(srcDir, "base/variants.css")), join(srcDir, "base")),
    resolveImports(readFile(join(srcDir, "theme/variants.css")), join(srcDir, "theme")),
  ]
  const componentsDir = join(srcDir, "components")
  for (const name of readdirSync(componentsDir)) {
    const variantsFile = join(componentsDir, name, "variants.css")
    if (existsSync(variantsFile)) {
      parts.push(resolveImports(readFile(variantsFile), join(componentsDir, name)))
    }
  }
  return parts.join("\n")
}

const ALL_VARIANTS_CSS = collectAllVariants()

const BREAKPOINTS_CSS = `@theme {
  --breakpoint-sm: 40rem;
  --breakpoint-md: 48rem;
  --breakpoint-lg: 64rem;
  --breakpoint-xl: 80rem;
  --breakpoint-2xl: 96rem;
}`

// ── Build registry ───────────────────────────────────────────────────────────

function buildRegistry() {
  const components = {}
  const utilities = {}

  const componentsDir = join(srcDir, "components")
  for (const name of readdirSync(componentsDir)) {
    const entry = join(componentsDir, name, "base.css")
    if (statSync(join(componentsDir, name)).isDirectory() && existsSync(entry)) {
      components[name] = entry
    }
  }

  const utilitiesDir = join(srcDir, "utilities")
  for (const file of readdirSync(utilitiesDir)) {
    if (extname(file) === ".css") {
      utilities[basename(file, ".css")] = join(utilitiesDir, file)
    }
  }

  return { components, utilities }
}

const REGISTRY = buildRegistry()

// Pre-built utility map — used to resolve @copy references across components/utilities
const FULL_CONTEXT_MAP = buildUtilityMap(
  [...Object.values(REGISTRY.components), ...Object.values(REGISTRY.utilities)]
    .map(p => resolveImports(readFile(p), dirname(p))).join("\n")
)

// ── Tailwind compilation ─────────────────────────────────────────────────────

// @custom-variant is a compile-time Tailwind directive — strip any that survive compilation
// @layer properties is Tailwind's own @property block — already emitted by user's Tailwind build
function stripTailwindInternals(css) {
  const root = postcss.parse(css)
  root.walkAtRules("custom-variant", node => node.remove())
  root.walkAtRules("layer", node => {
    if (node.params === "properties") node.remove()
  })
  // Tailwind emits bare @property declarations for --tw-* variables — already
  // present in the user's own Tailwind build, don't duplicate in plugin output
  root.walkAtRules("property", node => node.remove())
  return root.toString()
}

async function runTailwind(css, base = rootDir) {
  const result = await postcss([tailwindcss({ base }), autoprefixer()]).process(css, {
    from: join(base, "index.css"),
  })
  return stripTailwindInternals(result.css)
}

async function runPostCSS(css) {
  const result = await postcss([autoprefixer()]).process(css, { from: undefined })
  return result.css
}

// Build a single module through Tailwind (no full @import "tailwindcss" — just utilities layer)
async function buildModule(cssContent) {
  const utilityNames = extractUtilityNames(cssContent)
  if (utilityNames.length === 0) {
    return runPostCSS(cssContent)
  }
  const safelist = utilityNames.join(" ")
  const input = [
    `@import "tailwindcss/utilities";`,
    `@source inline("${safelist}");`,
    BREAKPOINTS_CSS,
    ALL_VARIANTS_CSS,
    cssContent,
  ].join("\n")
  return (await runTailwind(input, srcDir)).trim()
}

// ── CSS → JS object conversion ───────────────────────────────────────────────

// postcss-js returns camelCase keys (e.g. WebkitMaskSize → webkit-mask-size)
// We need kebab-case with proper vendor prefix dashes
function transformKeys(obj) {
  if (typeof obj !== "object" || obj === null) return obj
  // postcss-js uses arrays for duplicate CSS properties (fallbacks like -moz-fit-content / fit-content).
  // Tailwind's addBase doesn't support arrays — keep only the last (standard) value.
  // Vendor prefixes will be added by autoprefixer at the user's build step.
  if (Array.isArray(obj)) return obj[obj.length - 1]
  return Object.fromEntries(
    Object.entries(obj).map(([k, v]) => {
      let key = k.replace(/([a-z0-9])([A-Z])/g, "$1-$2").toLowerCase()
      // Restore leading dash for vendor-prefixed properties
      if (/^(webkit|moz|ms|o)-/.test(key)) key = "-" + key
      return [key, transformKeys(v)]
    })
  )
}

// postcss-js drops duplicate keys, so two @layer base blocks → only the last survives.
// Merge all top-level at-rule blocks with the same name+params into one before objectifying.
function mergeTopLevelAtRules(css) {
  const root = postcss.parse(css)
  const seen = new Map()
  root.each(node => {
    if (node.type !== "atrule") return
    const key = `${node.name} ${node.params}`
    if (seen.has(key)) {
      seen.get(key).append(...node.clone().nodes)
      node.remove()
    } else {
      seen.set(key, node)
    }
  })
  return root.toString()
}

/*
 * Tailwind's preflight sits directly in @layer base, and addBase() wraps what
 * it is given in @layer base as well. The "@layer base" block these objects
 * carry over from their source CSS would therefore land one level deeper, as a
 * sub-layer, and a sub-layer loses to the rules sitting directly in its parent:
 * every reboot rule that preflight also sets lost, the default border color
 * among them (a bare `border` came out currentColor). Hoisting the block puts
 * frutjam's base rules beside preflight and after it, where the PostCSS plugin
 * has always put them. "@layer theme" stays nested, so the built-in themes
 * still override the semantic defaults declared there.
 */
function hoistBaseLayer(obj) {
  const { "@layer base": inner, ...rest } = obj
  return inner ? { ...inner, ...rest } : obj
}

/*
 * The same goes one level down: a key in an object can only appear once, so
 * of two identical nested blocks in one rule only one survived. Tailwind
 * wraps every color-mix() declaration in its own
 * `@supports (color: color-mix(in lab, red, red))` block after a fallback,
 * and a rule with two of them kept just the second: .btn lost the real value
 * of its first one, so the ghost button's hover tint fell back to the solid
 * role color. Merge into the last occurrence, so every override still comes
 * after the fallback it overrides.
 */
function mergeNestedDuplicates(root) {
  root.walk(node => {
    if (node.type !== "rule" && node.type !== "atrule") return
    if (!node.nodes) return
    const groups = new Map()
    for (const child of node.nodes) {
      if (child.type !== "rule" && child.type !== "atrule") continue
      const key = child.type === "rule" ? `rule ${child.selector}` : `@${child.name} ${child.params}`
      groups.set(key, [...(groups.get(key) ?? []), child])
    }
    for (const list of groups.values()) {
      if (list.length < 2) continue
      const last = list.at(-1)
      for (const earlier of list.slice(0, -1).reverse()) {
        last.prepend(...earlier.nodes.map(n => n.clone()))
        earlier.remove()
      }
    }
  })
  return root
}

function cssToJsObject(cssString) {
  const root = mergeNestedDuplicates(postcss.parse(mergeTopLevelAtRules(cssString)))
  const raw = postcssJs.objectify(root)
  return transformKeys(raw)
}

// ── Output helpers ───────────────────────────────────────────────────────────

function writeDist(filePath, content) {
  mkdirSync(dirname(filePath), { recursive: true })
  writeFileSync(filePath, content)
  const rel = filePath.replace(rootDir + "/", "").replace(rootDir + "\\", "")
  console.log(`  ✓ ${rel}`)
}

function toJSON(obj) {
  return JSON.stringify(obj, null, 0)
}

// ── Build ────────────────────────────────────────────────────────────────────

console.log(`\nBuilding frutjam v${version} plugin...\n`)

// 1. Base tokens (theme vars + defaults, no reboot)
// Note: src/theme/base.css (@theme inline) is intentionally excluded — it produces
// --color-base: var(--color-base-500) in @layer base, which creates a circular
// reference and overrides theme values in @layer theme (lower cascade precedence).
console.log("[base]")
const tokensCssRaw = resolveImports(readFile(join(srcDir, "base/tokens.css")), join(srcDir, "base"))
const tokensCompiled = await runTailwind(tokensCssRaw)
const BASE_TOKENS = hoistBaseLayer(cssToJsObject(tokensCompiled))

// Base reboot (full reset + tokens + theme)
const rebootCssRaw = resolveImports(readFile(join(srcDir, "base/reboot.css")), join(srcDir, "base"))
const rebootCompiled = await runTailwind(rebootCssRaw)
const BASE_REBOOT = hoistBaseLayer(cssToJsObject(rebootCompiled))

// Write per-module base files
writeDist(join(distDir, "base/tokens/object.js"), `export default ${toJSON(BASE_TOKENS)};\n`)
writeDist(join(distDir, "base/tokens/index.js"), [
  `import tokens from './object.js';`,
  ``,
  `export default ({ addBase }) => {`,
  `  addBase({ ...tokens });`,
  `};`,
  ``,
].join("\n"))

writeDist(join(distDir, "base/reboot/object.js"), `export default ${toJSON(BASE_REBOOT)};\n`)
writeDist(join(distDir, "base/reboot/index.js"), [
  `import reboot from './object.js';`,
  ``,
  `export default ({ addBase }) => {`,
  `  addBase({ ...reboot });`,
  `};`,
  ``,
].join("\n"))

// 2. Themes
console.log("\n[themes]")
const THEMES = {}
for (const theme of ["darkberry", "snowberry"]) {
  const css = readFile(join(srcDir, `theme/default/${theme}.css`))
  const compiled = await runPostCSS(css)
  THEMES[theme] = cssToJsObject(compiled)

  writeDist(join(distDir, `themes/${theme}/object.js`), `export default ${toJSON(THEMES[theme])};\n`)
  writeDist(join(distDir, `themes/${theme}/index.js`), [
    `import theme from './object.js';`,
    ``,
    `export default ({ addBase }) => {`,
    `  addBase({ ...theme });`,
    `};`,
    ``,
  ].join("\n"))
}

// Deprecated 2.x palette. Kept out of THEMES so the `themes` default never
// includes it; the plugin adds it only for `classicTheme: true`. Its own
// module (frutjam/themes/frutjam-classic) is opt-in by being imported.
const CLASSIC_THEME = cssToJsObject(await runPostCSS(readFile(join(srcDir, "theme/legacy/frutjam-classic.css"))))
writeDist(join(distDir, "themes/frutjam-classic/object.js"), `export default ${toJSON(CLASSIC_THEME)};\n`)
writeDist(join(distDir, "themes/frutjam-classic/index.js"), [
  `// Deprecated: the 2.x palette, removed in 4.0. Does not meet WCAG AA.`,
  `import theme from './object.js';`,
  ``,
  `export default ({ addBase }) => {`,
  `  addBase({ ...theme });`,
  `};`,
  ``,
].join("\n"))

// 3. Components
console.log("\n[components]")
const COMPONENTS = {}
for (const [name, filePath] of Object.entries(REGISTRY.components)) {
  const raw = resolveImports(readFile(filePath), dirname(filePath))
  const css = resolveCopy(raw, FULL_CONTEXT_MAP)
  const compiled = await buildModule(css)
  COMPONENTS[name] = cssToJsObject(compiled)

  writeDist(join(distDir, `components/${name}/object.js`), `export default ${toJSON(COMPONENTS[name])};\n`)
  writeDist(join(distDir, `components/${name}/index.js`), [
    `import ${name.replace(/-/g, "_")} from './object.js';`,
    `import { addPrefix } from '../../functions/addPrefix.js';`,
    ``,
    `export default ({ addUtilities, prefix = '' }) => {`,
    `  const prefixed = addPrefix(${name.replace(/-/g, "_")}, prefix);`,
    `  addUtilities({ ...prefixed });`,
    `};`,
    ``,
  ].join("\n"))
}

// 4. Utilities — all registered via addUtilities() so variants (lg:, hover:, etc.) work
console.log("\n[utilities]")
const UTILITIES = {}
for (const [name, filePath] of Object.entries(REGISTRY.utilities)) {
  const raw = resolveImports(readFile(filePath), dirname(filePath))
  const css = resolveCopy(raw, FULL_CONTEXT_MAP)
  const compiled = await buildModule(css)
  const jsObj = cssToJsObject(compiled)
  UTILITIES[name] = jsObj

  writeDist(join(distDir, `utilities/${name}/object.js`), `export default ${toJSON(jsObj)};\n`)
  writeDist(join(distDir, `utilities/${name}/index.js`), [
    `import ${name.replace(/-/g, "_")} from './object.js';`,
    `import { addPrefix } from '../../functions/addPrefix.js';`,
    ``,
    `export default ({ addUtilities, prefix = '' }) => {`,
    `  const prefixed = addPrefix(${name.replace(/-/g, "_")}, prefix);`,
    `  addUtilities({ ...prefixed });`,
    `};`,
    ``,
  ].join("\n"))
}

// 5. addPrefix function
console.log("\n[functions]")
writeDist(join(distDir, "functions/addPrefix.js"), [
  `function prefixClassesInSelector(sel, prefix) {`,
  `  return sel.replace(/\\.([\\.\\w-]+)/g, (_, name) => "." + prefix + name)`,
  `}`,
  ``,
  `export function addPrefix(obj, prefix) {`,
  `  if (!prefix) return obj`,
  `  return Object.fromEntries(`,
  `    Object.entries(obj).map(([key, value]) => {`,
  `      const newKey = key.startsWith("@") ? key : prefixClassesInSelector(key, prefix)`,
  `      const newValue = (value && typeof value === "object") ? addPrefix(value, prefix) : value`,
  `      return [newKey, newValue]`,
  `    })`,
  `  )`,
  `}`,
  ``,
].join("\n"))

// 6. Theme config — extract @theme inline declarations to replicate in plugin.withOptions config
//    so users don't need @import "frutjam/theme" for Tailwind color utilities (bg-base-200 etc.)
const THEME_CONFIG = (() => {
  const themeCss = readFile(join(srcDir, "theme/base.css"))
  const root = postcss.parse(themeCss)
  const colors = {}
  root.walkAtRules("theme", node => {
    if (!node.params.includes("inline")) return
    node.walkDecls(decl => {
      if (decl.prop.startsWith("--color-")) {
        colors[decl.prop.slice("--color-".length)] = decl.value.trim()
      }
    })
  })
  return colors
})()

// 6a. Shadow config — the elevation levels from the same @theme inline block, so
//     shadow-raised / shadow-floating / shadow-overlay work without frutjam/theme too.
const SHADOW_CONFIG = (() => {
  const root = postcss.parse(readFile(join(srcDir, "theme/base.css")))
  const shadows = {}
  root.walkAtRules("theme", node => {
    if (!node.params.includes("inline")) return
    node.walkDecls(decl => {
      if (decl.prop.startsWith("--shadow-")) shadows[decl.prop.slice("--shadow-".length)] = decl.value.trim()
    })
  })
  return shadows
})()

// 6b. Text-color overrides — @utility text-{color} from theme/base.css use light-dark() for
//     accessibility (readable contrast in both light and dark mode). These must be registered
//     via addUtilities() WITHOUT a prefix so they override the theme-generated text-{color}
//     utilities (which always use the flat --color-{color}-500 value).
const TEXT_COLOR_OVERRIDES = (() => {
  const themeCss = readFile(join(srcDir, "theme/base.css"))
  const root = postcss.parse(themeCss)
  const overrides = {}
  root.walkAtRules("utility", node => {
    if (!/^text-/.test(node.params.trim())) return
    const className = `.${node.params.trim()}`
    const declarations = {}
    node.walkDecls(decl => { declarations[decl.prop] = decl.value })
    if (Object.keys(declarations).length) overrides[className] = declarations
  })
  return overrides
})()

// 7. Bundled plugin.js
console.log("\n[plugin.js]")

const pluginJs = `${banner}
// Tailwind v4 plugin.withOptions implementation
const plugin = {
  withOptions: (pluginFn, configFn = () => ({})) => {
    const optionsFn = (options) => {
      const handler = pluginFn(options)
      const config = configFn(options)
      return { handler, config }
    }
    optionsFn.__isOptionsFunction = true
    return optionsFn
  }
}

// Pre-built CSS-in-JS objects (generated by build-plugin.mjs)
const BASE_TOKENS = ${toJSON(BASE_TOKENS)}

const BASE_REBOOT = ${toJSON(BASE_REBOOT)}

const THEMES = ${toJSON(THEMES)}

// Deprecated 2.x palette: added only for classicTheme: true, removed in 4.0.
const CLASSIC_THEME = ${toJSON(CLASSIC_THEME)}

const COMPONENTS = ${toJSON(COMPONENTS)}

const UTILITIES = ${toJSON(UTILITIES)}

// Text-color semantic overrides — registered without prefix so they override Tailwind's
// theme-generated text-{color} utilities (which use --color-{color}-500 flat value).
// These use light-dark() for automatic light/dark mode contrast without dark: variants.
const TEXT_COLOR_OVERRIDES = ${toJSON(TEXT_COLOR_OVERRIDES)}

// Color name → CSS variable mapping (mirrors @theme inline in frutjam/theme)
const THEME_CONFIG = ${toJSON(THEME_CONFIG)}

// Shadow name → elevation variable (shadow-raised, shadow-floating, shadow-overlay)
const SHADOW_CONFIG = ${toJSON(SHADOW_CONFIG)}

// Prefix all class selectors in a selector string: ".tab" → ".fj-tab", "& > .tab" → "& > .fj-tab"
function prefixClassesInSelector(sel, prefix) {
  return sel.replace(/\\.([\\.\\w-]+)/g, (_, name) => "." + prefix + name)
}

// Prefix class selectors in all keys (top-level and nested), and recurse into values
function addPrefix(obj, prefix) {
  if (!prefix) return obj
  return Object.fromEntries(
    Object.entries(obj).map(([key, value]) => {
      const newKey = key.startsWith("@") ? key : prefixClassesInSelector(key, prefix)
      const newValue = (value && typeof value === "object") ? addPrefix(value, prefix) : value
      return [newKey, newValue]
    })
  )
}

// Split a CSS-in-JS object into utility class selectors and everything else.
// addUtilities() only accepts single class selectors (e.g. ".btn"); at-rules
// like @container, @keyframes, and non-class selectors must go to addBase().
//
// A modifier written '@utility table-hover { :where(&) :where(tbody tr) {} }'
// compiles to the key ':where(.table-hover) :where(tbody tr)', which leads with
// a class but does not start with one, so it used to fall through to addBase.
// Two things went wrong there. It was emitted into every build, used or not --
// 17 rules for table alone -- and addBase output never receives the prefix the
// consumer's Tailwind applies to utility names, so under 'prefix(fj)' the rule
// asked for '.me-table-hover' while the class in the markup was
// 'fj:me-table-hover', and table-hover, the zebras, the pins and the sizes all
// did nothing at all.
//
// Putting the selector back under its own class fixes both: the class goes
// through addUtilities, so it is prefixed and dropped when unused, and '&'
// resolves to exactly what the flattened selector said.
function splitStyles(styles) {
  const base = {}
  const utils = {}
  for (const [k, v] of Object.entries(styles)) {
    if (/^\\.[a-z]/.test(k)) {
      utils[k] = v
      continue
    }
    // Every branch of the selector list has to lead with the same class, or
    // nesting changes what it matches: a list where only the first branch is
    // rewritten gets the parent prepended to the others as well, turning
    // :where(.swap-rotate) :where(.swap-indeterminate) into a rule that wants
    // a swap-rotate inside a swap-rotate.
    const LEAD = /^:where\\(\\s*(\\.[a-z][\\w-]*)\\s*\\)/
    const parts = splitTopLevelCommas(k).map(part => part.trim())
    const leads = parts.map(part => LEAD.exec(part))
    const classes = new Set(leads.map(lead => lead && lead[1]))
    if (leads.every(Boolean) && classes.size === 1) {
      const cls = leads[0][1]
      const nested = parts.map((part, i) => ':where(&)' + part.slice(leads[i][0].length)).join(', ')
      utils[cls] = { ...(utils[cls] || {}), [nested]: v }
      continue
    }
    base[k] = v
  }
  return { base, utils }
}

// Sort utilities so base classes (shorter selectors) come before modifier/variant
// classes (longer selectors). This ensures modifier styles are defined later in the
// generated CSS and always win over base styles on same-specificity conflicts —
// e.g. tabs-vertical's display:grid must override tabs's display:flex.
function sortUtils(obj) {
  return Object.fromEntries(
    Object.entries(obj).sort((a, b) => a[0].length - b[0].length || a[0].localeCompare(b[0]))
  )
}

// Split a comma-separated selector list by top-level commas (ignores commas inside parentheses)
function splitTopLevelCommas(str) {
  const parts = []
  let depth = 0, start = 0
  for (let i = 0; i < str.length; i++) {
    if (str[i] === '(') depth++
    else if (str[i] === ')') depth--
    else if (str[i] === ',' && depth === 0) {
      parts.push(str.slice(start, i))
      start = i + 1
    }
  }
  parts.push(str.slice(start))
  return parts
}

// Scope one part of a comma-separated selector list to rootSelector.
// Returns an array of replacement selectors.
// [data-theme] selectors become compound with rootSelector so theme variables
// only apply when data-theme is set directly on the root element — no ancestor
// inheritance, which would break the isolation guarantee of the root option.
function scopeThemePart(part, rootSelector) {
  const t = part.trimStart()
  const lead = part.slice(0, part.length - t.length)
  if (t.startsWith(rootSelector)) return [part]
  if (t.startsWith(':is([data-theme')) {
    const values = []
    const re = /\\[data-theme=["']([^"']+)["']\\]/g
    let m
    while ((m = re.exec(t)) !== null) values.push(m[1])
    return values.map(function(v) { return lead + rootSelector + '[data-theme="' + v + '"]' })
  }
  if (/^\\[data-theme=/.test(t)) {
    const m = t.match(/^\\[data-theme=["']([^"']+)["']\\]/)
    if (m) return [lead + rootSelector + '[data-theme="' + m[1] + '"]']
  }
  if (t.startsWith('[data-theme]')) {
    return [lead + rootSelector + '[data-theme]']
  }
  return [part]
}

// Recursively remap :root and scope [data-theme] selectors to a custom root selector
function remapRoot(obj, rootSelector) {
  if (!rootSelector || rootSelector === ":root") return obj
  return Object.fromEntries(
    Object.entries(obj).map(([k, v]) => {
      let newKey = k.replace(/:root\\b/g, rootSelector)
      if (!newKey.startsWith('@')) {
        newKey = splitTopLevelCommas(newKey).flatMap(function(part) {
          return scopeThemePart(part, rootSelector)
        }).join(',')
      }
      const newVal = (v && typeof v === "object") ? remapRoot(v, rootSelector) : v
      return [newKey, newVal]
    })
  )
}

export default plugin.withOptions(
  (options = {}) => ({ addBase, addUtilities, matchUtilities, theme }) => {
    const {
      prefix    = "",
      reset     = true,
      root      = ":root",
      logs      = true,
      themes    = Object.keys(THEMES),
      include   = [],
      exclude   = [],
      classicTheme = false,
    } = typeof options === "string" ? {} : (options || {})

    const p = prefix ? prefix + "-" : ""

    const shouldInclude = (name) => {
      if (include.length > 0 && exclude.length > 0) return include.includes(name) && !exclude.includes(name)
      if (include.length > 0) return include.includes(name)
      if (exclude.length > 0) return !exclude.includes(name)
      return true
    }

    if (logs) {
      const d = "\\x1b[2m", r = "\\x1b[0m"
      const badge = "\\x1b[46m\\x1b[30m frutjam \\x1b[0m"
      console.log("\\n" + badge + "  " + d + "v${version}" + r + "\\n")
    }

    // Base
    addBase(remapRoot(reset ? BASE_REBOOT : BASE_TOKENS, root))

    // Themes
    const activeThemes = Array.isArray(themes) ? themes : [themes]
    for (const [name, styles] of Object.entries(THEMES)) {
      if (activeThemes.includes(name)) addBase(remapRoot(styles, root))
    }
    if (classicTheme === true || classicTheme === "true") {
      addBase(remapRoot(CLASSIC_THEME, root))
      if (logs) console.warn("frutjam: frutjam-classic is deprecated and will be removed in 4.0. It does not meet WCAG AA; move to snowberry / darkberry (data-theme=\\"light\\" / \\"dark\\").")
    }

    // Components — class selectors via addUtilities (enables lg:/hover:/etc. variants),
    // non-class rules (e.g. @container, @keyframes) via addBase
    for (const [name, styles] of Object.entries(COMPONENTS)) {
      if (shouldInclude(name)) {
        const s = p ? addPrefix(styles, p) : styles
        const { base, utils } = splitStyles(s)
        if (Object.keys(base).length) addBase(base)
        if (Object.keys(utils).length) addUtilities(sortUtils(utils))
      }
    }

    // Utilities — same split: class selectors via addUtilities, rest via addBase
    for (const [name, styles] of Object.entries(UTILITIES)) {
      if (shouldInclude(name)) {
        const s = p ? addPrefix(styles, p) : styles
        const { base, utils } = splitStyles(s)
        if (Object.keys(base).length) addBase(base)
        if (Object.keys(utils).length) addUtilities(sortUtils(utils))
      }
    }

    // Text-color semantic overrides — use matchUtilities to override theme-generated text-{color}.
    // addUtilities() cannot override theme utilities; matchUtilities() with explicit values can.
    if (Object.keys(TEXT_COLOR_OVERRIDES).length) {
      const values = Object.fromEntries(
        Object.entries(TEXT_COLOR_OVERRIDES).map(([cls, style]) => [cls.slice('.text-'.length), style.color])
      )
      matchUtilities({ text: (value) => ({ color: value }) }, { values })
    }
  },
  () => ({
    theme: {
      extend: {
        colors: THEME_CONFIG,
        boxShadow: SHADOW_CONFIG
      }
    }
  })
)
`

writeDist(join(distDir, "plugin.js"), pluginJs)

console.log(`\n🎉 Plugin build complete!`)
