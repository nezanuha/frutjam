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
  "bg-canvas", "bg-base-raised", "bg-base-sunken", "bg-base-hover", "bg-base-selected",
  "text-on-base-muted", "text-on-base-subtle",
  "border-line", "border-line-strong", "divide-line", "ring-ring", "outline-ring",
  "text-primary-text", "bg-base", "bg-base-500",
]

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
      expect(real.join(" ")).toMatch(/color-mix|light-dark|var\(--color-(primary|on-base|base|[a-z]+-[0-9]+)\)/)
    })
  }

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
    ".bg-base-raised": "background-color: var(--color-base-raised)",
    ".bg-base-sunken": "background-color: var(--color-base-sunken)",
    ".bg-base-hover": "background-color: var(--color-base-hover)",
    ".bg-base-selected": "background-color: var(--color-base-selected)",
    ".text-on-base-muted": "color: var(--color-on-base-muted)",
    ".text-on-base-subtle": "color: var(--color-on-base-subtle)",
    ".border-line": "border-color: var(--color-line)",
    ".border-line-strong": "border-color: var(--color-line-strong)",
    ".text-primary-text": "color: var(--color-primary-text)",
  }
  for (const [sel, decl] of Object.entries(expectations)) {
    it(`generates ${sel}`, () => expect(rule(cssTokens, sel)).toContain(decl))
  }

  it("text-primary reads the role text token", () => {
    expect(cssTokens).toMatch(/\.text-primary \{\s*color: var\(--color-primary-text\);/)
  })
})

describe("components read the semantic tokens", () => {
  it("input edge is line-strong through its own hook", () => {
    expect(rule(cssTokens, ".input")).toContain("--color-input-border: var(--color-line-strong)")
    expect(rule(cssTokens, ".input")).toContain("border-color: var(--color-input-border)")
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
    const disabled = colors.filter(d => d.value === "var(--input-disabled--color)")
    expect(disabled.length).toBeGreaterThan(0)
    for (const d of disabled) expect(d.chain.join(" ")).toMatch(/disabled/)
  })
})

describe("semantic tokens with prefix fj", () => {
  it("prefixes components that read them", () => {
    expect(rule(cssTokensFj, ".fj-input")).toContain("border-color: var(--color-input-border)")
    expect(rule(cssTokensFj, ".fj-card-outline")).toContain("border-color: var(--color-line)")
  })
  it("leaves the token names alone", () => {
    expect(definitions(cssTokensFj, "--color-line-strong")).toContain("color-mix(in oklch, var(--color-on-base) 50%, var(--color-base))")
    expect(cssTokensFj).not.toMatch(/--fj-color-|--color-fj-/)
  })
  it("leaves theme utilities unprefixed", () => {
    expect(rule(cssTokensFj, ".bg-canvas")).toContain("background-color: var(--color-canvas)")
    expect(rule(cssTokensFj, ".text-on-base-muted")).toContain("color: var(--color-on-base-muted)")
    expect(cssTokensFj).not.toContain(".fj-bg-canvas")
  })
})

describe("Tailwind JS plugin (dist/plugin.js)", () => {
  let plugin
  beforeAll(async () => { plugin = (await import("frutjam")).default })

  it("registers every semantic color for utilities", () => {
    const colors = plugin({}).config.theme.extend.colors
    for (const t of TOKENS) expect(colors[t], t).toBe(`var(--color-${t})`)
    expect(colors.base).toBe("var(--color-base)")
  })

  it("ships the derived token values in its base styles", () => {
    const added = []
    const api = { addBase: o => added.push(o), addUtilities: () => {}, matchUtilities: () => {}, theme: () => ({}) }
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
    expect(warned.join("\n")).toMatch(/deprecated.*4\.0/)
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
      const api = { addBase: o => added.push(o), addUtilities: () => {}, matchUtilities: () => {}, theme: () => ({}) }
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

  /** The rule's own declarations (nested rules left out), joined; "" if absent. */
  const own = (src, selector) => {
    let out = ""
    postcss.parse(src).walkRules(r => {
      if (out || r.selector !== selector) return
      out = r.nodes.filter(n => n.type === "decl").map(d => `${d.prop}: ${d.value};`).join(" ")
    })
    return out
  }
  const usesLevel = (body, level) => new RegExp(`(box-shadow|--header-shadow): var\\((--card--shadow, var\\()?--elevation-${level}\\)`).test(body)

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

  it("a dashed card is flat", () => expect(own(css, ".card-dashed")).toContain("--card--shadow: none"))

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
