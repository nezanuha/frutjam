/**
 * Overriding a Frutjam class from the project's own CSS.
 *
 * The documented way (docs/configuration, "Override a component") is a plain
 * rule in @layer utilities, written after @plugin "frutjam": Tailwind writes
 * the utilities it generates, Frutjam's among them, where @import "tailwindcss"
 * put them, and the project's own @layer utilities block follows, so at equal
 * specificity the project's declarations win, whatever properties each side
 * sets. This test holds both builds to that, for a base class, a size, a color
 * and a modifier, with overrides that mix real and custom properties.
 *
 * A second @utility of the same name is not that: Tailwind sorts the two rules
 * by the properties they set, so whether the override comes after depends on
 * them (one that sets font-size sorts before a Frutjam size class that sets
 * only custom properties). No plugin can reorder that without also moving its
 * rules against Tailwind's own utilities, so it is documented, not promised.
 *
 * Reads dist/plugin.js as built: after a change in src, run
 * `npm run build:plugin` first.
 */
import { test } from "node:test"
import assert from "node:assert/strict"
import postcss from "postcss"
import tailwindcss from "@tailwindcss/postcss"
import { fileURLToPath, pathToFileURL } from "node:url"
import { join } from "node:path"

const ROOT = fileURLToPath(new URL("..", import.meta.url))
const CLASSES = ["btn", "btn-sm", "btn-primary", "input-lg", "card-sm", "badge-outline"]
const OVERRIDES = `
@layer utilities {
  .btn { --who: project; letter-spacing: 0.02em; }
  .btn-sm { --who: project; --btn--padding-inline: 0.5rem; font-size: 11px; }
  .btn-primary { --who: project; --color-btn: oklch(0.5 0.2 30); }
  .input-lg { --who: project; font-size: 30px; }
  .card-sm { --who: project; padding: 2px; }
}
.badge-outline { --who: project; border-width: 2px; }
`

async function compile(build) {
  const head = `@import "tailwindcss" source(none);\n@source inline("${CLASSES.join(" ")} input card badge");\n`
  const { default: frutjam } = await import(pathToFileURL(join(ROOT, "index.js")).href)
  const plugins = build === "postcss" ? [frutjam({ logs: false }), tailwindcss({ base: ROOT, optimize: false })] : [tailwindcss({ base: ROOT, optimize: false })]
  const at = build === "postcss" ? `@plugin "frutjam";` : `@plugin "${pathToFileURL(join(ROOT, "dist/plugin.js")).href}" { logs: false; }`
  return (await postcss(plugins).process(`${head}${at}\n${OVERRIDES}`, { from: join(ROOT, `order-${build}.css`) })).css
}

for (const build of ["postcss", "plugin"]) {
  test(`a project's own rules for a Frutjam class come after Frutjam's (${build === "postcss" ? "frutjam/postcss" : "@plugin \"frutjam\""})`, async () => {
    const css = await compile(build)
    const seen = new Map(CLASSES.map(c => [`.${c}`, { frutjam: -1, project: -1 }]))
    let i = 0
    postcss.parse(css).walkRules(rule => {
      i++
      const entry = seen.get(rule.selector)
      if (!entry || rule.parent.type === "rule") return
      const own = rule.some(n => n.type === "decl" && n.prop === "--who")
      if (own) entry.project = i
      else entry.frutjam = i
    })
    for (const [sel, { frutjam, project }] of seen) {
      assert.ok(frutjam > 0, `${sel}: Frutjam's rule is in the build`)
      assert.ok(project > 0, `${sel}: the project's rule is in the build`)
      assert.ok(project > frutjam, `${sel}: the project's rule comes after Frutjam's`)
    }
  })
}
