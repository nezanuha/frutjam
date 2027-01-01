/**
 * Build parity: frutjam/postcss and @plugin "frutjam" emit the same CSS.
 *
 * The PostCSS plugin hands frutjam's source to the consumer's Tailwind; the
 * Tailwind plugin (dist/plugin.js) carries every module precompiled into
 * CSS-in-JS and registers it through addBase / addUtilities / addVariant.
 * Two pipelines, one library: anything one of them drops, reorders into
 * another layer or spells differently is a bug in one of them.
 *
 * Each case compiles the whole library both ways with the same options and
 * the same class list (every class in src, frutjam's theme utilities, and
 * utilities under every custom variant), flattens both outputs rule by rule
 * and compares them by what the cascade does with them (scripts/lib/parity.mjs).
 * A missing or extra rule, a rule in another layer, or a missing or
 * differing declaration fails, with the list of them.
 *
 * Reads dist/plugin.js as built: after a change in src, run
 * `npm run build:plugin` first.
 */
import { test } from "node:test"
import assert from "node:assert/strict"
import { compileBoth, diffBuilds, compareDecls } from "./lib/parity.mjs"
import { ROOT } from "./lib/chrome.mjs"

function report(d) {
  const sections = [
    ["only in frutjam/postcss", d.missing],
    ["only in @plugin \"frutjam\"", d.extra],
    ["in another cascade layer", d.layers],
    ["declarations differ", d.decls],
  ].filter(([, list]) => list.length)
  return sections.map(([title, list]) =>
    `${title} (${list.length}):\n  ${list.slice(0, 25).join("\n  ")}${list.length > 25 ? `\n  … ${list.length - 25} more` : ""}`).join("\n\n")
}

// `themes` is left out on purpose: it is not the same option in the two
// builds (a list of built-in themes for the plugin, custom theme definitions
// for the PostCSS plugin).
const CASES = [
  {},
  { prefix: "fj" },
  { reset: false, root: "#app" },
  { classicTheme: true },
  { exclude: "checkbox, table" },
  { include: "button, radio, rich-text", prefix: "ui" },
  // names as the docs write them, a list without quotes, and as one string
  { "dark-themes": ["ocean", "acme-dark"] },
  { "dark-themes": "ocean", root: "#app", prefix: "fj" },
]

for (const options of CASES) {
  test(`same CSS from both builds: ${JSON.stringify(options)}`, async () => {
    const out = await compileBoth(ROOT, options)
    assert.ok(out.postcss.length > 10000 && out.plugin.length > 10000, "both builds produced CSS")
    // a name both builds ignore would be no difference
    for (const name of [options["dark-themes"] ?? []].flat()) {
      for (const [build, css] of Object.entries(out)) assert.ok(new RegExp(`\\[data-theme="?${name}"?\\]`).test(css), `${build}: dark-themes does not reach dark: with ${name}`)
    }
    const d = diffBuilds(out.postcss, out.plugin)
    const count = d.missing.length + d.extra.length + d.layers.length + d.decls.length
    assert.equal(count, 0, `frutjam/postcss and @plugin "frutjam" differ:\n\n${report(d)}\n\n(dist stale? npm run build:plugin)`)
  })
}

// The comparison itself: what it must let through, and what it must not.
const decls = (css) => css.split(";").map(s => s.trim()).filter(Boolean).map(s => {
  const i = s.indexOf(":")
  return { prop: s.slice(0, i).trim(), value: s.slice(i + 1).trim() }
})

test("the comparison ignores what the cascade ignores", () => {
  // a declaration overridden later in the same rule
  assert.equal(compareDecls(decls("--h: 1rem; color: red; --h: 2rem"), decls("--h: 2rem; color: red")), null)
  assert.equal(compareDecls(decls("font-size: var(--a); line-height: 1; font-size: var(--b)"), decls("font-size: var(--b); line-height: 1")), null)
  assert.equal(compareDecls(decls('content: var(--tw-content); content: ""'), decls('content: ""')), null)
  // a repeat, and the order of unrelated properties
  assert.equal(compareDecls(decls("display: table; color: red"), decls("color: red; display: table; display: table")), null)
})

test("the comparison catches what changes rendering", () => {
  // a fallback the plugin keeps only the last value of
  assert.ok(compareDecls(decls("height: 100vh; height: 100dvh"), decls("height: 100dvh")))
  assert.ok(compareDecls(decls("color: red; color: color-mix(in oklab, red 50%, blue)"), decls("color: color-mix(in oklab, red 50%, blue)")))
  // a different or missing value
  assert.ok(compareDecls(decls("color: var(--a)"), decls("color: var(--b)")))
  assert.ok(compareDecls(decls("color: red; padding: 0"), decls("color: red")))
  // a shorthand and its longhand in the other order
  assert.ok(compareDecls(decls("border: 1px solid; border-color: red"), decls("border-color: red; border: 1px solid")))
  // a rule in another layer, or missing
  const a = "@layer utilities { .x { color: red } } @layer base { .y { color: red } }"
  assert.equal(diffBuilds(a, "@layer base { .y { color: red } } @layer utilities { .x { color: red } }").layers.length, 0)
  assert.equal(diffBuilds(a, "@layer base { .x { color: red } .y { color: red } }").layers.length, 1)
  assert.equal(diffBuilds(a, "@layer utilities { .x { color: red } }").missing.length, 1)
  // the plugin can only nest @layer theme under base, which is the same place
  assert.equal(diffBuilds("@layer theme { :root { --c: red } }", "@layer base { @layer theme { :root { --c: red } } }").layers.length, 0)
})
