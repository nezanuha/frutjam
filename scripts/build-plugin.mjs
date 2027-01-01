import postcss from "postcss"
import postcssJs from "postcss-js"
import tailwindcss from "@tailwindcss/postcss"
import { buildUtilityMap, resolveCopy, applyPrefix, darkThemeNames, addThemeNames } from "../index.js"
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

/*
 * The same variants for the consumer's markup. The PostCSS build hands every
 * @custom-variant to the consumer's Tailwind along with the components, so
 * `dark:bg-primary` there means frutjam's data-theme dark, and
 * `checked-or-aria-checked:…` exists at all; a plugin has to register them
 * with addVariant(), or Tailwind's built-in dark (prefers-color-scheme) is
 * all the plugin build ever had. Each definition becomes the object form
 * addVariant() accepts ({ selector: "@slot" }, nested at-rules as keys).
 * owners: the components whose variants.css defines it (prefixed and dropped
 * with them, as in the PostCSS build); null for the base and theme ones.
 */
function variantToObject(node) {
  const kids = (node.nodes ?? []).filter(n => n.type !== "comment")
  if (kids.length === 1 && kids[0].type === "atrule" && kids[0].name === "slot") return "@slot"
  const obj = {}
  for (const n of kids) {
    if (n.type === "atrule" && n.name === "slot") obj["@slot"] = {}
    else if (n.type === "rule") obj[n.selector.replace(/\s+/g, " ").trim()] = variantToObject(n)
    else if (n.type === "atrule") obj[`@${n.name} ${n.params}`.trim()] = variantToObject(n)
    else throw new Error(`variant body: unexpected ${n.type} ${n.toString()}`)
  }
  return obj
}

function collectVariantDefinitions() {
  const sources = [
    [null, join(srcDir, "base/variants.css")],
    [null, join(srcDir, "theme/variants.css")],
    // a component's variants exist for the consumer only if its base.css
    // imports them, as in the PostCSS build (divider's are not imported)
    ...readdirSync(join(srcDir, "components"))
      .filter(name => existsSync(join(srcDir, "components", name, "variants.css")))
      .filter(name => /@import\s+["']\.\/variants\.css["']/.test(readFile(join(srcDir, "components", name, "base.css"))))
      .map(name => [name, join(srcDir, "components", name, "variants.css")]),
  ]
  const variants = {}
  for (const [owner, file] of sources) {
    postcss.parse(readFile(file)).walkAtRules("custom-variant", node => {
      const m = /^([\w-]+)\s*(?:\(([\s\S]*)\))?\s*$/.exec(node.params.trim())
      if (!m) throw new Error(`cannot read @custom-variant ${node.params}`)
      const [, name, selector] = m
      const def = selector
        ? { [`${selector.replace(/\s+/g, " ").trim()}`]: "@slot" }
        : variantToObject(node)
      const seen = variants[name]
      if (seen && JSON.stringify(seen.def) !== JSON.stringify(def)) throw new Error(`@custom-variant ${name} is defined twice, differently`)
      variants[name] = { def, owners: owner === null ? null : [...(seen?.owners ?? []), owner] }
    })
  }
  return variants
}

const VARIANTS = collectVariantDefinitions()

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

/*
 * @custom-variant is a compile-time directive: the variants are registered
 * with addVariant() instead (see VARIANTS below), so the definitions go.
 *
 * Everything else stays. The @property rules (frutjam's own --countdown-value,
 * and the --tw-* ones Tailwind registers for the utilities a module applies)
 * and the @layer properties fallback that gives those --tw-* variables their
 * initial values where @property is unsupported used to be stripped here, on
 * the assumption that the consumer's Tailwind emits them as well. It does
 * not: Tailwind registers properties only for utilities it generates itself,
 * never for CSS a plugin hands it, so the countdown lost its animation and
 * every `before:`/`after:` rule its registered `content`.
 *
 * No autoprefixer either. The consumer's Tailwind prefixes the whole
 * stylesheet on its own (Lightning CSS, per their browser targets), as it
 * does for the PostCSS build; prefixing here added rules that build never
 * had (::-moz-placeholder), rewrote @supports conditions, and turned
 * -o-object-fit into "oobject-fit" on the way through postcss-js.
 */
function stripTailwindInternals(css) {
  const root = postcss.parse(css)
  root.walkAtRules("custom-variant", node => node.remove())
  return root.toString()
}

async function runTailwind(css, base = rootDir) {
  const result = await postcss([tailwindcss({ base })]).process(css, {
    from: join(base, "index.css"),
  })
  return stripTailwindInternals(result.css)
}

async function runPostCSS(css) {
  return postcss.parse(css).toString()
}

/*
 * Build a single module through Tailwind (no full @import "tailwindcss" — just
 * utilities layer), under a throwaway prefix. Asking Tailwind for "table" or
 * "mask-circle" also generates its own utility of that name, and that rule
 * used to be baked into frutjam's object: under prefix: "fj" the plugin's
 * fj-table carried Tailwind's display: table and fj-mask-circle its
 * --tw-mask-radial-shape, which the PostCSS build never has. Unprefixed it
 * went unnoticed only because the consumer's Tailwind adds the same rule to
 * .table anyway. The prefix is the one the PostCSS build applies (so @apply
 * and variant bodies resolve the same way) and comes off again afterwards.
 */
const BUILD_SCOPE = "fjbuildscope"

async function buildModule(cssContent) {
  const scoped = applyPrefix(cssContent, BUILD_SCOPE)
  const utilityNames = extractUtilityNames(scoped)
  if (utilityNames.length === 0) {
    return runPostCSS(cssContent)
  }
  const safelist = utilityNames.join(" ")
  const input = [
    `@import "tailwindcss/utilities" source(none);`,
    `@source inline("${safelist}");`,
    BREAKPOINTS_CSS,
    ALL_VARIANTS_CSS,
    scoped,
  ].join("\n")
  const css = (await runTailwind(input, srcDir)).trim()
  if (css.includes(BUILD_SCOPE + "-") === false) throw new Error("buildModule: expected scoped class names in the output")
  return css.replaceAll("." + BUILD_SCOPE + "-", ".")
}

// ── CSS → JS object conversion ───────────────────────────────────────────────

// postcss-js returns camelCase keys (e.g. WebkitMaskSize → webkit-mask-size)
// We need kebab-case with proper vendor prefix dashes
function transformKeys(obj) {
  if (typeof obj !== "object" || obj === null) return obj
  // postcss-js gives a property written twice in one rule as an array of its
  // values, in order. Tailwind's addBase()/addUtilities() take arrays and
  // emit one declaration per value, so a fallback (-moz-fit-content, then
  // fit-content; a color, then the same color through color-mix()) stays
  // where the PostCSS build has it. This used to keep only the last value.
  if (Array.isArray(obj)) return obj.map(transformKeys)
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

// 2. Themes, in the order of theme/default/base.css: data-theme="system" is in
//    both, and under a custom root selector only the order says dark wins.
console.log("\n[themes]")
const THEMES = {}
for (const theme of ["snowberry", "darkberry"]) {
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
const CLASSIC_THEME = hoistBaseLayer(cssToJsObject(await runPostCSS(readFile(join(srcDir, "theme/legacy/frutjam-classic.css")))))
writeDist(join(distDir, "themes/frutjam-classic/object.js"), `export default ${toJSON(CLASSIC_THEME)};\n`)
writeDist(join(distDir, "themes/frutjam-classic/index.js"), [
  `// Deprecated: the 2.x palette, removed in 5.0. Does not meet WCAG AA.`,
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
  `  return sel.replace(/\\.((?:\\\\.|[\\w-])+)/g, (_, name) => "." + prefix + name)`,
  `}`,
  ``,
  `export function addPrefix(obj, prefix) {`,
  `  if (!prefix) return obj`,
  `  return Object.fromEntries(`,
  `    Object.entries(obj).map(([key, value]) => {`,
  `      const newKey = key.startsWith("@") ? key : prefixClassesInSelector(key, prefix)`,
  `      const newValue = Array.isArray(value)`,
  `        ? value.map(v => (v && typeof v === "object") ? addPrefix(v, prefix) : v)`,
  `        : (value && typeof value === "object") ? addPrefix(value, prefix) : value`,
  `      return [newKey, newValue]`,
  `    })`,
  `  )`,
  `}`,
  ``,
].join("\n"))

// 6. Theme config — the @theme inline block of theme/base.css, replicated in
//    plugin.withOptions config so users don't need @import "frutjam/theme" for
//    the color utilities (bg-base-200, text-primary, border-strong …).
//    Each theme namespace is a Tailwind config key: --color-* is colors,
//    --text-color-* textColor (text-{role} is the contrast-safe -text color,
//    with any variant or opacity modifier), --background-color-* backgroundColor,
//    and so on. A key in a per-utility namespace makes only that utility:
//    --text-color-muted gives text-muted and no bg-muted, and the bare base
//    key lives in every namespace but text's, so text-base stays Tailwind's
//    font size.
const THEME_NAMESPACES = {
  "--color-": "colors",
  "--text-color-": "textColor",
  "--background-color-": "backgroundColor",
  "--border-color-": "borderColor",
  "--divide-color-": "divideColor",
  "--outline-color-": "outlineColor",
  "--ring-color-": "ringColor",
  "--ring-offset-color-": "ringOffsetColor",
  "--box-shadow-color-": "boxShadowColor",
  "--drop-shadow-color-": "dropShadowColor",
  "--text-shadow-color-": "textShadowColor",
  "--text-decoration-color-": "textDecorationColor",
  "--caret-color-": "caretColor",
  "--accent-color-": "accentColor",
  "--placeholder-color-": "placeholderColor",
  "--fill-": "fill",
  "--stroke-": "stroke",
  // shadow-raised, shadow-floating, shadow-overlay
  "--shadow-": "boxShadow",
  // rounded-field
  "--radius-": "borderRadius",
}
const THEME_EXTEND = (() => {
  const prefixes = Object.keys(THEME_NAMESPACES).sort((a, b) => b.length - a.length)
  const extend = {}
  postcss.parse(readFile(join(srcDir, "theme/base.css"))).walkAtRules("theme", node => {
    if (!node.params.includes("inline")) return
    node.walkDecls(decl => {
      const prefix = prefixes.find(p => decl.prop.startsWith(p))
      if (!prefix) throw new Error(`theme/base.css: no config key for ${decl.prop}`)
      const key = THEME_NAMESPACES[prefix]
      ;(extend[key] ??= {})[decl.prop.slice(prefix.length)] = decl.value.trim()
    })
  })
  return extend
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

// Deprecated 2.x palette: added only for classicTheme: true, removed in 5.0.
const CLASSIC_THEME = ${toJSON(CLASSIC_THEME)}

const COMPONENTS = ${toJSON(COMPONENTS)}

const UTILITIES = ${toJSON(UTILITIES)}

// Custom variants (dark, hover-enabled, checked-or-aria-checked, …), as
// addVariant() objects. owners null: always registered; otherwise with the
// first of those components that is included, and prefixed with it.
const VARIANTS = ${toJSON(VARIANTS)}

// The dark-themes option, and where its names go in dark: and not-dark:
${darkThemeNames}

${addThemeNames}

function nameThemes(def, names) {
  if (typeof def !== "object") return def
  return Object.fromEntries(Object.entries(def).map(([k, v]) => [addThemeNames(k, names), nameThemes(v, names)]))
}

// Text-color semantic overrides — registered without prefix so they override Tailwind's
// theme-generated text-{color} utilities (which use --color-{color}-500 flat value).
// These use light-dark() for automatic light/dark mode contrast without dark: variants.
const TEXT_COLOR_OVERRIDES = ${toJSON(TEXT_COLOR_OVERRIDES)}

// Theme config key → name → CSS variable (mirrors @theme inline in frutjam/theme)
const THEME_EXTEND = ${toJSON(THEME_EXTEND)}

// Prefix all class selectors in a selector string: ".tab" → ".fj-tab", "& > .tab" → "& > .fj-tab".
// A class name runs to the next character that is not a word character or a
// hyphen, so ".a.b" is two classes; an escape such as "\\." stays inside it.
function prefixClassesInSelector(sel, prefix) {
  return sel.replace(/\\.((?:\\\\.|[\\w-])+)/g, (_, name) => "." + prefix + name)
}

// Prefix class selectors in all keys (top-level and nested), and recurse into values
function addPrefix(obj, prefix) {
  if (!prefix) return obj
  return Object.fromEntries(
    Object.entries(obj).map(([key, value]) => {
      const newKey = key.startsWith("@") ? key : prefixClassesInSelector(key, prefix)
      // an array is one property's values, or one selector's repeated rules
      const newValue = Array.isArray(value)
        ? value.map(v => (v && typeof v === "object") ? addPrefix(v, prefix) : v)
        : (value && typeof value === "object") ? addPrefix(value, prefix) : value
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
//
// The same goes for an at-rule around such a selector. A module that writes
// '@variant motion-reduce' inside '&::after' compiles to
// '@media (prefers-reduced-motion: reduce) { .collapsible-arrow::after {…} }',
// a top-level key that is not a class: in addBase it sat in @layer base, below
// the .collapsible-arrow::after transition in @layer utilities that it exists
// to switch off, so reduced motion never took. A selector in there that leads
// with a class goes back under its own key, the at-rule nested inside it, so
// it follows the declarations it overrides, as it does in the PostCSS build;
// a :where(.cls)-led one goes under .cls as above. The rest stays in base.
const LEAD_WHERE = /^:where\\(\\s*(\\.[a-z][\\w-]*)\\s*\\)/

// The class every branch of a selector list leads with (as :where(.cls)), or null.
function leadingClass(selector, lead) {
  const parts = splitTopLevelCommas(selector).map(part => part.trim())
  const leads = parts.map(part => lead.exec(part))
  const classes = new Set(leads.map(m => m && m[1]))
  if (!leads.every(Boolean) || classes.size !== 1) return null
  return { cls: leads[0][1], nested: parts.map((part, i) => ':where(&)' + part.slice(leads[i][0].length)).join(', ') }
}

function isPlainObject(v) { return v !== null && typeof v === "object" && !Array.isArray(v) }

function mergeInto(target, key, value) {
  if (isPlainObject(target[key]) && isPlainObject(value)) {
    const merged = { ...target[key] }
    for (const [k, v] of Object.entries(value)) mergeInto(merged, k, v)
    target[key] = merged
  } else {
    target[key] = value
  }
}

function splitStyles(styles) {
  const base = {}
  const utils = {}
  for (const [k, v] of Object.entries(styles)) {
    if (/^\\.[a-z]/.test(k)) {
      mergeInto(utils, k, v)
      continue
    }
    if (/^@(media|supports|container)\\b/.test(k) && isPlainObject(v)) {
      const rest = {}
      for (const [sel, body] of Object.entries(v)) {
        if (/^\\.[a-z]/.test(sel)) {
          mergeInto(utils, sel, { [k]: body })
          continue
        }
        const lead = sel.startsWith("@") ? null : leadingClass(sel, LEAD_WHERE)
        if (lead) mergeInto(utils, lead.cls, { [lead.nested]: { [k]: body } })
        else rest[sel] = body
      }
      if (Object.keys(rest).length) mergeInto(base, k, rest)
      continue
    }
    // Every branch of the selector list has to lead with the same class, or
    // nesting changes what it matches: a list where only the first branch is
    // rewritten gets the parent prepended to the others as well, turning
    // :where(.swap-rotate) :where(.swap-indeterminate) into a rule that wants
    // a swap-rotate inside a swap-rotate.
    const lead = leadingClass(k, LEAD_WHERE)
    if (lead) {
      mergeInto(utils, lead.cls, { [lead.nested]: v })
      continue
    }
    mergeInto(base, k, v)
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
      const newVal = Array.isArray(v)
        ? v.map(x => (x && typeof x === "object") ? remapRoot(x, rootSelector) : x)
        : (v && typeof v === "object") ? remapRoot(v, rootSelector) : v
      return [newKey, newVal]
    })
  )
}

export default plugin.withOptions(
  (options = {}) => ({ addBase, addUtilities, addVariant, matchUtilities, theme }) => {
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

    const darkThemes = darkThemeNames(options || {})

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

    // Variants, before anything that could use them
    for (const [name, { def, owners }] of Object.entries(VARIANTS)) {
      if (owners === null) addVariant(name, nameThemes(def, darkThemes))
      else if (owners.some(shouldInclude)) addVariant(name, p ? addPrefix(def, p) : def)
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
      if (logs) console.warn("frutjam: frutjam-classic is deprecated and will be removed in 5.0. It does not meet WCAG AA; move to snowberry / darkberry (data-theme=\\"light\\" / \\"dark\\").")
    }

    // Components, then utilities — class selectors via addUtilities (enables
    // lg:/hover:/etc. variants), non-class rules (@keyframes, @property, the
    // @layer properties fallback) via addBase. Modules share the --tw-*
    // properties Tailwind registered for them: each is emitted once.
    const registered = new Set()
    const addModule = (styles) => {
      const s = p ? addPrefix(styles, p) : styles
      const { base, utils } = splitStyles(s)
      for (const key of Object.keys(base)) {
        if (!key.startsWith("@property ")) continue
        if (registered.has(key)) delete base[key]
        else registered.add(key)
      }
      if (Object.keys(base).length) addBase(base)
      if (Object.keys(utils).length) addUtilities(sortUtils(utils))
    }
    for (const [name, styles] of Object.entries(COMPONENTS)) if (shouldInclude(name)) addModule(styles)
    for (const [name, styles] of Object.entries(UTILITIES)) if (shouldInclude(name)) addModule(styles)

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
      extend: THEME_EXTEND
    }
  })
)
`

writeDist(join(distDir, "plugin.js"), pluginJs)

console.log(`\n🎉 Plugin build complete!`)
