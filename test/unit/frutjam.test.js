import { describe, it, expect, beforeAll } from "vitest"
import postcss from "postcss"
import tailwindcss from "@tailwindcss/postcss"
import frutjam from "frutjam/postcss"

async function build(options = {}) {
  const result = await postcss([
    frutjam(options),
    tailwindcss()
  ]).process(`@import "tailwindcss";`, { from: undefined })
  return result.css
}

// Build once per suite — much faster
let cssNoPrefix
let cssFj
let cssCustomTheme

beforeAll(async () => {
  ;[cssNoPrefix, cssFj, cssCustomTheme] = await Promise.all([
    build(),
    build({ prefix: "fj" }),
    build({
      themes: {
        ocean: {
          "--color-primary": "oklch(60% 0.2 220)",
          "--scheme-color": "light",
        },
        "ocean-dark": {
          "--color-primary": "oklch(65% 0.2 220)",
          "--scheme-color": "dark",
        }
      }
    })
  ])
}, 30000)

describe("no prefix", () => {
  it("generates .btn", () => expect(cssNoPrefix).toContain(".btn {"))
  it("generates .btn-primary", () => expect(cssNoPrefix).toContain(".btn-primary {"))
  it("generates .card", () => expect(cssNoPrefix).toContain(".card {"))
  it("generates .join-item", () => expect(cssNoPrefix).toContain(".join-item {"))
  it("generates .avatar", () => expect(cssNoPrefix).toContain(".avatar {"))
  it("generates .avatar-group", () => expect(cssNoPrefix).toContain(".avatar-group {"))
  it("injects snowberry theme", () => expect(cssNoPrefix).toContain('data-theme="snowberry"'))
  it("injects darkberry theme", () => expect(cssNoPrefix).toContain('data-theme="darkberry"'))
  it("injects --color-primary", () => expect(cssNoPrefix).toContain("--color-primary:"))
})

describe("with prefix fj", () => {
  it("generates .fj-btn", () => expect(cssFj).toContain(".fj-btn {"))
  it("generates .fj-btn-primary", () => expect(cssFj).toContain(".fj-btn-primary {"))
  it("generates .fj-card", () => expect(cssFj).toContain(".fj-card {"))
  it("generates .fj-join-item", () => expect(cssFj).toContain(".fj-join-item {"))
  it("generates .fj-avatar", () => expect(cssFj).toContain(".fj-avatar {"))
  it("generates .fj-avatar-primary", () => expect(cssFj).toContain(".fj-avatar-primary {"))
  it("generates .fj-avatar-group", () => expect(cssFj).toContain(".fj-avatar-group {"))
  it("does NOT generate unprefixed .btn", () => expect(cssFj).not.toContain(".btn {"))
  it("prefixes nested class in :has()", () => expect(cssFj).toContain(".fj-breadcrumb-separator"))
  it("prefixes nested class in avatar-group", () => expect(cssFj).toContain(".fj-avatar-group"))
})

describe("custom themes", () => {
  it("injects ocean theme", () => expect(cssCustomTheme).toContain('[data-theme="ocean"]'))
  it("injects ocean primary color", () => expect(cssCustomTheme).toContain("oklch(60% 0.2 220)"))
  it("injects ocean-dark theme", () => expect(cssCustomTheme).toContain('[data-theme="ocean-dark"]'))
  it("injects ocean-dark scheme", () => expect(cssCustomTheme).toContain("--scheme-color: dark"))
})
// ── Backported fixes (2.x/patch) ────────────────────────────────────────────

async function buildWith(candidates, options = {}) {
  const result = await postcss([frutjam({ logs: false, ...options }), tailwindcss()])
    .process(`@import "tailwindcss" source(none);\n@source inline("${candidates.join(" ")}");`, { from: undefined })
  return result.css
}

// The selector a nested rule applies to, with every & resolved
function fullSelector(node) {
  let rule = node
  while (rule.type !== "rule") rule = rule.parent
  let sel = rule.selector
  for (let p = rule.parent; p && p.type !== "root"; p = p.parent) {
    if (p.type !== "rule") continue
    sel = sel.includes("&") ? sel.replaceAll("&", `:is(${p.selector})`) : `${p.selector} ${sel}`
  }
  return sel
}

function layerOf(node) {
  for (let p = node.parent; p && p.type !== "root"; p = p.parent) {
    if (p.type === "atrule" && p.name === "layer") return p.params
  }
  return null
}

describe("backported fixes", () => {
  let css
  beforeAll(async () => {
    css = await buildWith(["input", "input-disabled", "textarea", "hover:text-primary", "text-primary/70", "dark:text-error", "bg-primary-100"])
  }, 30000)

  it("an enabled input's placeholder is not painted with the disabled color", () => {
    const rules = []
    postcss.parse(css).walkDecls("color", d => {
      if (d.value.includes("--input-disabled--color") && fullSelector(d.parent).includes("placeholder")) rules.push(fullSelector(d.parent))
    })
    expect(rules.length).toBeGreaterThan(0)
    for (const sel of rules) expect(sel).toMatch(/:disabled|input-disabled/)
  })

  it("input and textarea placeholders are 65% of the text color (4.5:1)", () => {
    const placeholders = []
    postcss.parse(css).walkDecls("color", d => {
      const sel = fullSelector(d.parent)
      // the color-mix() value, not the plain fallback Tailwind writes before it
      if (sel.includes("placeholder") && /\.(input|textarea)\b/.test(sel) && !/disabled/.test(sel) && d.value.includes("color-mix")) placeholders.push(`${sel} ${d.value}`)
    })
    expect(placeholders.filter(p => p.includes(".input")).length).toBeGreaterThan(0)
    expect(placeholders.filter(p => p.includes(".textarea")).length).toBeGreaterThan(0)
    for (const p of placeholders) expect(p).toMatch(/ 65%/)
  })

  it("inline code and hr are in @layer base, so utilities on them win", () => {
    const found = []
    postcss.parse(css).walkRules(rule => {
      if (/\bcode\b/.test(rule.selector) && rule.some(n => n.prop === "background-color")) found.push(layerOf(rule))
      if (/^hr$/.test(rule.selector) && rule.some(n => n.prop === "border-top-width")) found.push(layerOf(rule))
    })
    expect(found.length).toBeGreaterThanOrEqual(3)
    for (const layer of found) expect(layer).toBe("base")
  })

  it("text-{role} keeps its readable shade under variants and opacity modifiers", () => {
    const colors = (cls) => {
      const out = []
      postcss.parse(css).walkDecls("color", d => { if (fullSelector(d).includes(cls)) out.push(d.value) })
      return out
    }
    for (const [cls, role] of [["hover\\:text-primary", "primary"], ["text-primary\\/70", "primary"], ["dark\\:text-error", "error"]]) {
      const values = colors("." + cls)
      expect(values.length, cls).toBeGreaterThan(0)
      for (const v of values) {
        expect(v, cls).toContain(`light-dark(var(--color-${role}-700), var(--color-${role}-300))`)
        expect(v, cls).not.toContain(`--color-${role}-500`)
      }
    }
  })

  it("theme color utilities still work, without self-referencing variables on :root", () => {
    expect(css).toContain(".bg-primary-100 {")
    expect(css).not.toMatch(/--color-on-base: var\(--color-on-base\)/)
  })
})
