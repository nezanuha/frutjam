/**
 * Finds the 2.x names in one file and works out the edits, without guessing.
 *
 * A name is rewritten only where it is certainly a class (or a CSS variable):
 *
 *   markup     class / className attributes, Vue and Alpine :class, Astro
 *              class:list, Svelte class:name, Angular [ngClass] and
 *              [class.name], style attributes; Django, Jinja, Blade, ERB and
 *              PHP tags inside a class attribute (string literals in them)
 *   JS / JSX   className={…} expressions, clsx / cn / cx / classnames /
 *              twMerge / twJoin / classMap / cva / tv calls, classList.add
 *              and friends, querySelector / closest / matches selectors,
 *              class="…" inside strings and template literals (lit, HTML
 *              built in a script), style objects and setProperty
 *   CSS        class selectors, @apply, custom properties and var()
 *   Markdown   fenced code by language, and HTML/JSX in the text
 *
 * A comparison (variant === "rate"), a computed member (styles["rate"]) or a
 * name built at run time (rate-{{ color }}) is never rewritten; the last is
 * reported. Prose (inline code, table cells) is reported, never edited.
 *
 * Every edit is a [start, end) replacement in the original text, so the
 * output keeps the file's formatting byte for byte outside the names.
 */
import { parseToken, formatToken, splitTop } from "./tokens.js"

const VOID = new Set("area base br col embed hr img input link meta source track wbr".split(" "))
const CLASS_HELPERS = new Set(["clsx", "cn", "cx", "classnames", "classNames", "twMerge", "twJoin", "classMap", "addClass", "removeClass", "toggleClass", "hasClass", "getElementsByClassName"])
const VARIANT_HELPERS = new Set(["cva", "tv"])
const CLASSLIST_METHODS = new Set(["add", "remove", "toggle", "contains", "replace"])
const SELECTOR_CALLS = new Set(["querySelector", "querySelectorAll", "closest", "matches"])
const PROPERTY_CALLS = new Set(["setProperty", "getPropertyValue", "removeProperty"])
const KEYWORDS = new Set(["return", "typeof", "case", "do", "else", "in", "of", "new", "delete", "void", "throw", "instanceof", "yield", "await", "default", "export", "if", "while", "for", "switch", "catch", "with"])
const COMPARISONS = new Set(["===", "!==", "==", "!="])
const OPERATORS = ["===", "!==", "**=", "...", "<<=", ">>=", ">>>", "=>", "==", "!=", "<=", ">=", "&&", "||", "??", "?.", "++", "--", "+=", "-=", "*=", "/=", "%=", "&=", "|=", "^=", "**", "<<", ">>"]
const TYPE_NAME = String.raw`[A-Za-z_$][\w$.]*(?:\s*<[^<>()]*>)?(?:\s*\[\])*`
const TYPE_ARGS = new RegExp(String.raw`^<\s*${TYPE_NAME}(?:\s*[,|&]\s*${TYPE_NAME})*\s*>(?=\s*\()`)
// Words that make a string a sentence rather than a class list.
const PROSE_WORDS = new Set("a an the is are was be to of in on at for and or but not no with use uses this that it its as by from your you we".split(" "))
const SENTINEL = "\u0000"
// Names whose --scheme-color Frutjam sets itself.
const BUILT_IN_DARK = ["dark", "darkberry", "frutjam-classic-dark", "system"]

/** The themes a CSS rule defines: [data-theme="x"] as the element it styles, not as an ancestor. */
const themesOf = (selector) =>
  splitTop(selector.replace(/\/\*[\s\S]*?\*\//g, ""), ",")
    .filter((part) => /\[data-theme\s*=[^\]]*\][^\s>+~]*$/.test(part.trim()))
    .flatMap((part) => [...part.matchAll(/\[data-theme\s*=\s*["']?([^"'\]]+?)["']?\s*\]/g)].map((m) => m[1]))

// A control tag ({% if %}, {# #}, <% %>) prints nothing: it separates tokens.
const CONTROL = "\u0001"

const isIdStart = (c) => /[A-Za-z_$]/.test(c)
const isIdChar = (c) => /[\w$]/.test(c)
const isSpace = (c) => c === " " || c === "\t" || c === "\n" || c === "\r" || c === "\f"

/** File kind from the extension, or null for files the codemod leaves alone. */
export function kindOf(path) {
  const lower = path.toLowerCase()
  const ext = lower.slice(lower.lastIndexOf("."))
  if (lower.endsWith(".min.js") || lower.endsWith(".min.css")) return null
  if ([".html", ".htm", ".xhtml", ".jinja", ".jinja2", ".j2", ".njk", ".twig", ".liquid", ".hbs", ".handlebars", ".ejs", ".erb", ".php", ".djhtml", ".tpl"].includes(ext))
    return { type: "markup", templates: true }
  if (ext === ".vue") return { type: "markup", templates: true, vue: true }
  if (ext === ".svelte") return { type: "markup", braces: true }
  if (ext === ".astro") return { type: "markup", braces: true, frontmatter: true }
  if ([".jsx", ".tsx", ".js", ".mjs", ".cjs"].includes(ext)) return { type: "js", jsx: true }
  if ([".ts", ".mts", ".cts"].includes(ext)) return { type: "js", jsx: false }
  if (ext === ".md") return { type: "md" }
  if (ext === ".mdx") return { type: "md", mdx: true }
  if ([".css", ".scss", ".less", ".pcss", ".postcss"].includes(ext)) return { type: "css", module: /\.module\.\w+$/.test(lower) }
  return null
}

/** [start, end) ranges of :global(…) and of :global followed by a selector, in a selector text at `offset`. */
function globalRanges(text, offset) {
  const out = []
  for (const m of text.matchAll(/:global(\(|\s+)/g)) {
    let j = m.index + m[0].length
    if (m[1] === "(") {
      for (let depth = 1; j < text.length && depth; j++) depth += text[j] === "(" ? 1 : text[j] === ")" ? -1 : 0
    } else {
      const comma = text.indexOf(",", j)
      j = comma < 0 ? text.length : comma
    }
    out.push([offset + m.index, offset + j])
  }
  return out
}

/** The fence language → how to read the code inside. */
function kindOfFence(lang) {
  if (["html", "htm", "xml", "svg", "django", "jinja", "jinja2", "twig", "njk", "nunjucks", "liquid", "erb", "ejs", "php", "blade", "hbs", "handlebars"].includes(lang)) return { type: "markup", templates: true }
  if (lang === "vue") return { type: "markup", templates: true, vue: true }
  if (lang === "svelte") return { type: "markup", braces: true }
  if (lang === "astro") return { type: "markup", braces: true, frontmatter: true }
  if (["jsx", "tsx", "js", "javascript", "mjs", "cjs", "react"].includes(lang)) return { type: "js", jsx: true }
  if (["ts", "typescript"].includes(lang)) return { type: "js", jsx: false }
  if (["css", "scss", "less", "pcss", "postcss"].includes(lang)) return { type: "css" }
  return null
}

export class FileScan {
  constructor(src, rules, kind) {
    this.src = src
    this.text = src
    this.rules = rules
    this.kind = kind
    this.edits = []
    this.changes = []
    this.findings = []
    this.hoists = []
    this.elements = []
    this.stack = []
    this.dry = 0
    this.collected = null
    this.lineStarts = [0]
    for (let i = 0; i < src.length; i++) if (src[i] === "\n") this.lineStarts.push(i + 1)
  }

  run() {
    const k = this.kind
    if (k.type === "markup") this.markupFile(k)
    else if (k.type === "js") this.js(0, this.src.length, null, null, { jsx: k.jsx })
    else if (k.type === "css") this.css(0, this.src.length)
    else if (k.type === "md") this.markdown(k)
    this.applyHoists()
    return this.result()
  }

  // ── bookkeeping ────────────────────────────────────────────────────────

  where(pos) {
    let lo = 0
    let hi = this.lineStarts.length - 1
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1
      if (this.lineStarts[mid] <= pos) lo = mid
      else hi = mid - 1
    }
    return { line: lo + 1, column: pos - this.lineStarts[lo] + 1 }
  }

  replace(start, end, text, entry) {
    if (this.dry) return
    const from = this.src.slice(start, end)
    if (from === text) return
    this.edits.push({ start, end, text })
    this.changes.push({ pos: start, from, to: text, family: entry?.family, check: entry?.check !== false })
  }

  note(pos, finding) {
    if (this.dry) return
    this.findings.push({ pos, ...finding })
  }

  /** Takes a token out; `moved` names the class that takes its place on another element. */
  removeToken(t, entry, moved) {
    if (this.dry) return
    let { start, end } = t
    const s = this.src
    let a = start
    while (a > 0 && (s[a - 1] === " " || s[a - 1] === "\t")) a--
    if (a < start) start = a
    else while (end < s.length && (s[end] === " " || s[end] === "\t")) end++
    this.edits.push({ start, end, text: "", token: t.start })
    this.changes.push({ pos: t.start, from: t.text, to: "", ...(moved && { moved }), family: entry?.family, check: entry?.check !== false })
  }

  result() {
    // Apply in order; an edit that overlaps one already applied is dropped
    // and reported, never merged.
    const edits = [...this.edits].sort((a, b) => a.start - b.start || a.end - b.end)
    let out = ""
    let at = 0
    for (const e of edits) {
      // Two classes taken out side by side share the space between them. The
      // first was at the start of the list, so the second takes the space after.
      if (e.start < at && e.token >= at) {
        e.start = e.token
        while (/[ \t]/.test(this.src[e.end] ?? "")) e.end++
      }
      if (e.start < at) {
        this.findings.push({ pos: e.start, action: "internal", check: false, old: this.src.slice(e.start, e.end), message: "two rewrites touch the same text; the second was skipped" })
        continue
      }
      out += this.src.slice(at, e.start) + e.text
      at = e.end
    }
    out += this.src.slice(at)
    const loc = (x) => ({ ...x, ...this.where(x.pos) })
    return {
      output: out,
      changes: this.changes.map(loc).sort((a, b) => a.pos - b.pos),
      findings: this.findings.map(loc).sort((a, b) => a.pos - b.pos),
    }
  }

  // ── names ──────────────────────────────────────────────────────────────

  /** The map entry a token names, or null. */
  match(p) {
    const { utilities, classes, variants, prefix } = this.rules
    for (const v of p.variants) if (variants.has(v)) return { entry: variants.get(v), prefix: "" }
    const u = utilities.get(p.base)
    if (u) return { entry: u, prefix: "" }
    if (p.modifier) return null
    if (prefix) {
      if (!p.base.startsWith(prefix)) return null
      const c = classes.get(p.base.slice(prefix.length))
      return c ? { entry: c, prefix } : null
    }
    const c = classes.get(p.base)
    return c ? { entry: c, prefix: "" } : null
  }

  /** match() where the element is not known: names that depend on it are left out. */
  matchAlone(p) {
    const m = this.match(p)
    return m && !m.entry.context?.requires ? m : null
  }

  /** The action for this use of the entry, after its context. */
  decide(entry, p, bares) {
    let { action, check, message } = entry
    let ctx = entry.context
    if (ctx && "unprefixed" in ctx) ctx = this.rules.prefix ? null : ctx.unprefixed
    const fallback = () => {
      action = ctx.otherwise ?? ctx.action
      check = ctx.check ?? check
      message = ctx.message ?? message
    }
    if (ctx?.variant) {
      if (p.variants.includes(ctx.variant)) fallback()
    } else if (ctx?.requires) {
      if (![ctx.requires].flat().some((name) => bares?.has(name))) fallback()
      else if (ctx.unless && [...bares].some((name) => name.startsWith("=" + ctx.unless))) action = "remove"
    }
    return { action, check: check !== false, message }
  }

  /** Frutjam class names (prefix taken off) among a list of token texts, and every name as "=name". */
  baresOf(texts) {
    const { prefix } = this.rules
    const out = new Set()
    for (const text of texts) {
      const p = parseToken(text)
      if (!p) continue
      // Every name, whoever it belongs to, for a condition on another library's class.
      out.add("=" + p.base)
      if (!prefix) out.add(p.base)
      else if (p.base.startsWith(prefix)) out.add(p.base.slice(prefix.length))
    }
    return out
  }

  /** A run of class tokens on one element (or one @apply, one selector). */
  classTokens(tokens, { el = null, bares = null, where = "markup", escape = null } = {}) {
    if (this.collected) {
      for (const t of tokens) if (!t.dynamic) this.collected.push(t.text)
      return
    }
    if (this.dry) return
    const set = bares ?? el?.bares ?? this.baresOf(tokens.filter((t) => !t.dynamic).map((t) => t.text))
    for (const t of tokens) {
      if (t.dynamic) this.dynamic(t)
      else this.classToken(t, set, el, where, escape)
    }
  }

  classToken(t, bares, el, where, escape) {
    const p = parseToken(t.text)
    if (!p) return
    if (where === "prose") return this.prose(t, p)
    if (el && where === "markup") this.trackRating(t, p, el)
    if (t.text.includes("--")) {
      const text = this.varsInText(t.text, bares)
      if (text !== t.text) return this.replace(t.start, t.end, escape ? escape(text) : text, { family: "variables", check: true })
    }
    const m = this.match(p)
    if (!m) return
    const { entry } = m
    const d = this.decide(entry, p, bares)
    // A name that was never prefixed can become a Frutjam class, which is.
    const newPrefix = entry.newType === "class" ? this.rules.prefix : m.prefix
    const out = (base) => formatToken({ ...p, base: newPrefix + base })
    const flag = (message = d.message, check = d.check) =>
      this.note(t.start, { action: "flag", check, old: t.text, new: entry.new && out(entry.new), message, family: entry.family })
    if (d.action === "rewrite" && entry.markupOnly && where === "selector") {
      flag()
    } else if (d.action === "rewrite") {
      const text = out(entry.new)
      this.replace(t.start, t.end, escape ? escape(text) : text, entry)
    } else if (d.action === "remove") {
      if (where === "selector") flag(`${t.text} is removed in 4.0, so this selector no longer matches.`, true)
      else this.removeToken(t, entry)
    } else if (d.action === "hoist") {
      if (where === "selector" || where === "apply") flag(`${t.text} becomes ${out(entry.new)}, set once on the .rating (or on a rating-item outside one). A ${where === "apply" ? "@apply" : "selector"} cannot be moved for you.`)
      else if (el) this.hoists.push({ t, p, m, d, el })
      else this.replace(t.start, t.end, out(entry.new), entry)
    } else if (d.action === "flag") {
      flag()
    }
  }

  /** A name built at run time, like rate-{{ color }}: reported when it can make a 2.x name. */
  dynamic(t) {
    if (this.dry || !/[A-Za-z]{2}/.test(t.pattern.replace(/\*/g, ""))) return
    const re = new RegExp(`^${t.pattern.split("*").map((x) => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join(".+")}$`)
    const { prefix } = this.rules
    const hits = []
    for (const [name, entry] of this.rules.utilities) if (entry.check && !entry.context?.requires && re.test(name)) hits.push(name)
    for (const [name, entry] of this.rules.classes) if (entry.check && re.test(prefix + name)) hits.push(prefix + name)
    if (!hits.length) return
    const more = hits.length > 3 ? ` (and ${hits.length - 3} more)` : ""
    this.note(t.start, { action: "dynamic", check: false, old: t.pattern, message: `A class name built at run time (${t.pattern}) can make the 2.x name${hits.length > 1 ? "s" : ""} ${hits.slice(0, 3).join(", ")}${more}: check it by hand.` })
  }

  prose(t, p) {
    const m = this.matchAlone(p)
    const v = this.rules.vars.get(t.text)
    const entry = m?.entry ?? v
    if (!entry || entry.check === false) return
    const now = entry.new ? (m ? formatToken({ ...p, base: m.prefix + entry.new }) : entry.new) : null
    this.note(t.start, { action: "prose", check: false, old: t.text, new: now, family: entry.family, message: "Mentioned in prose (inline code, a table cell): text is never rewritten." })
  }

  /** The rating each item sits in, and where a hoisted rating-{role} goes. */
  trackRating(t, p, el) {
    const { prefix } = this.rules
    if (!p.base.startsWith(prefix) || p.variants.length) return
    const bare = p.base.slice(prefix.length)
    if (bare === "rating") el.ratingInsert = t.end
    else if (/^rating-(primary|secondary|accent|neutral|info|success|warning|error)$/.test(bare)) el.ratingRoles.add(bare)
  }

  /** CSS variable names in a piece of text, rewritten. */
  varsInText(text, bares) {
    return text.replace(/(?<![\w-])--[A-Za-z0-9_-]+/g, (name) => {
      const e = this.rules.vars.get(name)
      if (!e || e.action !== "rewrite") return name
      if (e.context?.requires && !bares?.has(e.context.requires)) return name
      return e.new
    })
  }

  /** CSS variable names in [a, b), each its own edit; `skip` ranges are left alone. */
  varsAt(a, b, bares, skip = []) {
    if (this.dry) return
    const re = /(?<![\w-])--[A-Za-z0-9_-]+/g
    const text = this.text.slice(a, b)
    for (const m of text.matchAll(re)) {
      const pos = a + m.index
      if (skip.some(([x, y]) => pos >= x && pos < y)) continue
      const e = this.rules.vars.get(m[0])
      if (!e) continue
      if (e.context?.requires && !bares?.has(e.context.requires)) continue
      if (e.action === "rewrite") this.replace(pos, pos + m[0].length, e.new, e)
      else if (e.action === "flag") this.note(pos, { action: "flag", check: e.check !== false, old: m[0], message: e.message, family: e.family })
    }
  }

  // ── elements ───────────────────────────────────────────────────────────

  openEl(name, bares) {
    const parent = this.stack[this.stack.length - 1] ?? null
    const el = { name, bares, parent, items: [], ratingInsert: null, ratingRoles: new Set() }
    if (bares.has("rate") || bares.has("rating-item")) {
      for (let p = parent; p; p = p.parent) {
        if (p.bares.has("rating")) {
          p.items.push(el)
          break
        }
      }
    }
    this.elements.push(el)
    return el
  }

  closeEl(name) {
    for (let i = this.stack.length - 1; i >= 0; i--) {
      if (this.stack[i].name.toLowerCase() === name.toLowerCase()) {
        this.stack.length = i
        return
      }
    }
  }

  /**
   * rate-{role} moves to the .rating when every item in it has the same one;
   * an item outside a rating keeps it, as rating-{role}. Anything else is
   * reported: the colors differ, an item has none, or the rating's class is
   * not plain text to add to.
   */
  applyHoists() {
    const groups = new Map()
    for (const h of this.hoists) {
      let rating = null
      for (let p = h.el.parent; p; p = p.parent) if (p.bares.has("rating")) { rating = p; break }
      if (!rating) {
        this.replace(h.t.start, h.t.end, formatToken({ ...h.p, base: h.m.prefix + h.m.entry.new }), h.m.entry)
        continue
      }
      groups.set(rating, [...(groups.get(rating) ?? []), h])
    }
    for (const [rating, hs] of groups) {
      const role = hs[0].m.entry.new
      const colored = new Set(hs.map((h) => h.el))
      const same = hs.every((h) => h.m.entry.new === role && !h.p.variants.length && !h.p.important && !h.p.modifier)
      const everyItem = rating.items.every((it) => colored.has(it))
      const roomy = rating.ratingInsert != null && (!rating.ratingRoles.size || (rating.ratingRoles.size === 1 && rating.ratingRoles.has(role)))
      if (!(same && everyItem && roomy)) {
        for (const h of hs) this.note(h.t.start, { action: "hoist", check: true, old: h.t.text, new: h.m.prefix + h.m.entry.new, message: h.d.message, family: h.m.entry.family })
        continue
      }
      for (const h of hs) this.removeToken(h.t, h.m.entry, h.m.prefix + role)
      if (!rating.ratingRoles.size) {
        const text = " " + hs[0].m.prefix + role
        this.edits.push({ start: rating.ratingInsert, end: rating.ratingInsert, text })
        this.changes.push({ pos: rating.ratingInsert, from: "", to: text.trim(), family: "rating", check: true })
      }
    }
  }

  // ── markup ─────────────────────────────────────────────────────────────

  markupFile(o) {
    let start = 0
    if (o.frontmatter) {
      const m = /^---\r?\n([\s\S]*?)\r?\n---/.exec(this.text)
      if (m) {
        const first = m[0].indexOf("\n") + 1
        this.js(first, first + m[1].length, null, null, { jsx: false })
        start = m[0].length
      }
    }
    this.markup(start, this.text.length, o)
  }

  markup(i, end, o) {
    const s = this.text
    while (i < end) {
      const c = s[i]
      if (c === "<") {
        if (s.startsWith("<!--", i)) { i = this.after("-->", i + 4, end); continue }
        if (s[i + 1] === "?") { i = this.after("?>", i + 2, end); continue }
        if (s[i + 1] === "%") { i = this.after("%>", i + 2, end); continue }
        if (s[i + 1] === "!") { i = this.after(">", i + 2, end); continue }
        if (s[i + 1] === "/") {
          const m = /^<\/([A-Za-z][\w:.-]*)\s*>/.exec(s.slice(i, i + 200))
          if (m) {
            if (!this.dry) this.closeEl(m[1])
            i += m[0].length
            continue
          }
          i++
          continue
        }
        if (isIdStart(s[i + 1] ?? "") && s[i + 1] !== "$") { i = this.markupTag(i, end, o); continue }
        i++
        continue
      }
      if (o.templates && c === "{" && "{%#".includes(s[i + 1])) { i = this.templateTag(i, end); continue }
      if (o.templates && c === "@" && s.startsWith("@class(", i)) {
        const j = this.js(i + 7, end, { classes: "clsx", el: null }, ")")
        i = j + 1
        continue
      }
      if (o.braces && c === "{") {
        // Svelte blocks: {/if} and {:else} hold no expression; {#each …} and
        // {@html …} hold one after the keyword.
        if (s[i + 1] === "/" || s[i + 1] === ":") { i = this.after("}", i + 2, end); continue }
        const from = s[i + 1] === "#" || s[i + 1] === "@" ? i + 2 : i + 1
        const j = this.js(from, end, null, "}", { jsx: true })
        i = j + 1
        continue
      }
      i++
    }
  }

  /** Index just past the next `needle`, or `end`. */
  after(needle, from, end) {
    const j = this.text.indexOf(needle, from)
    return j < 0 || j >= end ? end : j + needle.length
  }

  /** {{ … }}, {% … %}, {# … #}: index past the closing delimiter. */
  templateTag(i, end) {
    const close = { "{": "}}", "%": "%}", "#": "#}" }[this.text[i + 1]]
    return this.after(close, i + 2, end)
  }

  markupTag(i, end, o) {
    const s = this.text
    const m = /^<([A-Za-z][\w:.-]*)/.exec(s.slice(i, i + 200))
    const name = m[1]
    let j = i + m[0].length
    const attrs = []
    let selfClose = false
    let closed = false

    // Read the attributes once without editing, to know the element's classes.
    const saved = this.collected
    this.collected = []
    this.dry++
    while (j < end) {
      while (j < end && isSpace(s[j])) j++
      if (s[j] === ">") { j++; closed = true; break }
      if (s[j] === "/" && s[j + 1] === ">") { j += 2; selfClose = true; closed = true; break }
      if (o.templates && s[j] === "{" && "{%#".includes(s[j + 1])) { j = this.templateTag(j, end); continue }
      if (o.templates && s[j] === "<" && (s[j + 1] === "?" || s[j + 1] === "%")) { j = this.after(s[j + 1] + ">", j + 2, end); continue }
      if (o.templates && s.startsWith("@class(", j)) {
        // Blade: @class(['p-4', 'font-bold' => $active])
        const k = this.js(j + 7, end, { classes: "clsx", el: null }, ")", { jsx: false })
        attrs.push({ name: "@class", kind: "blade", vStart: j + 7, vEnd: k })
        j = k + 1
        continue
      }
      if (o.braces && s[j] === "{") {
        const k = this.js(j + 1, end, null, "}", { jsx: true })
        attrs.push({ name: null, kind: "expr", vStart: j + 1, vEnd: k })
        j = k + 1
        continue
      }
      const an = /^[^\s=>"'/]+/.exec(s.slice(j, j + 200))
      if (!an) { j++; continue }
      const a = { name: an[0], nStart: j, nEnd: j + an[0].length, kind: "bare" }
      j = a.nEnd
      let k = j
      while (k < end && isSpace(s[k])) k++
      if (s[k] === "=") {
        k++
        while (k < end && isSpace(s[k])) k++
        const q = s[k]
        if (q === '"' || q === "'") {
          a.kind = "quoted"
          a.vStart = k + 1
          a.vEnd = this.quotedEnd(k + 1, end, q, o)
          j = a.vEnd + 1
        } else if (q === "{" && o.braces) {
          a.kind = "expr"
          a.vStart = k + 1
          a.vEnd = this.js(k + 1, end, this.attrMode(a.name, null), "}", { jsx: true })
          j = a.vEnd + 1
        } else {
          const u = /^[^\s>]+/.exec(s.slice(k, k + 500))
          a.kind = "quoted"
          a.vStart = k
          a.vEnd = k + (u ? u[0].length : 0)
          j = a.vEnd
        }
      }
      if (a.kind === "quoted" || a.kind === "bare") this.markupAttr(a, null, o)
      attrs.push(a)
    }
    this.dry--
    const bares = this.baresOf(this.collected)
    this.collected = null

    const el = this.dry ? null : this.openEl(name, bares)
    for (const a of attrs) this.markupAttr(a, el, o)
    this.collected = saved

    if (!closed) return j
    const lower = name.toLowerCase()
    if (lower === "script" || lower === "style" || lower === "textarea" || lower === "title") {
      if (selfClose) return j
      const close = s.toLowerCase().indexOf(`</${lower}`, j)
      const stop = close < 0 || close > end ? end : close
      if (lower === "style") this.css(j, stop)
      if (lower === "script") {
        const type = this.attrValue(attrs, "type") ?? ""
        const lang = this.attrValue(attrs, "lang") ?? ""
        if (/^(|module|text\/javascript|application\/javascript|text\/babel|text\/jsx)$/i.test(type)) this.js(j, stop, null, null, { jsx: !/^ts$/i.test(lang) })
        else if (/^text\/(x-template|html)$/i.test(type)) this.markup(j, stop, o)
      }
      return stop
    }
    if (!selfClose && !VOID.has(lower) && el) this.stack.push(el)
    return j
  }

  attrValue(attrs, name) {
    const a = attrs.find((x) => x.name?.toLowerCase() === name && x.kind === "quoted")
    return a ? this.text.slice(a.vStart, a.vEnd) : null
  }

  /** End of a quoted attribute value; template tags inside may hold the quote. */
  quotedEnd(k, end, q, o) {
    const s = this.text
    while (k < end) {
      const c = s[k]
      if (c === q) return k
      if (o.templates && c === "{" && "{%#".includes(s[k + 1])) { k = this.templateTag(k, end); continue }
      if (o.templates && c === "<" && (s[k + 1] === "?" || s[k + 1] === "%")) { k = this.after(s[k + 1] + ">", k + 2, end); continue }
      if (o.braces && c === "{") { k = this.js(k + 1, end, null, "}", { jsx: true }) + 1; continue }
      k++
    }
    return end
  }

  /** How strings in an attribute's JS expression are read. */
  attrMode(name, el) {
    if (!name) return null
    const lower = name.toLowerCase()
    if (lower === "class" || lower === "classname" || name === "class:list") return { classes: "clsx", el }
    if (lower === "style") return { style: true, el }
    return null
  }

  markupAttr(a, el, o) {
    const n = a.name
    const s = this.text
    if (n === null) return this.js(a.vStart, a.vEnd, null, "}", { jsx: true })
    if (a.kind === "blade") return this.js(a.vStart, a.vEnd, { classes: "clsx", el }, ")", { jsx: false })
    const lower = n.toLowerCase()
    if (lower === "class" || lower === "classname") {
      if (a.kind === "quoted") return this.classValue(a.vStart, a.vEnd, el, null, o)
      if (a.kind === "expr") return this.js(a.vStart, a.vEnd, { classes: "clsx", el }, "}", { jsx: true })
      return
    }
    if (n === "class:list" && a.kind === "expr") return this.js(a.vStart, a.vEnd, { classes: "clsx", el }, "}", { jsx: true })
    if (/^(:|v-bind:|x-bind:)class$/.test(n) || n === "[ngClass]" || n === "[class]" || n === "ng-class") {
      if (a.kind === "quoted") this.js(a.vStart, a.vEnd, { classes: "clsx", el }, null, { jsx: false })
      return
    }
    if (n.startsWith("class:") && n.length > 6) {
      this.classTokens([{ start: a.nStart + 6, end: a.nEnd, text: n.slice(6) }], { el })
      if (a.kind === "expr") this.js(a.vStart, a.vEnd, null, "}", { jsx: true })
      return
    }
    if (n.startsWith("[class.") && n.endsWith("]")) {
      this.classTokens([{ start: a.nStart + 7, end: a.nEnd - 1, text: n.slice(7, -1) }], { el })
      return
    }
    if (lower === "style") {
      if (a.kind === "quoted") this.css(a.vStart, a.vEnd, { declarations: true, bares: el?.bares ?? null })
      else if (a.kind === "expr") this.js(a.vStart, a.vEnd, { style: true, el }, "}", { jsx: true })
      return
    }
    if (/^(:|v-bind:)style$/.test(n)) {
      if (a.kind === "quoted") this.js(a.vStart, a.vEnd, { style: true, el }, null, { jsx: false })
      return
    }
    if (n.startsWith("style:--")) return this.varsAt(a.nStart + 6, a.nEnd, el?.bares ?? null)
    if (a.kind === "expr") return this.js(a.vStart, a.vEnd, null, "}", { jsx: true })
    if (a.kind === "quoted" && o.vue && /^(:|v-bind:|v-|@)/.test(n)) return this.js(a.vStart, a.vEnd, null, null, { jsx: false })
    if (a.kind === "quoted" && /^(x-data|x-bind|:)/.test(n) && s.slice(a.vStart, a.vEnd).includes("--")) return this.varsAt(a.vStart, a.vEnd, null)
  }

  /**
   * A class value: plain text with template tags or expressions inside.
   * `exprs` are the expression ranges when the caller knows them (a JS
   * template literal); otherwise they are found by the file's syntax.
   */
  classValue(a, b, el, exprs, o = {}) {
    const s = this.text
    if (!exprs) {
      exprs = []
      this.dry++
      let k = a
      while (k < b) {
        const c = s[k]
        if (o.templates && c === "{" && "{%#".includes(s[k + 1])) {
          const j = Math.min(this.templateTag(k, b), b)
          exprs.push({ start: k, end: j, inner: [k + 2, Math.max(k + 2, j - 2)], kind: s[k + 1] === "#" ? "comment" : "template", control: s[k + 1] !== "{" })
          k = j
          continue
        }
        if (o.templates && c === "<" && (s[k + 1] === "?" || s[k + 1] === "%")) {
          const j = Math.min(this.after(s[k + 1] + ">", k + 2, b), b)
          const body = s.slice(k + 2, j)
          exprs.push({ start: k, end: j, inner: [k + 2, Math.max(k + 2, j - 2)], kind: "template", control: !/^(=|php\s+echo\b|\s*echo\b)/.test(body) })
          k = j
          continue
        }
        if (o.braces && c === "{") {
          const j = this.js(k + 1, b, null, "}", { jsx: true })
          exprs.push({ start: k, end: j + 1, inner: [k + 1, j], kind: "js" })
          k = j + 1
          continue
        }
        k++
      }
      this.dry--
    }
    // The value with each expression as one sentinel character, so a token
    // glued to an expression (rate-{{ c }}) is seen as one run-time name.
    let flat = ""
    const at = []
    let k = a
    for (const e of exprs) {
      for (; k < e.start; k++) { flat += s[k]; at.push(k) }
      flat += e.control ? CONTROL : SENTINEL
      at.push(e.start)
      k = e.end
    }
    for (; k < b; k++) { flat += s[k]; at.push(k) }

    const tokens = []
    for (const m of flat.matchAll(/[^\s\u0001]+/g)) {
      const text = m[0]
      const end = m.index + text.length
      if (text.includes(SENTINEL)) {
        if (text !== SENTINEL) tokens.push({ dynamic: true, start: at[m.index], pattern: text.split(SENTINEL).join("*") })
      } else if ((flat[end] === CONTROL && text.endsWith("-")) || (flat[m.index - 1] === CONTROL && text.startsWith("-"))) {
        // btn-{% if big %}lg{% endif %}: a name put together around a tag.
        tokens.push({ dynamic: true, start: at[m.index], pattern: text.endsWith("-") ? `${text}*` : `*${text}` })
      } else {
        tokens.push({ start: at[m.index], end: at[end - 1] + 1, text })
      }
    }
    this.classTokens(tokens, { el })
    for (const e of exprs) {
      if (e.kind === "comment") continue
      this.js(e.inner[0], e.inner[1], { classes: "clsx", el }, null, { jsx: e.kind === "js" })
    }
  }

  // ── JavaScript ─────────────────────────────────────────────────────────

  /**
   * Walks JS (or TS, or an expression) from i to end. With `stopAt`, returns
   * the index of the first unmatched closing `stopAt`; otherwise `end`.
   * `mode` says how strings at the top level are read: { classes } for a
   * class expression, { style } for a style object, null for plain code.
   */
  js(i, end, mode, stopAt, opts = { jsx: true }) {
    const s = this.text
    const frames = []
    let prev = null
    let path = []
    let assigned = null
    const top = () => frames[frames.length - 1] ?? null
    // el.className = "…" is a class list wherever it appears.
    const cur = () => (prev?.v === "=" && assigned === "className" ? { classes: "clsx", el: null } : frames.length ? top().mode : mode)
    while (i < end) {
      const c = s[i]
      if (isSpace(c)) { i++; continue }
      if (c === "/" && s[i + 1] === "/") { const j = s.indexOf("\n", i); i = j < 0 || j > end ? end : j; continue }
      if (c === "/" && s[i + 1] === "*") { i = this.after("*/", i + 2, end); continue }
      if (c === '"' || c === "'") {
        const j = this.quoteEnd(i, end, c)
        this.jsString(i + 1, j, cur(), top(), prev, this.peek(j + 1, end))
        prev = { t: "str" }
        path = []
        i = j + 1
        continue
      }
      if (c === "`") {
        i = this.templateLiteral(i, end, cur(), top(), prev, path)
        prev = { t: "str" }
        path = []
        continue
      }
      if (stopAt && !frames.length && c === stopAt) return i
      if (c === "/" && this.regexAllowed(prev)) { i = this.regexEnd(i, end); prev = { t: "regex" }; continue }
      // f<T>(…): TypeScript type arguments between a call's name and "(",
      // skipped so the call is still known (querySelector<HTMLElement>).
      if (c === "<" && prev?.t === "id") {
        const m = TYPE_ARGS.exec(s.slice(i, Math.min(end, i + 300)))
        if (m) { i += m[0].length; continue }
      }
      if (c === "<" && opts.jsx && this.jsxAllowed(prev) && /[A-Za-z>]/.test(s[i + 1] ?? "")) {
        const j = this.tryJsx(i, end)
        if (j > 0) { i = j; prev = { t: "jsx" }; path = []; continue }
      }
      if (isIdStart(c)) {
        let j = i + 1
        while (j < end && isIdChar(s[j])) j++
        const word = s.slice(i, j)
        if (prev?.t === "punct" && (prev.v === "." || prev.v === "?.")) path.push(word)
        else path = [word]
        prev = { t: KEYWORDS.has(word) ? "kw" : "id", v: word }
        i = j
        continue
      }
      if (/[0-9]/.test(c)) {
        let j = i + 1
        while (j < end && /[\w.]/.test(s[j])) j++
        prev = { t: "num" }
        i = j
        continue
      }
      if (c === "(" || c === "[" || c === "{") {
        frames.push(this.frame(c, prev, path, cur()))
        prev = { t: "punct", v: c }
        path = []
        i++
        continue
      }
      if (c === ")" || c === "]" || c === "}") {
        if (!frames.length) {
          if (stopAt) return i
          i++
          continue
        }
        frames.pop()
        prev = { t: "punct", v: c }
        i++
        continue
      }
      const op = OPERATORS.find((x) => s.startsWith(x, i)) ?? c
      assigned = op === "=" ? path[path.length - 1] ?? null : null
      prev = { t: "punct", v: op }
      if (op !== "." && op !== "?.") path = []
      i += op.length
    }
    return stopAt ? end : i
  }

  frame(c, prev, path, mode) {
    if (c === "(") {
      const call = prev && (prev.t === "id" || prev.v === ")" || prev.v === "]")
      if (call && prev.t === "id") {
        const name = path[path.length - 1]
        const owner = path[path.length - 2]
        const el = mode?.el ?? null
        if (CLASS_HELPERS.has(name)) return { kind: "call", mode: { classes: "clsx", el } }
        if (VARIANT_HELPERS.has(name)) return { kind: "call", mode: { classes: "cva", el } }
        if (owner === "classList" && CLASSLIST_METHODS.has(name)) return { kind: "call", mode: { classes: "clsx", el: null } }
        if (SELECTOR_CALLS.has(name)) return { kind: "call", mode: { selector: true } }
        if (PROPERTY_CALLS.has(name)) return { kind: "call", mode: { style: true, el: null } }
        return { kind: "call", mode: null }
      }
      if (call) return { kind: "call", mode: null }
      return { kind: "group", mode }
    }
    if (c === "[") {
      const member = prev && (prev.t === "id" || prev.t === "str" || prev.v === ")" || prev.v === "]")
      return member ? { kind: "member", mode: null } : { kind: "array", mode }
    }
    const object = !prev || (prev.t === "kw" && prev.v === "return") ||
      (prev.t === "punct" && ["(", ",", ":", "=", "?", "[", "{", "||", "&&", "??", "!", "...", "${"].includes(prev.v))
    return { kind: object ? "object" : "block", mode }
  }

  /** The next significant characters after i (for `:` and comparisons). */
  peek(i, end) {
    const s = this.text
    while (i < end && isSpace(s[i])) i++
    return s.slice(i, i + 3)
  }

  quoteEnd(i, end, q) {
    const s = this.text
    let j = i + 1
    while (j < end && s[j] !== q && s[j] !== "\n") j += s[j] === "\\" ? 2 : 1
    return Math.min(j, end)
  }

  regexAllowed(prev) {
    if (!prev) return true
    if (prev.t === "kw") return true
    if (prev.t === "punct") return ![")", "]", "}"].includes(prev.v)
    return false
  }

  regexEnd(i, end) {
    const s = this.text
    let j = i + 1
    let cls = false
    while (j < end && s[j] !== "\n") {
      if (s[j] === "\\") { j += 2; continue }
      if (s[j] === "[") cls = true
      else if (s[j] === "]") cls = false
      else if (s[j] === "/" && !cls) break
      j++
    }
    j++
    while (j < end && /[a-z]/.test(s[j])) j++
    return j
  }

  jsxAllowed(prev) {
    if (!prev) return true
    if (prev.t === "kw") return ["return", "default", "yield", "await", "else", "do"].includes(prev.v)
    if (prev.t === "punct") return ["(", ",", "=", ":", "?", "[", "{", "}", ";", "&&", "||", "??", "=>", "!", ">"].includes(prev.v)
    return false
  }

  /** Is this string a class list, in the mode it sits in? */
  classString(mode, frame, prev, next) {
    if (!mode?.classes) return false
    if (prev && (COMPARISONS.has(prev.v) || prev.v === "case")) return false
    if (COMPARISONS.has(next) || COMPARISONS.has(next.slice(0, 2))) return false
    if (frame?.kind === "object") {
      const key = next.startsWith(":") && (prev?.v === "{" || prev?.v === ",")
      return mode.classes === "cva" ? !key : key
    }
    return true
  }

  jsString(a, b, mode, frame, prev, next) {
    if (this.classString(mode, frame, prev, next)) return this.classValue(a, b, mode.el ?? null, [], {})
    if (this.dry) return
    if (mode?.selector) return this.selector(a, b, true)
    if (mode?.style) return this.varsAt(a, b, mode.el?.bares ?? null)
    const skip = this.htmlInString(a, b, [])
    this.varsAt(a, b, null, skip)
    if (!skip.length && !mode) this.looseString(a, b)
  }

  /**
   * A string in plain code made only of class-like words, one of them a 2.x
   * name: const tone = "surface-1", variant === "rate". It may be a class
   * list or may not, so it is reported, never rewritten.
   */
  looseString(a, b) {
    const text = this.text.slice(a, b)
    if (!/\S/.test(text) || text.length > 200) return
    const words = [...text.matchAll(/\S+/g)]
    if (words.some((w) => !/^[\w!@][\w:!@[\]\/.%-]*$/.test(w[0]) || PROSE_WORDS.has(w[0].toLowerCase()))) return
    for (const w of words) {
      const p = parseToken(w[0])
      const m = p && this.matchAlone(p)
      if (!m || m.entry.check === false) continue
      const now = m.entry.new ? formatToken({ ...p, base: m.prefix + m.entry.new }) : null
      this.note(a + w.index, { action: "string", check: false, old: w[0], new: now, family: m.entry.family, message: "In a string that may be a class list: left unchanged. If it is one, change it by hand." })
    }
  }

  /** class="…" inside a string or template literal: its ranges, after handling them. */
  htmlInString(a, b, exprs) {
    const s = this.text
    let flat = s.slice(a, b)
    for (const e of exprs) flat = flat.slice(0, e.start - a) + SENTINEL.repeat(e.end - e.start) + flat.slice(e.end - a)
    const done = []
    for (const m of flat.matchAll(/\bclass(?:Name)?\s*=\s*(\\?)(["'])/g)) {
      const vStart = a + m.index + m[0].length
      const close = m[1] + m[2]
      const rel = flat.indexOf(close, vStart - a)
      if (rel < 0) continue
      const vEnd = a + rel
      const inside = exprs.filter((e) => e.start >= vStart && e.end <= vEnd)
      this.classValue(vStart, vEnd, null, inside, {})
      for (const e of inside) e.done = true
      done.push([vStart, vEnd])
    }
    return done
  }

  /** A template literal from the backtick at i; returns the index after it. */
  templateLiteral(i, end, mode, frame, prev, path) {
    const s = this.text
    const exprs = []
    let j = i + 1
    this.dry++
    while (j < end && s[j] !== "`") {
      if (s[j] === "\\") { j += 2; continue }
      if (s[j] === "$" && s[j + 1] === "{") {
        const k = this.js(j + 2, end, null, "}", { jsx: true })
        exprs.push({ start: j, end: k + 1, inner: [j + 2, k], kind: "js" })
        j = k + 1
        continue
      }
      j++
    }
    this.dry--
    const close = Math.min(j, end)
    const tag = prev?.t === "id" ? path[path.length - 1] : null
    if (this.classString(mode, frame, prev, this.peek(close + 1, end))) {
      this.classValue(i + 1, close, mode.el ?? null, exprs, {})
    } else if (mode?.style) {
      this.varsAt(i + 1, close, mode.el?.bares ?? null, exprs.map((e) => [e.start, e.end]))
      for (const e of exprs) this.js(e.inner[0], e.inner[1], null, null, { jsx: true })
    } else {
      const skip = this.dry ? [] : this.htmlInString(i + 1, close, exprs)
      if (tag === "css") this.cssPlain(i + 1, close, exprs)
      else this.varsAt(i + 1, close, null, [...skip, ...exprs.map((e) => [e.start, e.end])])
      for (const e of exprs) if (!e.done) this.js(e.inner[0], e.inner[1], null, null, { jsx: true })
    }
    return close + 1
  }

  /** CSS in a css`` template: variable names only, around the expressions. */
  cssPlain(a, b, exprs) {
    this.varsAt(a, b, null, exprs.map((e) => [e.start, e.end]))
  }

  tryJsx(i, end) {
    const mark = [this.edits.length, this.changes.length, this.findings.length, this.hoists.length, this.stack.length]
    const j = this.jsxElement(i, end)
    if (j > 0) return j
    this.edits.length = mark[0]
    this.changes.length = mark[1]
    this.findings.length = mark[2]
    this.hoists.length = mark[3]
    this.stack.length = mark[4]
    return -1
  }

  jsxElement(i, end) {
    const s = this.text
    if (s[i + 1] === ">") return this.jsxChildren(i + 2, end, "", null)
    const m = /^<([A-Za-z_$][\w$.:-]*)/.exec(s.slice(i, i + 200))
    if (!m) return -1
    const name = m[1]
    let j = i + m[0].length
    const attrs = []
    let selfClose = false
    let closed = false

    const saved = this.collected
    this.collected = []
    this.dry++
    while (j < end) {
      while (j < end && isSpace(s[j])) j++
      if (s[j] === ">") { j++; closed = true; break }
      if (s[j] === "/" && s[j + 1] === ">") { j += 2; selfClose = true; closed = true; break }
      if (s[j] === "{") {
        const k = this.js(j + 1, end, null, "}", { jsx: true })
        if (s[k] !== "}") break
        attrs.push({ name: null, kind: "expr", vStart: j + 1, vEnd: k })
        j = k + 1
        continue
      }
      const an = /^[A-Za-z_$][\w$:.-]*/.exec(s.slice(j, j + 200))
      if (!an) break
      const a = { name: an[0], nStart: j, nEnd: j + an[0].length, kind: "bare" }
      j = a.nEnd
      let k = j
      while (k < end && isSpace(s[k])) k++
      if (s[k] === "=") {
        k++
        while (k < end && isSpace(s[k])) k++
        const q = s[k]
        if (q === '"' || q === "'") {
          const close = s.indexOf(q, k + 1)
          if (close < 0 || close > end) break
          a.kind = "quoted"
          a.vStart = k + 1
          a.vEnd = close
          j = close + 1
        } else if (q === "{") {
          const close = this.js(k + 1, end, this.attrMode(a.name, null), "}", { jsx: true })
          if (s[close] !== "}") break
          a.kind = "expr"
          a.vStart = k + 1
          a.vEnd = close
          j = close + 1
        } else if (q === "<") {
          const close = this.jsxElement(k, end)
          if (close < 0) break
          a.kind = "jsx"
          j = close
        } else break
      }
      if (a.kind === "quoted") this.jsxAttr(a, null)
      attrs.push(a)
    }
    this.dry--
    const bares = this.baresOf(this.collected)
    this.collected = saved
    if (!closed) return -1

    const outer = this.collected
    this.collected = null
    const el = this.dry ? null : this.openEl(name, bares)
    for (const a of attrs) this.jsxAttr(a, el)
    this.collected = outer
    // <input …> written as in HTML: a void element has no children, so it
    // ends here (React would want <input … />; the classes are the same).
    if (selfClose || VOID.has(name)) return j
    return this.jsxChildren(j, end, name, el)
  }

  jsxAttr(a, el) {
    if (a.name === null) return this.js(a.vStart, a.vEnd, null, "}", { jsx: true })
    const lower = a.name.toLowerCase()
    if (a.kind === "quoted") {
      if (lower === "class" || lower === "classname") this.classValue(a.vStart, a.vEnd, el, [], {})
      else if (lower === "style") this.css(a.vStart, a.vEnd, { declarations: true, bares: el?.bares ?? null })
      return
    }
    if (a.kind === "expr") this.js(a.vStart, a.vEnd, this.attrMode(a.name, el), "}", { jsx: true })
  }

  jsxChildren(j, end, name, el) {
    const s = this.text
    if (el) this.stack.push(el)
    while (j < end) {
      const c = s[j]
      if (c === "{") {
        const k = this.js(j + 1, end, null, "}", { jsx: true })
        if (s[k] !== "}") return -1
        j = k + 1
        continue
      }
      if (c === "<") {
        if (s[j + 1] === "/") {
          const m = /^<\/\s*([A-Za-z_$][\w$.:-]*)?\s*>/.exec(s.slice(j, j + 200))
          if (m && VOID.has(m[1] ?? "")) { j += m[0].length; continue }
          if (!m || (m[1] ?? "") !== name) return -1
          if (el) this.stack.pop()
          return j + m[0].length
        }
        const k = this.jsxElement(j, end)
        if (k < 0) return -1
        j = k
        continue
      }
      j++
    }
    return -1
  }

  // ── CSS ────────────────────────────────────────────────────────────────

  /**
   * Stylesheet text from a to b. With `declarations`, a style attribute:
   * no selectors, and `bares` are the element's classes.
   */
  css(a, b, { declarations = false, bares = null } = {}) {
    if (this.dry) return
    const s = this.text
    // Comments and strings blanked, so their braces and semicolons do not count.
    let local = ""
    for (let k = a; k < b; k++) {
      if (s[k] === "/" && s[k + 1] === "*") {
        const j = Math.min(this.after("*/", k + 2, b), b)
        local += s.slice(k, j).replace(/[^\n]/g, " ")
        k = j - 1
        continue
      }
      if (s[k] === '"' || s[k] === "'") {
        const j = Math.min(this.quoteEnd(k, b, s[k]), b - 1)
        local += s[k] + s.slice(k + 1, j).replace(/[^\n]/g, " ") + (j > k ? s[j] : "")
        k = j
        continue
      }
      local += s[k]
    }
    const frames = []
    const themes = []
    let seg = 0
    for (let k = 0; k <= local.length; k++) {
      const c = local[k]
      if (k < local.length && c !== "{" && c !== ";" && c !== "}") continue
      const text = local.slice(seg, k)
      const abs = a + seg
      const inherited = frames.length ? frames[frames.length - 1].bares : bares
      if (c === "{" && !declarations) {
        if (text.trim().startsWith("@")) {
          this.varsAt(abs, abs + text.length, null)
          frames.push({ bares: inherited })
        } else {
          const own = this.selector(abs, abs + text.length, false, text)
          const theme = { names: themesOf(s.slice(abs, abs + text.length)) }
          if (theme.names.length) themes.push(theme)
          frames.push({ bares: new Set([...(inherited ?? []), ...own]), theme })
        }
      } else if (text.trim()) {
        const t = text.trimStart()
        if (t.startsWith("@apply")) {
          const from = abs + text.indexOf("@apply") + 6
          const tokens = [...local.slice(from - a, abs - a + text.length).matchAll(/[^\s]+/g)]
            .filter((m) => m[0] !== "!important")
            .map((m) => ({ start: from + m.index, end: from + m.index + m[0].length, text: m[0] }))
          this.classTokens(tokens, { where: "apply" })
        } else {
          this.varsAt(abs, abs + text.length, inherited)
          const theme = frames.at(-1)?.theme
          if (theme && /^--scheme-color\s*:/.test(t)) theme.scheme = true
          if (theme && /^color-scheme\s*:\s*(only\s+)?dark(\s+only)?\s*(!important\s*)?$/.test(t)) theme.dark = abs + text.length - t.length
        }
      }
      if (c === "}") frames.pop()
      seg = k + 1
    }
    this.darkThemes(themes)
  }

  /**
   * A theme that says color-scheme: dark but not --scheme-color: dark, which
   * is what dark: follows. Reported once per rule, unless another rule of the
   * stylesheet sets it, or Frutjam does because the name is one of its own.
   */
  darkThemes(themes) {
    const e = this.rules.declarations.get("color-scheme: dark")
    if (!e) return
    const set = new Set([...BUILT_IN_DARK, ...themes.filter((t) => t.scheme).flatMap((t) => t.names)])
    for (const t of themes) {
      const names = t.names.filter((n) => !set.has(n))
      if (t.dark === undefined || !names.length) continue
      this.note(t.dark, { action: "flag", check: e.check !== false, old: `color-scheme: dark (${names.join(", ")})`, message: e.message, family: e.family })
    }
  }

  /**
   * Class selectors from a to b, rewritten. `text` is the blanked copy when
   * the caller has one. Returns the Frutjam classes the selector names.
   * In a JS string (`js`), only the class parts change.
   */
  selector(a, b, js = false, text = this.text.slice(a, b)) {
    const found = []
    for (const m of text.matchAll(/\.((?:\\.|[A-Za-z0-9_-])+)/g)) {
      const raw = m[1]
      if (/^\d/.test(raw) || (m.index > 0 && /\d/.test(text[m.index - 1]))) continue
      const start = a + m.index + 1
      found.push({ start, end: start + raw.length, text: raw.replace(/\\(.)/g, "$1"), escaped: raw.includes("\\") })
    }
    const bares = this.baresOf(found.map((t) => t.text))
    if (!this.dry) {
      const escape = (t) => t.replace(/[^\w-]/g, (c) => "\\" + c)
      const global = !js && this.kind.module ? globalRanges(text, a) : null
      for (const t of found) {
        if (global && !global.some(([x, y]) => t.start >= x && t.start < y)) this.moduleName(t)
        else this.classToken(t, bares, null, "selector", t.escaped || !js ? escape : null)
      }
    }
    return bares
  }

  /** A class in a CSS module is a local name (styles.rate), not Frutjam's. */
  moduleName(t) {
    const p = parseToken(t.text)
    const m = p && this.matchAlone(p)
    if (!m || m.entry.check === false) return
    const now = m.entry.new ? formatToken({ ...p, base: m.prefix + m.entry.new }) : null
    this.note(t.start, { action: "string", check: false, old: t.text, new: now, family: m.entry.family, message: "A class in a CSS module is a local name: left unchanged. If it styles the Frutjam class, write it as :global(.name) with the 4.0 name." })
  }

  // ── Markdown ───────────────────────────────────────────────────────────

  markdown(o) {
    const s = this.src
    let masked = s
    const blank = (x, y) => { masked = masked.slice(0, x) + masked.slice(x, y).replace(/[^\n]/g, " ") + masked.slice(y) }
    const fences = []
    const fm = /^---\r?\n[\s\S]*?\r?\n---\r?\n/.exec(s)
    if (fm) blank(0, fm[0].length)
    const lines = s.split("\n")
    let pos = 0
    let fence = null
    for (const line of lines) {
      const next = pos + line.length + 1
      const t = line.replace(/\r$/, "")
      const f = /^ {0,3}(`{3,}|~{3,})\s*([\w+-]*)/.exec(t)
      if (fence) {
        if (f && f[1][0] === fence.marker[0] && f[1].length >= fence.marker.length && !f[2]) {
          fences.push({ start: fence.start, end: pos, lang: fence.lang })
          blank(fence.open, Math.min(next, s.length))
          fence = null
        }
      } else if (f && (!fm || pos >= fm[0].length)) {
        fence = { marker: f[1], lang: f[2].toLowerCase(), open: pos, start: Math.min(next, s.length) }
      } else if (o.mdx && /^(import|export)\s/.test(t)) {
        blank(pos, pos + line.length)
      }
      pos = next
    }
    if (fence) blank(fence.open, s.length)

    // Inline code and table cells are prose: reported, never rewritten.
    for (const m of masked.matchAll(/(`+)([^`\n]+?)\1(?!`)/g)) {
      const start = m.index + m[1].length
      this.proseCode(start, start + m[2].length)
      blank(m.index, m.index + m[0].length)
    }
    for (const m of masked.matchAll(/^[ \t]*\|(.+)\|[ \t]*\r?$/gm)) {
      let cellStart = m.index + m[0].indexOf("|") + 1
      for (const cell of m[1].split("|")) {
        const trimmed = cell.trim()
        if (/^[\w:.\/\[\]!-]+$/.test(trimmed)) {
          const at = cellStart + cell.indexOf(trimmed)
          this.classToken({ start: at, end: at + trimmed.length, text: trimmed }, null, null, "prose")
        }
        cellStart += cell.length + 1
      }
    }

    this.text = masked
    this.markup(0, masked.length, { braces: Boolean(o.mdx), templates: false })
    this.text = s
    for (const f of fences) {
      const kind = kindOfFence(f.lang)
      if (!kind) continue
      if (kind.type === "markup") this.markup(f.start, f.end, kind)
      else if (kind.type === "js") this.js(f.start, f.end, null, null, { jsx: kind.jsx })
      else if (kind.type === "css") this.css(f.start, f.end)
    }
  }

  proseCode(a, b) {
    const text = this.src.slice(a, b)
    for (const m of text.matchAll(/[^\s"'<>=]+/g)) {
      const start = a + m.index
      const token = { start, end: start + m[0].length, text: m[0] }
      this.classToken(token, null, null, "prose")
    }
  }
}

export function scanText(src, rules, kind) {
  return new FileScan(src, rules, kind).run()
}
