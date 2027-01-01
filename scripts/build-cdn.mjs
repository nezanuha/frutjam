import postcss from "postcss"
import tailwindcss from "@tailwindcss/postcss"
import autoprefixer from "autoprefixer"
import cssnano from "cssnano"
import frutjam, { buildUtilityMap, resolveCopy } from "../index.js"
import { writeFileSync, mkdirSync, readFileSync, readdirSync, statSync, existsSync } from "fs"
import { fileURLToPath } from "url"
import { dirname, join, basename, extname } from "path"

const __filename = fileURLToPath(import.meta.url)
const __dir = dirname(__filename)
const rootDir = join(__dir, "..")
const srcDir = join(rootDir, "src")

const pkg = JSON.parse(readFileSync(join(rootDir, "package.json"), "utf8"))
const version = pkg.version
const year = new Date().getFullYear()

const banner = `/*! frutjam v${version} (c) ${year} Nezanuha | Released under the MIT License | https://frutjam.com */\n`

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

/*
 * `@theme inline` emits passthrough declarations like `--color-base-soft:
 * var(--color-base-soft)`. A custom property defined as itself is a cycle, so
 * it computes to nothing, and whichever rule comes last wins. In the full
 * bundle those land before the themes and are harmlessly overridden; in a
 * standalone file they land after, and every colour token goes empty.
 * They never carry a value, so dropping them is safe in both.
 */
function stripSelfReferences(css) {
  return css.replace(/(--[\w-]+)\s*:\s*var\(\s*\1\s*\)\s*(;|(?=\}))/g, "")
}

/*
 * `@theme inline` also emits `--color-primary: var(--color-primary-500)`, while
 * the themes emit `--color-primary-500: var(--color-primary)`. Together those
 * are a two step cycle, so both sides compute to nothing. The full bundle gets
 * away with it because Tailwind puts this block first and the real theme last.
 * A standalone file has no such luck, and the themes already define every one
 * of these directly, so the block is removed rather than reordered.
 */
function stripThemeInlinePassthrough(css) {
  return css.replace(/:host,:root\{[^}]*\}/g, (block) =>
    /--color-[\w-]+:var\(--color-[\w-]+-500\)/.test(block) ? "" : block)
}

function extractUtilityNames(css) {
  const names = []
  const re = /@utility\s+([\w-]+\*?)\s*\{/g
  let m
  while ((m = re.exec(css)) !== null) names.push(m[1])
  return [...new Set(names)]
}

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

// @custom-variant is a compile-time Tailwind directive — strip any that survive compilation
function stripCustomVariants(css) {
  const root = postcss.parse(css)
  root.walkAtRules("custom-variant", node => node.remove())
  return root.toString()
}

async function runTailwind(css, base = rootDir) {
  const result = await postcss([tailwindcss({ base }), autoprefixer()]).process(css, {
    from: join(base, "index.css"),
  })
  return stripCustomVariants(result.css)
}

async function runPostCSS(css) {
  const result = await postcss([autoprefixer()]).process(css, { from: undefined })
  return result.css
}

async function minify(css) {
  const result = await postcss([
    // cssnano 10 runs the default preset unless told otherwise, and takes
    // plugin settings under `options` (9 took ["default", { ... }]).
    cssnano({ options: { discardComments: { removeAll: false } } })
  ]).process(css, { from: undefined })
  return result.css
}

function writeDist(filePath, content) {
  mkdirSync(dirname(filePath), { recursive: true })
  writeFileSync(filePath, banner + content)

  /*
   * TypeScript resolves `import 'frutjam/css'` through the exports map and
   * finds no declaration, so it reports the module as missing. A project's
   * usual `*.css` ambient types do not help, because the specifier has no
   * extension on it. An empty declaration beside each stylesheet is what
   * swiper and the rest ship for the same reason.
   */
  if (filePath.endsWith(".css")) writeFileSync(`${filePath}.d.ts`, "export {};\n")

  const rel = filePath.replace(rootDir + "/", "").replace(rootDir + "\\", "")
  console.log(`  ✓ ${rel}`)
}

// ── Context CSS (compile-time only — no output, used to compile @variant/@utility) ──

// Collect ALL @custom-variant definitions from base + every component's variants.css
// Required because some components use variants defined in sibling components (e.g. rating uses
// checked-or-aria-checked defined in checkbox). In a full build all variants are present; in
// per-component builds we must provide them explicitly so @variant references don't fail.
function collectAllVariants() {
  const parts = [
    resolveImports(readFile(join(srcDir, "base/variants.css")), join(srcDir, "base")),
    resolveImports(readFile(join(srcDir, "theme/variants.css")), join(srcDir, "theme")),
  ]
  // Scan every component folder for a variants.css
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


// Tailwind's default breakpoints — needed so @variant sm/md/lg compile inside @utility blocks.
// We define only these (not the full theme) so no Tailwind color/font vars pollute component files.
const BREAKPOINTS_CSS = `@theme {
  --breakpoint-sm: 40rem;
  --breakpoint-md: 48rem;
  --breakpoint-lg: 64rem;
  --breakpoint-xl: 80rem;
  --breakpoint-2xl: 96rem;
}`

// Build a single module (component or utility) through Tailwind.
// Does NOT use @import "tailwindcss" — that would emit Tailwind's theme and, without source(none),
// Tailwind's standard utilities (.flex, .grid, .container, etc.) from scanned HTML.
// Instead: declare layers + define only breakpoints + safelist our @utility names.
// Output is ONLY the component's compiled CSS classes — no Tailwind base or theme.
async function buildModule(cssContent) {
  const utilityNames = extractUtilityNames(cssContent)
  if (utilityNames.length === 0) {
    return runPostCSS(cssContent)
  }
  const safelist = utilityNames.join(" ")
  const input = [
    `@import "tailwindcss/utilities" source(none);`,
    `@source inline("${safelist}");`,
    BREAKPOINTS_CSS,
    ALL_VARIANTS_CSS,
    cssContent,
  ].join("\n")
  return (await runTailwind(input, srcDir)).trim()
}

// ── Registry ──────────────────────────────────────────────────────────────────

const REGISTRY = buildRegistry()
const distDir = join(rootDir, "dist")

// Pre-built utility map — used to resolve @copy references across components/utilities
const FULL_CONTEXT_MAP = buildUtilityMap(
  [...Object.values(REGISTRY.components), ...Object.values(REGISTRY.utilities)]
    .map(p => resolveImports(readFile(p), dirname(p))).join("\n")
)

// ── 1. Full bundle ────────────────────────────────────────────────────────────

console.log(`\nBuilding frutjam v${version} CDN files...\n[full bundle]`)

const resolved = await postcss([frutjam({ logs: false })]).process("", { from: undefined })
const allSafelist = extractUtilityNames(resolved.css).join(" ")

/*
 * The theme's keys for one kind of utility are names of Frutjam's own too:
 * text-muted, text-code-keyword, bg-raised, rounded-box, shadow-floating.
 * (--color-* is not: it makes Tailwind's color utilities, bg-primary-100 and
 * several hundred more.)
 */
const PREFIX = { "text-color": "text", "background-color": "bg", radius: "rounded", shadow: "shadow" }
const themeUtilities = [...readFile(join(srcDir, "theme/base.css")).matchAll(/^\s*--(text-color|background-color|radius|shadow)-([\w-]+):/gm)]
  .map(([, kind, name]) => `${PREFIX[kind]}-${name}`).join(" ")

/*
 * Every class of Frutjam, components and utilities, and none of Tailwind's. A
 * linked stylesheet reads no markup, so it could only ever carry a guess at
 * which of Tailwind's a page needs; a page that wants them loads Tailwind's
 * browser build next to this file (docs, Installation), which makes the ones
 * it uses. This file keeps Tailwind's layers for that: both put their classes
 * in the utilities layer, and Tailwind's come later, so p-8 wins over a card.
 *
 * source(none) keeps the list the whole of it. Without it Tailwind reads every
 * file in the repository, and the published file changed with each edit of a
 * docs page.
 */
const fullInput = `@import "tailwindcss" source(none);\n@source inline("${allSafelist} ${themeUtilities}");`
const fullResult = await postcss([
  frutjam({ logs: false }),
  tailwindcss(),
  autoprefixer(),
]).process(fullInput, { from: join(rootDir, "index.css") })

writeDist(join(distDir, "frutjam.min.css"), await minify(fullResult.css))

// ── 2. Base ───────────────────────────────────────────────────────────────────

console.log("\n[base]")

// reboot.css already imports variants.css + tokens.css — just resolve and compile
// theme/base.css provides @theme inline (compile-time) + default theme CSS vars
const baseCssRaw = [
  resolveImports(readFile(join(srcDir, "base/reboot.css")), join(srcDir, "base")),
  resolveImports(readFile(join(srcDir, "theme/base.css")), join(srcDir, "theme")),
].join("\n")

// Run through Tailwind so @custom-variant / @theme inline compile away correctly
const baseCompiled = await runTailwind(baseCssRaw)
writeDist(join(distDir, "base.css"), stripThemeInlinePassthrough(stripSelfReferences(await minify(baseCompiled))))

// ── 3. Themes ─────────────────────────────────────────────────────────────────

console.log("\n[themes]")

for (const theme of ["darkberry", "snowberry"]) {
  const css = readFile(join(srcDir, `theme/default/${theme}.css`))
  // Plain CSS — @layer theme + CSS vars, no Tailwind syntax
  const compiled = await runPostCSS(css)
  writeDist(join(distDir, `themes/${theme}.css`), await minify(compiled))
}

// Deprecated 2.x palette: a standalone file someone links on purpose
// (frutjam/css/themes/frutjam-classic). It stays out of every bundle below.
writeDist(
  join(distDir, "themes/frutjam-classic.css"),
  await minify(await runPostCSS(readFile(join(srcDir, "theme/legacy/frutjam-classic.css")))),
)

// ── 4. Components ─────────────────────────────────────────────────────────────

console.log("\n[components]")

for (const [name, filePath] of Object.entries(REGISTRY.components)) {
  const raw = resolveImports(readFile(filePath), dirname(filePath))
  const css = resolveCopy(raw, FULL_CONTEXT_MAP)
  const compiled = await buildModule(css)
  writeDist(join(distDir, `components/${name}.css`), await minify(compiled))
}

// ── 5. Utilities ──────────────────────────────────────────────────────────────

console.log("\n[utilities]")

for (const [name, filePath] of Object.entries(REGISTRY.utilities)) {
  const raw = resolveImports(readFile(filePath), dirname(filePath))
  const css = resolveCopy(raw, FULL_CONTEXT_MAP)
  const compiled = await buildModule(css)
  writeDist(join(distDir, `utilities/${name}.css`), await minify(compiled))
}

// ── 6. Components bundle, without Tailwind's reset and layers ─────────────────
//
// What `import 'frutjam/css'` gives a bundler. The same classes as
// frutjam.min.css, but outside the cascade layers and without Tailwind's reset
// and theme, so .btn and .card work next to UnoCSS, plain CSS, or nothing at
// all.

console.log("\n[components bundle]")

const stripBanners = (css) => css.replace(/\/\*![\s\S]*?\*\/\s*/g, "")

const bundleParts = [
  readFile(join(distDir, "base.css")),
  ...["snowberry", "darkberry"].map((t) => readFile(join(distDir, `themes/${t}.css`))),
  ...Object.keys(REGISTRY.components).sort().map((n) => readFile(join(distDir, `components/${n}.css`))),
  ...Object.keys(REGISTRY.utilities).sort().map((n) => readFile(join(distDir, `utilities/${n}.css`))),
].map(stripBanners)

writeDist(join(distDir, "frutjam.components.css"), await minify(bundleParts.join("\n")))

console.log(`\n🎉 CDN build complete!`)
