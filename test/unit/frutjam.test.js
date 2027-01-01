import { describe, it, expect, beforeAll } from "vitest"
import postcss from "postcss"
import tailwindcss from "@tailwindcss/postcss"
import frutjam from "frutjam/postcss"
import { readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { fileURLToPath } from "node:url"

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
// ── Semantic tokens (v3 P0-1) ────────────────────────────────────────────────

const SEMANTIC = [
  "canvas", "base-raised", "base-sunken",
  "base-hover", "base-pressed", "base-selected",
  "on-base-muted", "on-base-subtle",
  "line", "line-strong", "ring",
]
const ROLE_TEXT = ["neutral", "primary", "secondary", "accent", "info", "success", "warning", "error"].map(r => `${r}-text`)
const TOKENS = [...SEMANTIC, ...ROLE_TEXT]

const UTILITIES = [
  "bg-canvas", "bg-raised", "bg-sunken", "bg-base-hover", "bg-base-selected",
  "text-muted", "text-subtle",
  "border-line", "border-strong", "divide-line", "divide-strong", "ring-ring", "outline-ring",
  "bg-base", "bg-base-500", "border-primary", "border-primary-strong", "divide-warning-strong",
  // names that must not exist: the long token names, and -text/-line as color keys
  "text-primary-text", "border-primary-line", "bg-warning-line",
  "text-on-base-muted", "text-on-base-subtle", "bg-base-raised", "bg-base-sunken", "border-line-strong",
  "bg-muted", "text-raised", "text-strong",
]
/** Tokens that are plain colors (--color-*); the short ones below are per utility. */
const COLOR_TOKENS = SEMANTIC.filter(t => !["base-raised", "base-sunken", "on-base-muted", "on-base-subtle", "line-strong"].includes(t))
/** Short utility → the one declaration it makes. */
const SHORT = {
  "text-muted": "color: var(--color-on-base-muted)",
  "text-subtle": "color: var(--color-on-base-subtle)",
  "bg-raised": "background-color: var(--color-base-raised)",
  "bg-sunken": "background-color: var(--color-base-sunken)",
  "border-strong": "border-color: var(--color-line-strong)",
}

async function buildWith(options, html) {
  const result = await postcss([frutjam({ logs: false, ...options }), tailwindcss()])
    .process(`@import "tailwindcss";\n@source inline("${html}");`, { from: undefined })
  return result.css
}

/** Every value a custom property is given, in source order. */
function definitions(css, prop) {
  const re = new RegExp(`${prop.replace(/[-]/g, "\\-")}\\s*:\\s*([^;}]+)`, "g")
  return [...css.matchAll(re)].map(m => m[1].trim())
}

/** Each declaration of `prop` with the selectors of every rule around it, innermost first. */
function declsWithSelectors(css, prop) {
  const out = []
  postcss.parse(css).walkDecls(prop, d => {
    const chain = []
    for (let n = d.parent; n; n = n.parent) if (n.type === "rule") chain.push(n.selector)
    out.push({ value: d.value, chain })
  })
  return out
}

/** The declarations of the first rule whose selector is exactly `selector`. */
function rule(css, selector) {
  const at = css.indexOf(`${selector} {`)
  if (at < 0) return null
  return css.slice(at + selector.length + 2, css.indexOf("}", at))
}

let cssTokens, cssTokensFj, cssTokensRoot, cssTokensTheme

beforeAll(async () => {
  const html = [...UTILITIES, "input", "card-outline", "toggle", "range", "stat-title"].join(" ")
  ;[cssTokens, cssTokensFj, cssTokensRoot, cssTokensTheme] = await Promise.all([
    buildWith({}, html),
    buildWith({ prefix: "fj" }, html),
    buildWith({ root: ".app" }, html),
    buildWith({ themes: { ocean: { "--color-primary": "oklch(60% 0.2 220)", "--color-line": "oklch(80% 0.05 220)" } } }, html),
  ])
}, 30000)

describe("semantic tokens", () => {
  for (const t of TOKENS) {
    it(`derives --color-${t} from the theme`, () => {
      // Tailwind's own `--color-x: var(--color-x)` passthrough is not a value.
      const real = definitions(cssTokens, `--color-${t}`).filter(v => v !== `var(--color-${t})`)
      expect(real.length, `no derived value for --color-${t}`).toBeGreaterThan(0)
      expect(real.join(" ")).toMatch(/color-mix|light-dark|var\(--color-(primary|on-base|base|[a-z]+-[0-9]+|primary-line)\)/)
    })
  }

  it("text-muted, text-subtle, bg-raised, bg-sunken and border-strong each set only their own property", () => {
    for (const [cls, decl] of Object.entries(SHORT)) expect(rule(cssTokens, `.${cls}`)?.trim(), cls).toBe(`${decl};`)
    const divide = declsWithSelectors(cssTokens, "border-color").filter(d => d.chain.some(s => s.includes("divide-strong")))
    expect(divide.map(d => d.value)).toEqual(["var(--color-line-strong)"])
  })

  it("has no long names and no stray utilities on the short keys", () => {
    for (const cls of ["text-on-base-muted", "text-on-base-subtle", "bg-base-raised", "bg-base-sunken", "border-line-strong", "bg-muted", "text-raised", "text-strong",
      "text-primary-text", "border-primary-line", "bg-warning-line"]) {
      expect(rule(cssTokens, `.${cls}`), cls).toBeNull()
    }
  })

  it("line-strong is a fixed share of on-base, the 3:1 control edge", () => {
    expect(definitions(cssTokens, "--color-line-strong")).toContain("color-mix(in oklch, var(--color-on-base) 50%, var(--color-base))")
  })

  it("subtle text sits between muted text and line-strong", () => {
    const pct = t => +definitions(cssTokens, `--color-${t}`).join(" ").match(/on-base\) (\d+)%/)[1]
    expect(pct("on-base-muted")).toBeGreaterThan(pct("on-base-subtle"))
    expect(pct("on-base-subtle")).toBeGreaterThan(pct("line-strong"))
  })

  it("defaults sit in @layer theme, ahead of the built-in themes", () => {
    const layer = cssTokens.lastIndexOf("@layer theme", cssTokens.indexOf("--color-line-strong: color-mix"))
    const snow = cssTokens.indexOf('[data-theme="snowberry"]')
    const dark = cssTokens.indexOf('[data-theme="darkberry"]')
    expect(layer).toBeGreaterThan(-1)
    // Nothing but the token block between the layer opening and the definition.
    expect(cssTokens.slice(layer, cssTokens.indexOf("--color-line-strong: color-mix"))).not.toMatch(/@layer (base|components|utilities)/)
    expect(cssTokens.indexOf("--color-line-strong: color-mix")).toBeLessThan(snow)
    expect(cssTokens.indexOf("--color-line-strong: color-mix")).toBeLessThan(dark)
  })

  it("a custom theme can set a semantic token", () => {
    const ocean = rule(cssTokensTheme, '[data-theme="ocean"]')
    expect(ocean).toContain("--color-line: oklch(80% 0.05 220)")
  })

  it("follows the root option", () => {
    const hit = declsWithSelectors(cssTokensRoot, "--color-line-strong").find(d => d.value.startsWith("color-mix"))
    const selector = hit.chain[0]
    expect(selector).toMatch(/\.app\b/)
    expect(selector).toMatch(/\.app\[data-theme\]/)
    expect(selector).not.toMatch(/:root/)
  })
})

describe("base scale", () => {
  it("base-500 is a mid step, not the surface", () => {
    // Tailwind also emits a plain fallback ahead of each color-mix(); neither is the surface.
    const v = definitions(cssTokens, "--color-base-500")
    expect(v).toContain("color-mix(in oklch, var(--color-on-base) 45%, var(--color-base) 55%)")
    expect(v).not.toContain("var(--color-base)")
  })

  it("steps get darker in order: 400 < 500 < 600 on-base share", () => {
    const pct = n => +definitions(cssTokens, `--color-base-${n}`).join(" ").match(/on-base\)\s+(\d+)%/)[1]
    const steps = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950].map(pct)
    expect(steps).toEqual([...steps].sort((a, b) => a - b))
    expect(new Set(steps).size).toBe(steps.length)
  })

  it("bg-base still paints the theme surface", () => {
    expect(rule(cssTokens, ".bg-base")).toContain("background-color: var(--color-base)")
  })
})

describe("semantic utilities", () => {
  const expectations = {
    ".bg-canvas": "background-color: var(--color-canvas)",
    ".bg-raised": "background-color: var(--color-base-raised)",
    ".bg-sunken": "background-color: var(--color-base-sunken)",
    ".bg-base-hover": "background-color: var(--color-base-hover)",
    ".bg-base-selected": "background-color: var(--color-base-selected)",
    ".text-muted": "color: var(--color-on-base-muted)",
    ".text-subtle": "color: var(--color-on-base-subtle)",
    ".border-line": "border-color: var(--color-line)",
    ".border-strong": "border-color: var(--color-line-strong)",
    ".border-primary": "border-color: var(--color-primary-500)",
    ".border-primary-strong": "border-color: var(--color-primary-line)",
  }
  for (const [sel, decl] of Object.entries(expectations)) {
    it(`generates ${sel}`, () => expect(rule(cssTokens, sel)).toContain(decl))
  }

  it("divide-{role}-strong is the role's 3:1 edge between children", () => {
    const divide = declsWithSelectors(cssTokens, "border-color").filter(d => d.chain.some(s => s.includes("divide-warning-strong")))
    expect(divide.map(d => d.value)).toEqual(["var(--color-warning-line)"])
  })

  it("text-primary reads the role text token", () => {
    expect(cssTokens).toMatch(/\.text-primary \{\s*color: var\(--color-primary-text\);/)
  })
})

describe("components read the semantic tokens", () => {
  it("input edge is line-strong through its own hook", () => {
    expect(rule(cssTokens, ".input")).toContain("--color-input-line: var(--color-line-strong)")
    expect(rule(cssTokens, ".input")).toContain("border-color: var(--color-input-line)")
  })
  it("card-outline edge is line", () => expect(rule(cssTokens, ".card-outline")).toContain("border-color: var(--color-line)"))
  it("toggle track is line-strong", () => expect(rule(cssTokens, ".toggle")).toContain("--color-toggle: var(--color-line-strong)"))
  it("range track is line-strong", () => expect(rule(cssTokens, ".range")).toContain("--color-on-range: var(--color-line-strong)"))
  it("stat-title is muted text", () => expect(rule(cssTokens, ".stat-title")).toContain("color: var(--color-on-base-muted)"))
  it("enabled input placeholder is subtle text, not the disabled color", () => {
    const colors = declsWithSelectors(cssTokens, "color")
    const enabled = colors.find(d => d.chain[0] === "&::placeholder" && d.chain[1] === ".input")
    expect(enabled.value).toBe("var(--color-on-base-subtle)")
    // The disabled color only ever applies under a disabled selector.
    const disabled = colors.filter(d => d.value === "var(--_input-disabled-color)")
    expect(disabled.length).toBeGreaterThan(0)
    for (const d of disabled) expect(d.chain.join(" ")).toMatch(/disabled/)
  })
})

describe("semantic tokens with prefix fj", () => {
  it("prefixes components that read them", () => {
    expect(rule(cssTokensFj, ".fj-input")).toContain("border-color: var(--color-input-line)")
    expect(rule(cssTokensFj, ".fj-card-outline")).toContain("border-color: var(--color-line)")
  })
  it("leaves the token names alone", () => {
    expect(definitions(cssTokensFj, "--color-line-strong")).toContain("color-mix(in oklch, var(--color-on-base) 50%, var(--color-base))")
    expect(cssTokensFj).not.toMatch(/--fj-color-|--color-fj-/)
  })
  it("leaves theme utilities unprefixed", () => {
    expect(rule(cssTokensFj, ".bg-canvas")).toContain("background-color: var(--color-canvas)")
    expect(rule(cssTokensFj, ".text-muted")).toContain("color: var(--color-on-base-muted)")
    expect(cssTokensFj).not.toContain(".fj-bg-canvas")
  })
})

describe("Tailwind JS plugin (dist/plugin.js)", () => {
  let plugin
  beforeAll(async () => { plugin = (await import("frutjam")).default })

  it("registers every semantic color for utilities", () => {
    const { extend } = plugin({}).config.theme
    for (const t of COLOR_TOKENS) expect(extend.colors[t], t).toBe(`var(--color-${t})`)
    expect(extend.textColor).toMatchObject({ muted: "var(--color-on-base-muted)", subtle: "var(--color-on-base-subtle)" })
    expect(extend.backgroundColor).toMatchObject({ raised: "var(--color-base-raised)", sunken: "var(--color-base-sunken)" })
    expect(extend.borderColor).toMatchObject({ strong: "var(--color-line-strong)", "warning-strong": "var(--color-warning-line)" })
    for (const role of ["primary", "secondary", "accent", "neutral", "info", "success", "warning", "error"]) {
      expect(extend.colors[role], role).toBe(`var(--color-${role}-500)`.replace("neutral-500", "neutral"))
      expect(extend.colors[`${role}-text`], `${role}-text`).toBeUndefined()
      expect(extend.colors[`${role}-line`], `${role}-line`).toBeUndefined()
      expect(extend.textColor[role], role).toBe(`var(--color-${role}-text)`)
    }
    // The bare base key is per utility, never a color: a colors.base would
    // make text-base, Tailwind's font size, a color.
    expect(extend.colors.base).toBeUndefined()
    expect(extend.textColor.base).toBeUndefined()
    for (const key of ["backgroundColor", "borderColor", "ringOffsetColor", "fill", "stroke"]) {
      expect(extend[key].base, key).toBe("var(--color-base)")
    }
  })

  it("leaves Tailwind's neutral palette alone", () => {
    const { extend } = plugin({}).config.theme
    expect(extend.colors.neutral).toBe("var(--color-neutral)")
    expect(Object.keys(extend.colors).filter((k) => /^neutral-\d+$/.test(k))).toEqual([])
  })

  it("ships the derived token values in its base styles", () => {
    const added = []
    const api = { addBase: o => added.push(o), addUtilities: () => {}, matchUtilities: () => {}, addVariant: () => {}, theme: () => ({}) }
    plugin({ logs: false }).handler(api)
    const json = JSON.stringify(added)
    for (const t of TOKENS) expect(json, t).toContain(`"--color-${t}":`)
    expect(json).toContain("color-mix(in oklch, var(--color-on-base) 50%, var(--color-base))")
  })

  it("puts its base rules beside preflight, not in a sub-layer that loses to it", async () => {
    const { css } = await postcss([tailwindcss()]).process(
      `@import "tailwindcss";\n@plugin "frutjam" { logs: false; }\n@source inline("border");`,
      { from: new URL("../app.css", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1") },
    )
    const root = postcss.parse(css)
    const layersOf = node => { const out = []; for (let n = node.parent; n; n = n.parent) if (n.type === "atrule" && n.name === "layer") out.unshift(n.params); return out }
    let preflight, frutjam
    root.walkDecls("border", d => {
      if (d.value === "0 solid") preflight = d
      if (d.value === "0 solid var(--color-line)") frutjam = d
    })
    expect(preflight, "preflight border reset").toBeTruthy()
    expect(frutjam, "frutjam border default").toBeTruthy()
    expect(layersOf(frutjam)).toEqual(["base"])
    expect(layersOf(preflight)).toEqual(["base"])
    // Same layer, same specificity: the later rule wins.
    expect(css.indexOf("0 solid var(--color-line)")).toBeGreaterThan(css.indexOf("border: 0 solid;"))
  })
})

// ── Legacy theme: frutjam-classic (deprecated, opt-in) ───────────────────────

describe("frutjam-classic legacy theme", () => {
  const CLASSIC_PRIMARY = "oklch(51.1% 0.262 276.966)"
  const hasClassic = css => css.includes('[data-theme="frutjam-classic"]') && css.includes(CLASSIC_PRIMARY)

  it("is not included by default (PostCSS)", () => {
    expect(hasClassic(cssTokens)).toBe(false)
    expect(cssTokens).not.toContain('[data-theme="frutjam-classic"]')
  })

  it("is included with classicTheme: true, light and dark, with the 2.x values", async () => {
    const warn = console.warn
    const warned = []
    console.warn = (...a) => warned.push(a.join(" "))
    let css
    try { css = await buildWith({ classicTheme: true, logs: true }, "btn") } finally { console.warn = warn }
    expect(hasClassic(css)).toBe(true)
    expect(rule(css, '[data-theme="frutjam-classic-dark"]')).toContain("--color-base: oklch(10.889% 0.00301 17.398)")
    expect(warned.join("\n")).toMatch(/deprecated.*removed in 5\.0/)
  })

  it("is accepted from a CSS @plugin block", async () => {
    const { css } = await postcss([frutjam(), tailwindcss()]).process(
      `@import "tailwindcss";\n@plugin "frutjam" { classicTheme: true; logs: false; }`, { from: undefined })
    expect(hasClassic(css)).toBe(true)
  })

  it("follows the root option", async () => {
    const css = await buildWith({ classicTheme: true, root: ".app" }, "btn")
    expect(css).toContain('.app[data-theme="frutjam-classic"]')
  })

  it("is opt-in in the Tailwind JS plugin too", async () => {
    const plugin = (await import("frutjam")).default
    const collect = opts => {
      const added = []
      const api = { addBase: o => added.push(o), addUtilities: () => {}, matchUtilities: () => {}, addVariant: () => {}, theme: () => ({}) }
      plugin(opts).handler(api)
      return JSON.stringify(added)
    }
    expect(collect({ logs: false })).not.toContain("frutjam-classic")
    const warn = console.warn; console.warn = () => {}
    try { expect(collect({ logs: false, classicTheme: true })).toContain('[data-theme=\\"frutjam-classic\\"]') } finally { console.warn = warn }
  })
})

// ── Elevation (v3 P0-2) ──────────────────────────────────────────────────────

describe("elevation", () => {
  const LEVELS = ["raised", "floating", "overlay"]
  // Each component and the level it must use. The browser check that these
  // resolve to a real shadow in every theme is scripts/elevation.test.mjs.
  const USES = {
    raised: [".card", ".header-shadow", ".header-solid"],
    floating: [".popover-content", ".combobox-list"],
    overlay: [".modal-content", ".drawer-content"],
  }
  const html = [...LEVELS.map(l => `shadow-${l}`), "card", "card-dashed", "header-shadow", "header-solid", "popover-content",
    "combobox-list", "modal-content", "drawer-content", "tooltip", "toast", "select", "tabs-box", "menu-horizontal"].join(" ")
  let css, cssFj
  beforeAll(async () => {
    ;[css, cssFj] = await Promise.all([buildWith({}, html), buildWith({ prefix: "fj" }, html + " " + html.replace(/(\S+)/g, "fj-$1"))])
  }, 30000)

  /** The rule's own declarations (nested rules left out), joined; "" if absent. A
      rule nested in another one (.drawer:is([open]) { .drawer-content {…} }) is
      not the utility itself, whatever order the build puts them in. */
  const own = (src, selector) => {
    let out = ""
    postcss.parse(src).walkRules(r => {
      if (out || r.selector !== selector) return
      for (let n = r.parent; n; n = n.parent) if (n.type === "rule") return
      out = r.nodes.filter(n => n.type === "decl").map(d => `${d.prop}: ${d.value};`).join(" ")
    })
    return out
  }
  const usesLevel = (body, level) => new RegExp(`(box-shadow|--_header-shadow): var\\((--_card-shadow, var\\()?--elevation-${level}\\)`).test(body)

  it("defines every level with a light and a dark value, in @layer theme", () => {
    for (const l of LEVELS) {
      const hit = declsWithSelectors(css, `--elevation-${l}`).find(d => d.value.includes("light-dark("))
      expect(hit, l).toBeTruthy()
      expect(hit.chain[0]).toMatch(/:root/)
    }
  })

  it("dark levels carry a highlight and a hairline, not just a black blur", () => {
    const dark = rule(css, ':is([data-theme="darkberry"], [data-theme="dark"])') ?? ""
    for (const l of LEVELS) {
      const v = definitions(dark, `--elevation-${l}`)[0]
      expect(v, l).toMatch(/^inset 0 1px 0 oklch\(1 0 0/)
      expect(v, l).toMatch(/0 0 0 1px oklch\(0 0 0/)
    }
  })

  it("levels get heavier: raised < floating < overlay blur", () => {
    const blur = l => Math.max(...definitions(css, `--elevation-${l}`).find(v => v.includes("light-dark(")).match(/ (\d+)px (?:-?\d+px )?light-dark/g).map(s => +s.match(/\d+/)[0]))
    expect(blur("raised")).toBeLessThan(blur("floating"))
    expect(blur("floating")).toBeLessThan(blur("overlay"))
  })

  for (const l of LEVELS) {
    it(`generates shadow-${l}`, () => expect(own(css, `.shadow-${l}`)).toContain(`--tw-shadow: var(--elevation-${l})`))
  }

  for (const [level, selectors] of Object.entries(USES)) {
    for (const sel of selectors) it(`${sel} is ${level}`, () => expect(usesLevel(own(css, sel), level), own(css, sel)).toBe(true))
  }

  it("tooltip, toast, select picker, tabs-box and menu dropdowns use the scale", () => {
    const shadows = declsWithSelectors(css, "box-shadow")
    const at = (pred, level) => shadows.some(d => pred(d.chain.join(" ")) && d.value === `var(--elevation-${level})`)
    expect(at(c => c.includes(".tooltip") && c.includes("tooltip-content"), "floating"), "tooltip").toBe(true)
    expect(at(c => c.includes(".toast"), "overlay"), "toast").toBe(true)
    expect(at(c => c.includes("::picker(select)"), "floating"), "select picker").toBe(true)
    expect(at(c => c.includes(".menu-horizontal"), "floating"), "menu dropdown").toBe(true)
    expect(at(c => c.includes(".tabs-box"), "raised"), "tabs-box").toBe(true)
  })

  it("no component keeps an ad-hoc elevation recipe", () => {
    // Toggle thumbs and the checkbox/radio rings are control parts, not elevation.
    const adHoc = declsWithSelectors(css, "box-shadow")
      .filter(d => /\d+px \d+px/.test(d.value) && !/elevation|checkbox|radio|toggle|tw-/.test(d.value + d.chain.join(" ")))
    expect(adHoc).toEqual([])
  })

  it("a dashed card is flat", () => expect(own(css, ".card-dashed")).toContain("--_card-shadow: none"))

  it("floating and overlay surfaces sit on base-raised", () => {
    expect(own(css, ".popover")).toContain("--color-popover: var(--color-base-raised)")
    expect(own(css, ".combobox-list")).toContain("background-color: var(--color-base-raised)")
    expect(own(css, ".modal-content")).toContain("background-color: var(--color-base-raised)")
    expect(own(css, ".drawer-content")).toContain("background-color: var(--color-base-raised)")
  })

  describe("with prefix fj", () => {
    it("prefixes the components", () => {
      expect(usesLevel(own(cssFj, ".fj-card"), "raised")).toBe(true)
      expect(usesLevel(own(cssFj, ".fj-popover-content"), "floating")).toBe(true)
      expect(usesLevel(own(cssFj, ".fj-modal-content"), "overlay")).toBe(true)
    })
    it("leaves the shadow utilities and the tokens unprefixed", () => {
      for (const l of LEVELS) expect(own(cssFj, `.shadow-${l}`)).toContain(`--tw-shadow: var(--elevation-${l})`)
      expect(cssFj).not.toMatch(/\.fj-shadow-(raised|floating|overlay)\b|--fj-elevation|--elevation-fj/)
    })
  })

  describe("Tailwind JS plugin", () => {
    it("registers the levels as boxShadow", async () => {
      const plugin = (await import("frutjam")).default
      expect(plugin({}).config.theme.extend.boxShadow).toEqual(
        Object.fromEntries(LEVELS.map(l => [l, `var(--elevation-${l})`])))
    })
    it("generates the utilities and ships the tokens", async () => {
      const { css: out } = await postcss([tailwindcss()]).process(
        `@import "tailwindcss";\n@plugin "frutjam" { logs: false; }\n@source inline("shadow-floating");`,
        { from: new URL("../app.css", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1") },
      )
      expect(rule(out, ".shadow-floating")).toContain("var(--elevation-floating)")
      expect(definitions(out, "--elevation-floating").length).toBeGreaterThan(0)
    })
  })
})

// ── Control sizes and density (v3 P0-4) ──────────────────────────────────────

describe("control sizes and density", () => {
  const SIZES = ["xs", "sm", "md", "lg", "xl", "2xl"]
  const CONTROLS = ["btn", "input", "select", "textarea"]
  const DENSITIES = ["density-compact", "density-comfortable", "density-touch"]
  const html = [
    ...CONTROLS, ...CONTROLS.flatMap(c => SIZES.map(s => `${c}-${s}`)),
    "tabs", "tab", "tabs-box", ...SIZES.map(s => `tabs-${s}`),
    "btn-block", "btn-square", "btn-circle", "input-square", "input-pill", "join", ...DENSITIES,
  ].join(" ")
  let css, cssFj, cssRoot
  beforeAll(async () => {
    ;[css, cssFj, cssRoot] = await Promise.all([
      buildWith({}, html),
      buildWith({ prefix: "fj" }, html.replace(/(\S+)/g, "fj-$1")),
      buildWith({ root: ".app" }, html),
    ])
  }, 30000)

  /** Declarations with the rule selectors (innermost first) and the layers around them. */
  const decls = (src, prop) => {
    const out = []
    postcss.parse(src).walkDecls(prop, d => {
      const chain = [], layers = []
      for (let n = d.parent; n; n = n.parent) {
        if (n.type === "rule") chain.push(n.selector)
        if (n.type === "atrule" && n.name === "layer") layers.push(n.params)
      }
      out.push({ value: d.value, chain, layers })
    })
    return out
  }
  /** A rule's own declarations, nested rules left out, as "prop: value;" joined; "" if absent. */
  const own = (src, selector) => {
    let out = ""
    postcss.parse(src).walkRules(r => {
      if (out || r.selector !== selector) return
      out = r.nodes.filter(n => n.type === "decl").map(d => `${d.prop}: ${d.value};`).join(" ")
    })
    return out
  }
  /** The six rem values of a scale ("size" or "text") as a rule body declares them. */
  const scaleOf = (body, kind) => SIZES.map(s => parseFloat(body.match(new RegExp(`--${kind}-field-${s}: ([\\d.]+)rem`))?.[1]))
  /** The size tokens sit on ":root, :host", so a shadow root gets them too. */
  const onRootHost = sel => sel.replace(/\s+/g, "") === ":root,:host"
  const rootValue = prop => decls(css, prop).find(x => onRootHost(x.chain[0]))?.value
  const rootBody = kind => SIZES.map(s => `--${kind}-field-${s}: ${rootValue(`--${kind}-field-${s}`)};`).join(" ")

  describe("tokens", () => {
    it("define a height and a text size for every step, on :root, :host in @layer theme", () => {
      for (const kind of ["size", "text"]) for (const s of SIZES) {
        const root = decls(css, `--${kind}-field-${s}`).find(x => onRootHost(x.chain[0]))
        expect(root, `--${kind}-field-${s} on :root, :host`).toBeTruthy()
        expect(root.layers).toContain("theme")
      }
    })

    it("md is 36px on 14px text", () => {
      expect(rootValue("--size-field-md")).toBe("2.25rem")
      expect(rootValue("--text-field-md")).toBe("0.875rem")
    })

    it("heights grow with every step and text never shrinks", () => {
      const h = scaleOf(rootBody("size"), "size"), t = scaleOf(rootBody("text"), "text")
      for (let i = 1; i < SIZES.length; i++) {
        expect(h[i], SIZES[i]).toBeGreaterThan(h[i - 1])
        expect(t[i], SIZES[i]).toBeGreaterThanOrEqual(t[i - 1])
      }
    })

    it("are not reset by a nested data-theme, which would undo a density above it", () => {
      for (const s of SIZES) for (const d of decls(css, `--size-field-${s}`)) expect(d.chain.join(" ")).not.toMatch(/data-theme/)
    })

    it("--radius-box and --radius-overlay follow the theme's --border-radius and each role's components read them", () => {
      for (const [name, times] of [["--radius-box", 3], ["--radius-overlay", 3.5]]) {
        const def = decls(css, name).find(x => x.value.includes("--border-radius"))
        expect(def.value, name).toBe(`calc(var(--border-radius) * ${times})`)
        expect(def.chain[0], name).toMatch(/\[data-theme\]/)
      }
      for (const [sel, decl] of [[".card", "--radius-card: var(--radius-box);"], [".table", "--radius-table: var(--radius-box);"], [".menu", "--radius-menu: var(--radius-box);"], [".popover", "--radius-popover: var(--radius-box);"], [".combobox-list", "border-radius: var(--radius-box);"], [".modal", "--radius-modal: var(--radius-overlay);"]]) {
        expect(own(css, sel), sel).toContain(decl)
      }
    })

    it("--radius-field follows the theme's --border-radius and every control reads it", () => {
      const def = decls(css, "--radius-field").find(x => x.value.includes("--border-radius"))
      expect(def.value).toBe("calc(var(--border-radius) * 2)")
      expect(def.chain[0]).toMatch(/\[data-theme\]/)
      for (const [sel, prop] of [[".btn", "--radius-btn"], [".input", "--radius-input"], [".select", "--radius-select"], [".textarea", "--radius-textarea"], [".join", "--_join-radius"]]) {
        expect(own(css, sel), sel).toContain(`${prop}: var(--radius-field);`)
      }
    })
  })

  describe("density", () => {
    for (const d of DENSITIES) {
      it(`${d} re-maps every height and text step, in order`, () => {
        const body = own(css, `.${d}`)
        for (const kind of ["size", "text"]) {
          const v = scaleOf(body, kind)
          expect(v.every(Number.isFinite), `${d} ${kind}: ${v}`).toBe(true)
          for (let i = 1; i < v.length; i++) {
            if (kind === "size") expect(v[i]).toBeGreaterThan(v[i - 1])
            else expect(v[i]).toBeGreaterThanOrEqual(v[i - 1])
          }
        }
      })
    }

    it("compact < default < comfortable at every step, and touch is 44px at md", () => {
      const def = scaleOf(rootBody("size"), "size")
      const compact = scaleOf(own(css, ".density-compact"), "size")
      const comfy = scaleOf(own(css, ".density-comfortable"), "size")
      const touch = scaleOf(own(css, ".density-touch"), "size")
      SIZES.forEach((s, i) => {
        expect(compact[i], s).toBeLessThan(def[i])
        expect(comfy[i], s).toBeGreaterThan(def[i])
      })
      expect(touch[SIZES.indexOf("md")]).toBe(2.75)
    })

    it("touch text is never under 16px, so iOS does not zoom into a focused field", () => {
      for (const v of scaleOf(own(css, ".density-touch"), "text")) expect(v).toBeGreaterThanOrEqual(1)
    })
  })

  describe("components", () => {
    for (const c of CONTROLS) for (const s of SIZES) {
      it(`${c}-${s} is the ${s} step and nothing else`, () => {
        const body = own(css, `.${c}-${s}`)
        expect(body).toContain(`--_${c}-height: var(--size-field-${s});`)
        expect(body).toContain(`--_${c}-font-size: var(--text-field-${s});`)
        expect(body).not.toMatch(/(?:^|;\s*)(?:padding[\w-]*|font-size|line-height|min-height):/)
      })
    }

    for (const s of SIZES) {
      it(`tabs-${s} sizes its tabs from the ${s} step`, () => {
        const hit = decls(css, "--_tab-height").find(d => d.chain[1] === `.tabs-${s}`)
        expect(hit?.value).toBe(`var(--size-field-${s})`)
      })
    }

    it("single-line controls set a height from the scale and no block padding", () => {
      for (const c of ["btn", "input", "select"]) {
        const body = own(css, `.${c}`)
        expect(body, c).toContain(`height: var(--_${c}-height, var(--size-field-md));`)
        expect(body, c).toContain("padding-block: 0;")
        expect(body, c).toContain(`font-size: var(--_${c}-font-size, var(--text-field-md));`)
      }
      const tab = decls(css, "height").find(d => d.chain[1] === ".tab")
      expect(tab.value).toBe("calc(var(--_tab-height, var(--size-field-md)) - var(--_tab-inset, 0px))")
      expect(tab.chain[0]).toBe("&:where(:not(.btn))")
    })

    it("a textarea's block padding is derived from the height, so rows=1 matches", () => {
      expect(own(css, ".textarea")).toContain("padding-block: calc((var(--_textarea-height, var(--size-field-md)) - 1em - 0.375rem) / 2 - 1px);")
      const one = decls(css, "min-height").find(d => d.chain[0] === '&[rows="1"]' && d.chain[1] === ".textarea")
      expect(one?.value).toBe("var(--_textarea-height, var(--size-field-md))")
    })

    it("a multi-row select is exempt from the fixed height", () => {
      const auto = decls(css, "height").find(d => d.value === "auto" && d.chain[1] === ".select")
      expect(auto?.chain[0]).toMatch(/\[multiple\]/)
    })

    it("btn-block is flex, not block", () => expect(own(css, ".btn-block")).toContain("--_btn-display: flex;"))

    it("btn-square, btn-circle and input-square are the control height wide", () => {
      for (const sel of [".btn-square", ".btn-circle"]) {
        expect(own(css, sel)).toContain("--_btn-width: var(--_btn-height, var(--size-field-md));")
        expect(own(css, sel)).not.toContain("aspect-ratio")
      }
      expect(own(css, ".input-square")).toContain("width: var(--_input-height, var(--size-field-md));")
    })

    it("input-pill rounds the ends", () => expect(own(css, ".input-pill")).toContain("--_input-radius: 9999px;"))

    it("icons track the text size", () => {
      for (const c of [".btn", ".input"]) {
        const w = decls(css, "width").find(d => d.chain[0] === "& > :where(svg)" && d.chain[1] === c)
        expect(w?.value, c).toBe("calc(1em + 0.125rem)")
      }
    })
  })

  describe("with prefix fj", () => {
    it("prefixes the components, their sizes and the density utilities", () => {
      expect(own(cssFj, ".fj-btn-sm")).toContain("--_btn-height: var(--size-field-sm);")
      expect(own(cssFj, ".fj-input")).toContain("height: var(--_input-height, var(--size-field-md));")
      expect(own(cssFj, ".fj-density-compact")).toContain("--size-field-md: 2rem;")
      expect(own(cssFj, ".density-compact")).toBe("")
    })
    it("leaves the token names alone", () => {
      expect(decls(cssFj, "--size-field-md").find(x => onRootHost(x.chain[0]))?.value).toBe("2.25rem")
      expect(cssFj).not.toMatch(/--fj-(size|text)-field|--(size|text)-field-fj/)
    })
  })

  it("follows the root option", () => {
    const d = decls(cssRoot, "--size-field-md").find(x => x.value === "2.25rem")
    expect(d.chain[0]).toMatch(/\.app/)
    expect(d.chain[0]).not.toMatch(/:root/)
  })

  describe("Tailwind JS plugin", () => {
    const collect = async (opts) => {
      const plugin = (await import("frutjam")).default
      const base = [], utils = []
      plugin({ logs: false, ...opts }).handler({ addBase: o => base.push(o), addUtilities: o => utils.push(o), matchUtilities: () => {}, addVariant: () => {}, theme: () => ({}) })
      return { base: JSON.stringify(base), utils: Object.assign({}, ...utils) }
    }
    it("ships the size tokens in its base styles", async () => {
      const { base } = await collect({})
      for (const s of SIZES) expect(base, s).toMatch(new RegExp(`"--size-field-${s}":"[\\d.]+rem"`))
      expect(base).toContain('"--size-field-md":"2.25rem"')
      expect(base).toContain('"--text-field-md":"0.875rem"')
    })
    it("registers the density utilities", async () => {
      const { utils } = await collect({})
      for (const d of DENSITIES) expect(utils[`.${d}`], d).toBeTruthy()
      expect(utils[".density-touch"]["--size-field-md"]).toBe("2.75rem")
    })
    it("prefixes them with the prefix option", async () => {
      const { utils } = await collect({ prefix: "fj" })
      expect(utils[".fj-density-compact"]).toBeTruthy()
      expect(utils[".density-compact"]).toBeUndefined()
    })
    it("generates them in a real Tailwind build", async () => {
      const { css: out } = await postcss([tailwindcss()]).process(
        `@import "tailwindcss";\n@plugin "frutjam" { logs: false; }\n@source inline("density-compact btn btn-sm");`,
        { from: new URL("../app.css", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1") },
      )
      expect(own(out, ".density-compact")).toContain("--size-field-md: 2rem;")
      expect(own(out, ".btn-sm")).toContain("--_btn-height: var(--size-field-sm);")
    })
  })
})

describe("interaction states", () => {
  /** Every utility frutjam ships, so the scans below see every component. */
  const UTILITIES = (() => {
    const names = new Set()
    const walk = dir => {
      for (const e of readdirSync(dir, { withFileTypes: true })) {
        const p = join(dir, e.name)
        if (e.isDirectory()) walk(p)
        else if (e.name.endsWith(".css")) for (const m of readFileSync(p, "utf8").matchAll(/@utility ([\w-]+)\s*\{/g)) names.add(m[1])
      }
    }
    walk(fileURLToPath(new URL("../../src/components", import.meta.url)))
    return [...names]
  })()
  const html = UTILITIES.join(" ")
  const OURS = new Set(UTILITIES)

  let css, cssFj, cssRoot
  beforeAll(async () => {
    ;[css, cssFj, cssRoot] = await Promise.all([
      buildWith({}, html),
      buildWith({ prefix: "fj" }, html.replace(/(\S+)/g, "fj-$1")),
      buildWith({ root: ".app" }, html),
    ])
  }, 60000)

  /** Each declaration of `prop` with its rule selectors (innermost first) and at-rules. */
  const decls = (src, prop) => {
    const out = []
    postcss.parse(src).walkDecls(prop, d => {
      const chain = [], at = []
      for (let n = d.parent; n; n = n.parent) {
        if (n.type === "rule") chain.push(n.selector)
        if (n.type === "atrule") at.push(`@${n.name} ${n.params}`)
      }
      out.push({ value: d.value, chain, at, sel: chain.join(" « ") })
    })
    return out
  }
  const onRootHost = sel => sel.replace(/\s+/g, "") === ":root,:host"
  /** The full selector chain of every rule, joined, for "is this selector there" checks. */
  const selectors = src => {
    const out = []
    postcss.parse(src).walkRules(r => {
      const chain = []
      for (let n = r; n; n = n.parent) if (n.type === "rule") chain.unshift(n.selector)
      out.push(chain.join(" » "))
    })
    return out
  }

  describe("tokens", () => {
    it("define translucent hover and pressed tints beside the opaque fills", () => {
      for (const t of ["--color-tint-hover", "--color-tint-pressed"]) {
        // Tailwind writes a fallback for browsers without color-mix() first.
        const d = decls(css, t).find(x => x.value.includes("color-mix"))
        expect(d?.value, t).toMatch(/color-mix\(in oklab, var\(--color-on-base\) \d+%, transparent\)/)
      }
    })
    it("put the focus ring and disabled opacity on :root, :host", () => {
      for (const [t, v] of [["--focus-ring-width", "2px"], ["--focus-ring-offset", "2px"], ["--disabled-opacity", "0.5"]]) {
        const d = decls(css, t).find(x => onRootHost(x.chain[0]))
        expect(d?.value, t).toBe(v)
      }
    })
    it("mix the selected fill in oklab, so a white base cannot swing its hue", () => {
      const d = decls(css, "--color-base-selected").find(x => x.value.includes("color-mix"))
      expect(d.value).toMatch(/in oklab/)
      expect(d.value).not.toMatch(/in oklch/)
    })
  })

  describe("buttons", () => {
    it("never give ghost, outline or dashed a fill of their own: hover is the translucent tint", () => {
      for (const s of ["ghost", "outline", "dashed"]) {
        const own = decls(css, "--_btn-background-hover").find(d => d.chain[0] === `.btn-${s}`)
        expect(own?.value, s).toBe("var(--_btn-tint-hover)")
        expect(decls(css, "--_btn-background-pressed").find(d => d.chain[0] === `.btn-${s}`)?.value, s).toBe("var(--_btn-tint-pressed)")
        expect(decls(css, "background-color").filter(d => d.chain.at(-1) === `.btn-${s}`), s).toEqual([])
      }
    })
    it("darken soft from its own fill, not to the solid role color", () => {
      expect(decls(css, "--_btn-background-hover").find(d => d.chain[0] === ".btn-soft" && d.value.includes("color-mix"))?.value).toMatch(/color-mix\(in oklab, .* var\(--_btn-background\)\)/)
    })
    it("give each role a tint color", () => {
      for (const c of ["primary", "secondary", "accent", "neutral", "info", "success", "warning", "error"]) {
        expect(decls(css, "--_btn-tint").find(d => d.chain[0] === `.btn-${c}`)?.value, c).toBe(`var(--color-${c})`)
      }
    })
    it("hover only on a hover-capable pointer, and never when disabled", () => {
      const hover = decls(css, "background-color").find(d => d.sel.includes(":hover") && d.chain.at(-1) === ".btn")
      expect(hover.at).toContain("@media (hover: hover)")
      expect(hover.sel).toMatch(/:not\(:disabled, \[disabled\], \[aria-disabled="?true"?\]\)/)
      expect(hover.sel).toContain(":not(.btn-disabled)")
    })
    it("render btn-active and every ARIA selected state from one selector", () => {
      const s = selectors(css).find(x => x.startsWith(".btn »") && x.includes(".btn-active"))
      for (const a of ['[aria-pressed="true"]', '[aria-expanded="true"]', '[aria-current]:not([aria-current="false"])', ":checked"]) {
        expect(s.replace(/=([a-z]+)\]/g, '="$1"]'), a).toContain(a)
      }
    })
  })

  describe("selected, open and current", () => {
    it("make menu-active, aria-current and aria-selected one rule, in the selected token", () => {
      const s = selectors(css).find(x => x.startsWith(".menu-item »") && x.includes(".menu-active"))
      expect(s).toContain("[aria-current]")
      expect(s).toMatch(/\[aria-selected="?true"?\]/)
      expect(decls(css, "--color-menu-active").find(d => d.chain[0] === ".menu")?.value).toBe("var(--color-base-selected)")
    })
    it("select a tab by tab-active, aria-selected or a checked radio, and show its panel", () => {
      expect(selectors(css).some(x => x.startsWith(".tab »") && /\.tab-active, \[aria-selected="?true"?\], :checked/.test(x))).toBe(true)
      expect(selectors(css).some(x => /\.tab\[aria-selected="?true"?\] \+ &|\.tab\[aria-selected="?true"?\] \+ \.tab-content/.test(x))).toBe(true)
      for (const s of ["underline", "box", "lifted"]) {
        expect(selectors(css).some(x => x.startsWith(`.tabs-${s}`) && /\.tab\[aria-selected="?true"?\]/.test(x)), s).toBe(true)
      }
    })
    it("open a collapsible from a title with aria-expanded", () => {
      expect(selectors(css).some(x => x.startsWith(".collapsible »") && x.includes('.collapsible-title[aria-expanded="true"]'))).toBe(true)
      expect(selectors(css).some(x => x.includes(".collapsible-arrow") && x.includes('[aria-expanded="true"]'))).toBe(true)
    })
  })

  describe("every component", () => {
    it("draws its :focus-visible outline in --color-ring", () => {
      const bad = [...decls(css, "outline"), ...decls(css, "outline-color")]
        .filter(d => d.sel.includes("focus-visible") && !/^(none|0)/.test(d.value) && !d.value.includes("--color-ring"))
        .filter(d => !d.at.some(a => a.includes("forced-colors")))
      expect(bad.map(d => `${d.sel}: ${d.value}`)).toEqual([])
    })
    it("never removes the outline on :focus alone: the browser keeps it off for a mouse click", () => {
      const bad = [...decls(css, "outline"), ...decls(css, "outline-style")]
        .filter(d => /:focus(?![-\w])/.test(d.sel) && d.chain.some(s => s.startsWith(".")))
      expect(bad.map(d => `${d.sel}: ${d.value}`)).toEqual([])
    })
    it("dims a disabled control by --disabled-opacity", () => {
      const bad = decls(css, "opacity")
        .filter(d => /disabled/.test(d.sel) && d.chain.some(s => s.startsWith(".")) && !/var\(--disabled-opacity\)|var\(--_input-disabled-opacity\)/.test(d.value))
      expect(bad.map(d => `${d.sel}: ${d.value}`)).toEqual([])
      expect(decls(css, "--_input-disabled-opacity")[0].value).toBe("var(--disabled-opacity)")
    })
    it("treats aria-disabled as disabled wherever it handles :disabled", () => {
      const bad = selectors(css).filter(s => /:disabled/.test(s) && !/aria-disabled/.test(s) && !/option|:not\(:disabled\)/.test(s) && s.startsWith("."))
      expect(bad).toEqual([])
    })
    it("turns every transition off under prefers-reduced-motion", () => {
      const root = postcss.parse(css)
      const missing = []
      root.walkRules(r => {
        // Top-level component rules only (inside @layer at most).
        if (!(r.parent.type === "root" || (r.parent.type === "atrule" && r.parent.name === "layer"))) return
        if (!OURS.has(r.selector.match(/^\.([\w-]+)/)?.[1])) return
        r.walkDecls(/^transition(-duration)?$/, d => {
          // Every duration comes from a --motion-* token.
          if (/(^|[\s,(])[1-9][\d.]*m?s\b/.test(d.value.replace(/\) 75ms/g, ")"))) missing.push(`${r.selector} ${d.prop}: ${d.value}`)
        })
      })
      expect(missing).toEqual([])
      // And one rule sets the tokens to 0ms, over a theme's own.
      const reduced = decls(css, "--motion-fast").find(d => d.at.some(c => /prefers-reduced-motion: ?reduce/.test(c)))
      expect(reduced?.value).toBe("0ms")
      expect(css).toMatch(/--motion-medium: 0ms !important/)
      expect(css).toMatch(/--motion-slow: 0ms !important/)
    })
  })

  describe("prefix", () => {
    it("prefixes the classes inside the state selectors", () => {
      const s = selectors(cssFj)
      expect(s.some(x => x.startsWith(".fj-btn »") && x.includes(".fj-btn-active") && x.includes("aria-pressed"))).toBe(true)
      expect(s.some(x => x.startsWith(".fj-btn »") && x.includes(":not(.fj-btn-disabled)"))).toBe(true)
      expect(s.some(x => x.startsWith(".fj-menu-item »") && x.includes(".fj-menu-active") && x.includes("[aria-current]"))).toBe(true)
      expect(s.some(x => x.startsWith(".fj-menu-item »") && x.includes(".fj-menu-disabled *"))).toBe(true)
      expect(s.some(x => x.startsWith(".fj-tab »") && x.includes(".fj-tab-active"))).toBe(true)
      expect(s.some(x => x.includes('.fj-collapsible-title[aria-expanded="true"]'))).toBe(true)
      expect(cssFj).not.toMatch(/[\s,(]\.(btn-active|menu-active|tab-active|btn-disabled|menu-disabled)\b/)
    })
    it("leaves the tokens alone", () => {
      for (const t of ["--focus-ring-width", "--disabled-opacity", "--color-tint-hover", "--color-ring"]) expect(cssFj, t).toContain(t)
      expect(cssFj).not.toMatch(/--fj-(focus-ring|disabled-opacity|color-tint)/)
    })
  })

  it("follows the root option, and keeps :host", () => {
    const d = decls(cssRoot, "--disabled-opacity").find(x => x.value === "0.5")
    expect(d.chain[0]).toMatch(/\.app/)
    expect(d.chain[0]).toMatch(/:host/)
  })

  describe("Tailwind JS plugin", () => {
    const collect = async (opts) => {
      const plugin = (await import("frutjam")).default
      const base = [], utils = []
      plugin({ logs: false, ...opts }).handler({ addBase: o => base.push(o), addUtilities: o => utils.push(o), matchUtilities: () => {}, addVariant: () => {}, theme: () => ({}) })
      return { base: JSON.stringify(base), utils: Object.assign({}, ...utils) }
    }
    it("ships the motion and layer tokens, and the reduced-motion rule, in its base styles", async () => {
      const { base } = await collect({})
      for (const t of ['"--motion-fast":"120ms"', '"--motion-medium":"200ms"', '"--motion-slow":"300ms"', '"--z-header":"40"', '"--z-tooltip":"1020"']) expect(base, t).toContain(t)
      expect(base).toMatch(/"@media \(prefers-reduced-motion: reduce\)":\{":root,[^"]*:host,[^"]*\[data-theme\]":\{"--motion-fast":"0ms !important"/)
    })
    it("ships the interaction tokens in its base styles", async () => {
      const { base } = await collect({})
      for (const t of ["--color-tint-hover", "--color-tint-pressed", "--focus-ring-width", "--focus-ring-offset", "--disabled-opacity"]) expect(base, t).toContain(`"${t}"`)
    })
    it("registers the state rules, hover inside (hover: hover)", async () => {
      const { utils } = await collect({})
      const keys = Object.keys(utils[".btn"])
      expect(keys).toContain("@media (hover: hover)")
      expect(keys.some(k => k.includes(".btn-active") && k.includes("aria-pressed"))).toBe(true)
      expect(keys).toContain("&:focus-visible")
      expect(utils[".btn"]["transition-duration"] ?? utils[".btn"].transitionDuration).toBe("var(--motion-fast)")
      expect(Object.keys(utils[".menu-item"]).some(k => k.includes(".menu-active") && k.includes("aria-current"))).toBe(true)
    })
    it("keeps both of two identical nested blocks in one rule", async () => {
      // Tailwind wraps each color-mix() value in its own @supports block; as
      // object keys the second used to replace the first.
      const { utils } = await collect({})
      const supports = utils[".btn"]["@supports (color: color-mix(in lab, red, red))"]
      expect(supports["--_btn-role-hover"]).toMatch(/color-mix\(in oklab, var\(--_btn-tint\) 10%, transparent\)/)
      expect(supports["--_btn-role-pressed"]).toMatch(/color-mix\(in oklab, var\(--_btn-tint\) 18%, transparent\)/)
      const soft = utils[".btn-soft"]["@supports (color: color-mix(in lab, red, red))"]
      expect(Object.keys(soft).sort()).toEqual(["--_btn-background-hover", "--_btn-background-pressed"])
      // `@apply join-horizontal` adds a second `& .join-item` block to .join.
      const item = JSON.stringify(utils[".join"])
      expect(item).toContain("border-start-start-radius")
      expect(item).toContain("--_join-start-start")
    })
    it("prefixes the classes in them", async () => {
      const { utils } = await collect({ prefix: "fj" })
      expect(Object.keys(utils[".fj-btn"]).some(k => k.includes(".fj-btn-active"))).toBe(true)
      expect(JSON.stringify(utils[".fj-btn"])).toContain(":not(.fj-btn-disabled)")
      expect(Object.keys(utils[".fj-menu-item"]).some(k => k.includes(".fj-menu-active"))).toBe(true)
    })
    it("generates them in a real Tailwind build", async () => {
      const { css: out } = await postcss([tailwindcss()]).process(
        `@import "tailwindcss";\n@plugin "frutjam" { logs: false; }\n@source inline("btn btn-ghost menu-item menu-active");`,
        { from: new URL("../app.css", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1") },
      )
      expect(out).toMatch(/\.btn-ghost\s*\{[^}]*--_btn-background-hover: var\(--_btn-tint-hover\)/)
      expect(out).toMatch(/\.menu-active, \[aria-current\]:not\(\[aria-current="?false"?\]\)/)
    })
  })
})

describe("type scale", () => {
  const STEPS = ["xs", "sm", "md", "lg", "xl", "2xl", "3xl", "4xl", "5xl", "6xl", "7xl", "8xl", "9xl"]
  const LEVELS = [1, 2, 3, 4, 5, 6]
  const CLASSES = ["heading", ...STEPS.map(s => `heading-${s}`), ...LEVELS.map(n => `heading-${n}`), "para", "para-lead", "para-label", "para-eyebrow", "para-helper", "para-caption"]
  let css, cssFj
  beforeAll(async () => {
    ;[css, cssFj] = await Promise.all([
      buildWith({}, CLASSES.join(" ")),
      buildWith({ prefix: "fj" }, CLASSES.map(c => `fj-${c}`).join(" ")),
    ])
  }, 30000)

  /** A rule's own declarations as "prop: value;", nested rules left out. */
  const own = (src, selector) => {
    let out = ""
    postcss.parse(src).walkRules(r => {
      if (out || r.selector !== selector) return
      out = r.nodes.filter(n => n.type === "decl").map(d => `${d.prop}: ${d.value};`).join(" ")
    })
    return out
  }
  /** A rule's selector with every & resolved against the rules it is nested in. */
  const full = r => {
    const own = r.selector.replace(/\s+/g, " ")
    return r.parent?.type === "rule" ? own.replaceAll("&", full(r.parent)) : own
  }
  const selectors = src => { const s = []; postcss.parse(src).walkRules(r => s.push(full(r))); return s }
  const token = prop => definitions(css, prop)[0]

  it("ships the tokens: weight 600, a leading and tracking per size, a size, leading and tracking per level", () => {
    expect(token("--heading-weight")).toBe("600")
    for (const s of STEPS) {
      expect(token(`--heading-${s}-leading`), s).toMatch(/^[\d.]+$/)
      expect(token(`--heading-${s}-tracking`), s).toMatch(/^-?[\d.]+em$/)
    }
    for (const n of LEVELS) for (const k of ["size", "leading", "tracking"]) expect(token(`--heading-${n}-${k}`), `${n} ${k}`).toBeTruthy()
    for (const k of ["body", "lead", "label", "eyebrow", "helper", "caption"]) {
      expect(token(`--${k}-size`), k).toMatch(/rem$/)
      expect(token(`--${k}-leading`), k).toMatch(/^[\d.]+$/)
    }
  })

  it("tightens tracking and leading as the size grows, never past -0.025em", () => {
    const t = STEPS.map(s => parseFloat(token(`--heading-${s}-tracking`)))
    const l = STEPS.map(s => parseFloat(token(`--heading-${s}-leading`)))
    for (let i = 1; i < STEPS.length; i++) {
      expect(t[i], STEPS[i]).toBeLessThanOrEqual(t[i - 1])
      expect(l[i], STEPS[i]).toBeLessThanOrEqual(l[i - 1])
    }
    expect(Math.min(...t)).toBeGreaterThanOrEqual(-0.025)
    expect(t[STEPS.indexOf("md")]).toBe(-0.006)
    expect(t[STEPS.indexOf("5xl")]).toBe(-0.024)
  })

  it("generates heading-1 … heading-6 from their own tokens", () => {
    for (const n of LEVELS) {
      const body = own(css, `.heading-${n}`)
      expect(body, n).toContain(`--heading-size: var(--heading-${n}-size);`)
      expect(body, n).toContain(`--heading-tracking: var(--heading-${n}-tracking);`)
      expect(body, n).toContain("font-weight: var(--heading-weight);")
      expect(body, n).toContain("letter-spacing: var(--heading-tracking);")
    }
  })

  it("turns letter spacing off for Arabic script and right-to-left text", () => {
    const rtl = selectors(css).filter(s => s.startsWith(".heading-1:where("))
    expect(rtl.length).toBe(1)
    for (const part of [":lang(ar)", ":lang(fa)", ":lang(ur)", ":dir(rtl)", "[dir=\"rtl\"]", "[dir=\"rtl\"] *"]) expect(rtl[0]).toContain(part)
    let value
    postcss.parse(css).walkRules(r => { if (full(r).startsWith(".heading-1:where(")) value = r.nodes.find(n => n.prop === "letter-spacing")?.value })
    expect(value).toBe("normal")
  })

  it("prefixes every class, the RTL rule included, and leaves the tokens alone", () => {
    for (const c of CLASSES) {
      expect(own(cssFj, `.fj-${c}`), c).not.toBe("")
      expect(own(cssFj, `.${c}`), c).toBe("")
    }
    expect(selectors(cssFj).some(s => s.startsWith(".fj-heading-1:where(:lang(ar)"))).toBe(true)
    expect(definitions(cssFj, "--heading-weight")[0]).toBe("600")
    expect(cssFj).not.toMatch(/--fj-heading|--heading-fj/)
  })

  it("puts the small body roles in their text tiers", () => {
    expect(own(css, ".para-helper")).toContain("color: var(--color-on-base-muted);")
    expect(own(css, ".para-caption")).toContain("color: var(--color-on-base-subtle);")
    expect(own(css, ".para")).toContain("font-size: var(--body-size);")
  })

  describe("Tailwind JS plugin", () => {
    const collect = async (opts) => {
      const plugin = (await import("frutjam")).default
      const base = [], utils = []
      plugin({ logs: false, ...opts }).handler({ addBase: o => base.push(o), addUtilities: o => utils.push(o), matchUtilities: () => {}, addVariant: () => {}, theme: () => ({}) })
      return { base: JSON.stringify(base), utils: Object.assign({}, ...utils) }
    }
    it("ships the type tokens in its base styles", async () => {
      const { base } = await collect({})
      expect(base).toContain('"--heading-weight":"600"')
      expect(base).toContain('"--heading-1-size":"2.25rem"')
      expect(base).toContain('"--caption-size":"0.75rem"')
    })
    it("registers heading-1 … heading-6 and the body roles, prefixed with the prefix option", async () => {
      const { utils } = await collect({})
      for (const n of LEVELS) expect(utils[`.heading-${n}`], n).toBeTruthy()
      expect(utils[".para-caption"]).toBeTruthy()
      const fj = (await collect({ prefix: "fj" })).utils
      expect(fj[".fj-heading-1"]).toBeTruthy()
      expect(fj[".heading-1"]).toBeUndefined()
    })
    it("keeps the RTL rule with the utility in a real Tailwind build", async () => {
      const { css: out } = await postcss([tailwindcss()]).process(
        `@import "tailwindcss";\n@plugin "frutjam" { logs: false; prefix: "fj"; }\n@source inline("fj-heading-1");`,
        { from: new URL("../app.css", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1") },
      )
      expect(own(out, ".fj-heading-1")).toContain("--heading-size: var(--heading-1-size);")
      expect(selectors(out).some(s => s.startsWith(".fj-heading-1:where(:lang(ar)"))).toBe(true)
    })
  })
})

// ── App shell, sidebar, toc, banner, empty state (v3 P0-7) ──────────────────

describe("app shell and navigation", () => {
  const CLASSES = [
    "app-shell", "app-shell-sidebar-full", "app-shell-banner", "app-shell-header", "app-shell-sidebar",
    "app-shell-main", "app-shell-aside", "app-shell-footer", "app-shell-toggle",
    "sidebar", "sidebar-header", "sidebar-nav", "sidebar-footer", "sidebar-section", "sidebar-title",
    "sidebar-group", "sidebar-list", "sidebar-sub", "sidebar-item", "sidebar-item-end", "sidebar-active",
    "toc", "toc-title", "toc-list", "toc-link", "toc-active", "toc-rail", "toc-spy",
    "banner", "banner-content", "banner-actions", "banner-dismiss", "banner-state", "banner-inset",
    ...["primary", "secondary", "accent", "neutral", "info", "success", "warning", "error"].map(c => `banner-${c}`),
    "calendar",
    "dropzone", "dropzone-title", "dropzone-description", "dropzone-input", "dropzone-active",
    "input-prefix", "input-suffix", "input-addon", "input-otp",
    "field", "field-label", "field-description", "field-error", "field-horizontal", "field-content", "fieldset", "fieldset-legend", "fieldset-description",
    "empty-state", "empty-state-icon", "empty-state-title", "empty-state-description", "empty-state-actions", "empty-state-dashed",
    "modal", "modal-content", "modal-slide-start", "modal-slide-end", "drawer", "drawer-content", "drawer-start", "drawer-end", "btn",
  ]
  const html = CLASSES.join(" ")
  let css, cssFj, cssOnly, cssWithout
  beforeAll(async () => {
    ;[css, cssFj, cssOnly, cssWithout] = await Promise.all([
      buildWith({}, html),
      buildWith({ prefix: "fj" }, html.replace(/(\S+)/g, "fj-$1")),
      buildWith({ include: "app-shell, sidebar" }, html),
      buildWith({ exclude: "toc, banner, empty-state" }, html),
    ])
  }, 30000)

  const selectors = (src) => {
    const out = []
    postcss.parse(src).walkRules(r => {
      const chain = []
      for (let n = r; n; n = n.parent) if (n.type === "rule") chain.unshift(n.selector)
      out.push(chain.join(" » "))
    })
    return out
  }
  const has = (src, cls) => selectors(src).some(s => new RegExp(`(^|[^\\w-])\\.${cls}(?![\\w-])`).test(s))

  it("puts the shell tokens on :root, :host in @layer theme: 4rem header, 18rem sidebar, 16rem aside, 1.5rem gutter", () => {
    const want = { "--app-shell-header": "4rem", "--app-shell-sidebar": "18rem", "--app-shell-aside": "16rem", "--app-shell-gutter": "1.5rem" }
    for (const [prop, value] of Object.entries(want)) {
      const d = declsWithSelectors(css, prop).find(x => x.chain[0]?.replace(/\s+/g, "") === ":root,:host")
      expect(d?.value, prop).toBe(value)
    }
  })

  it("generates every class", () => {
    for (const c of CLASSES) expect(has(css, c), c).toBe(true)
  })

  it("prefixes every class, the ones inside :has() and descendant selectors included", () => {
    for (const c of CLASSES) expect(has(cssFj, `fj-${c}`), `fj-${c}`).toBe(true)
    const all = selectors(cssFj).join("\n")
    expect(all).toContain(":has(> .fj-app-shell-sidebar")
    expect(all).toContain(".fj-banner-state:not([open])")
    expect(all).toMatch(/:where\(\.fj-sidebar-item\):where\(\[aria-current\]:not\(\[aria-current=("?)false\1\]\), \.fj-sidebar-active\)::before/)
    expect(all).toContain(".fj-toc-link:target-current")
    expect(has(cssFj, "app-shell")).toBe(false)
    expect(has(cssFj, "sidebar-item")).toBe(false)
  })

  it("include and exclude take the new folder names", () => {
    expect(has(cssOnly, "app-shell")).toBe(true)
    expect(has(cssOnly, "sidebar-item")).toBe(true)
    for (const c of ["toc", "banner", "empty-state", "btn"]) expect(has(cssOnly, c), c).toBe(false)
    expect(has(cssWithout, "app-shell")).toBe(true)
    expect(has(cssWithout, "sidebar")).toBe(true)
    for (const c of ["toc-link", "banner", "empty-state"]) expect(has(cssWithout, c), c).toBe(false)
  })

  it("4.0 sidebar no longer places itself: no sticky, no max-height, one border on the inline end in line", () => {
    const sidebar = declsWithSelectors(css, "position").filter(d => d.chain[0] === ".sidebar")
    expect(sidebar).toEqual([])
    expect(declsWithSelectors(css, "max-height").filter(d => d.chain[0] === ".sidebar")).toEqual([])
    expect(rule(css, ".sidebar")).toContain("border-inline-end: 1px solid var(--color-line)")
    expect(rule(css, ".sidebar")).not.toContain("border-inline-start")
  })

  it("the drawer, modal-slide-start/-end and drawer-start/-end flip in RTL", () => {
    const rtl = (prop) => declsWithSelectors(css, prop).filter(d => d.chain.some(s => s.includes(":dir(rtl)"))).map(d => `${d.chain.at(-1)} ${d.value}`)
    expect(rtl("--_app-shell-drawer-from")).toContain(".app-shell 100%")
    expect(rtl("--_modal-slide-translate")).toEqual(expect.arrayContaining([".modal-slide-start -100% 0", ".modal-slide-end 100% 0"]))
    expect(rtl("--_drawer-direction")).toContain(".drawer-content -1")
  })

  it("pads the document under its sticky header, for anchors and focus alike", async () => {
    const out = await buildWith({ prefix: "fj" }, "fj-app-shell fj-app-shell-header fj-app-shell-main")
    const pad = declsWithSelectors(out, "scroll-padding-block-start")
    expect(pad.map(d => d.value)).toContain("calc(var(--app-shell-header, 4rem) + 1rem)")
    // On html, the element that scrolls, whatever the root option scopes the tokens to.
    expect(pad.some(d => d.chain.some(s => s.includes("html:has(") && s.includes(".fj-app-shell-header")))).toBe(true)
    // The anchor offset is the root's alone now, not added to a scroll-margin.
    expect(declsWithSelectors(out, "scroll-margin-block-start").filter(d => d.chain.some(s => s.includes("app-shell")))).toEqual([])
  })

  it("the Tailwind JS plugin registers the new classes, prefixed with the prefix option", async () => {
    const plugin = (await import("frutjam")).default
    const collect = (opts) => {
      const utils = []
      plugin({ logs: false, ...opts }).handler({ addBase: () => {}, addUtilities: o => utils.push(o), addComponents: o => utils.push(o), matchUtilities: () => {}, addVariant: () => {}, theme: () => ({}) })
      return JSON.stringify(utils)
    }
    const plain = collect({}), fj = collect({ prefix: "fj" })
    for (const c of ["app-shell", "sidebar-item", "toc-link", "banner-dismiss", "empty-state"]) {
      expect(plain, c).toContain(`".${c}"`)
      expect(fj, `fj-${c}`).toContain(`".fj-${c}"`)
    }
  })
})

// ── Collapsible ─────────────────────────────────────────────────────────────

describe("collapsible", () => {
  it("its wrapper can shrink to the collapsible's width, so wide content scrolls instead of being cut off", async () => {
    const out = await buildWith({}, "collapsible collapsible-content")
    const wrapper = declsWithSelectors(out, "min-inline-size").filter(d => d.chain.some(s => s.includes("collapsible-content")))
    expect(wrapper.map(d => d.value)).toContain("0")
  })
})

// ── Rich text and code block ────────────────────────────────────────────────

describe("rich text and code block", () => {
  const CLASSES = [
    "rich-text", "rich-text-sm", "rich-text-lg", "not-rich-text",
    "code-block", "code-block-header", "code-block-title", "code-block-actions",
    "code-block-preview", "code-block-code", "code-block-lines", "code-block-line",
  ]
  const CODE = ["comment", "keyword", "string", "number", "function", "tag", "attribute", "punctuation"]
  const html = [...CLASSES, ...CODE.map(c => `text-code-${c}`)].join(" ")
  let css, cssFj
  beforeAll(async () => {
    ;[css, cssFj] = await Promise.all([
      buildWith({}, html),
      buildWith({ prefix: "fj" }, `${CLASSES.map(c => `fj-${c}`).join(" ")} ${CODE.map(c => `text-code-${c}`).join(" ")}`),
    ])
  }, 30000)

  const selectors = (src) => {
    const out = []
    postcss.parse(src).walkRules(r => {
      const chain = []
      for (let n = r; n; n = n.parent) if (n.type === "rule") chain.unshift(n.selector)
      out.push(chain.join(" » "))
    })
    return out
  }
  const has = (src, cls) => selectors(src).some(s => new RegExp(`(^|[^\\w-])\\.${cls}(?![\\w-])`).test(s))

  it("generates every class", () => {
    for (const c of CLASSES) expect(has(css, c), c).toBe(true)
  })

  it("prefixes every class, the opt-outs inside rich-text's selector included", () => {
    for (const c of CLASSES) expect(has(cssFj, `fj-${c}`), `fj-${c}`).toBe(true)
    const all = selectors(cssFj).join("\n")
    expect(all).toContain(":is(.fj-not-rich-text, .fj-code-block) .fj-rich-text *")
    expect(all).toContain(".fj-code-block-line")
    expect(has(cssFj, "rich-text")).toBe(false)
    expect(has(cssFj, "code-block")).toBe(false)
  })

  it("styles only bare elements, and lets the sizes win whatever the order", () => {
    const all = selectors(css).join("\n")
    expect(all).toMatch(/h1:not\(\[class\]\)/)
    expect(all).toMatch(/a:not\(\[class\]\)/)
    expect(rule(css, ".rich-text-sm")).toContain("--_rich-text-size: 0.875rem")
    expect(rule(css, ".rich-text-lg")).toContain("--_rich-text-size: 1.125rem")
    // rich-text only reads the size, so it never resets what a size class set.
    expect(declsWithSelectors(css, "--_rich-text-size").every(d => d.chain[0] !== ".rich-text")).toBe(true)
  })

  it("code reads left to right, and each syntax utility is its token", () => {
    expect(rule(css, ".code-block-code")).toContain("direction: ltr")
    for (const c of CODE) {
      expect(rule(css, `.text-code-${c}`), c).toContain(`color: var(--color-code-${c})`)
      expect(rule(cssFj, `.text-code-${c}`), `${c} unprefixed with prefix fj`).toContain(`color: var(--color-code-${c})`)
    }
    expect(definitions(css, "--color-code-keyword")).toContain("var(--color-accent-text)")
    expect(definitions(css, "--color-code-comment")).toContain("var(--color-on-base-subtle)")
  })

  it("sizes h1 to h6 as heading-1 to heading-6, with their leading and tracking", () => {
    const decls = (prop) => declsWithSelectors(css, prop).filter(d => d.chain.at(-1) === ".rich-text")
    const sizes = ["2.25em", "1.875em", "1.5em", "1.25em", "1.125em", "1em"]
    for (let n = 1; n <= 6; n++) {
      const of = (prop) => decls(prop).filter(d => new RegExp(`(^|[^\\w])h${n}:not\\(\\[class\\]\\)`).test(d.chain[0])).map(d => d.value)
      expect(of("font-size"), `h${n}`).toEqual([sizes[n - 1]])
      expect(of("line-height"), `h${n}`).toEqual([`var(--heading-${n}-leading)`])
      expect(of("letter-spacing"), `h${n}`).toContain(`var(--heading-${n}-tracking)`)
    }
    expect(definitions(css, "--_rich-text-flow")).toEqual(["var(--_rich-text-size, var(--body-size, 1rem))"])
  })
})

describe("scrollbars", () => {
  const PANELS = ["sidebar", "sidebar-nav", "code-block-code", "combobox-list", "app-shell-sidebar", "app-shell-aside"]
  let css
  beforeAll(async () => {
    css = await buildWith({}, [...PANELS, "rich-text"].join(" "))
  }, 30000)

  it("every panel with a thin scrollbar draws it in the strong line color on a clear track", () => {
    const key = (d) => d.chain.join(" « ")
    const widths = declsWithSelectors(css, "scrollbar-width").filter(d => d.value === "thin").map(key)
    const colors = declsWithSelectors(css, "scrollbar-color")
    expect(widths.length).toBeGreaterThanOrEqual(PANELS.length)
    for (const w of widths) expect(colors.map(key), w).toContain(w)
    for (const c of colors) expect(c.value, key(c)).toBe("var(--color-line-strong) transparent")
  })

  it("rich-text passes the color down to whatever scrolls inside it", () => {
    expect(rule(css, ".rich-text")).toContain("scrollbar-color: var(--color-line-strong) transparent")
  })

  it("takes no scrollbar-* name: Tailwind 4.3 has scrollbar-thin", () => {
    expect(css).not.toMatch(/\.scrollbar-/)
  })
})
