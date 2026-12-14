/**
 * A class token as Tailwind reads it: variants, important, base, modifier.
 *
 *   md:hover:!bg-neutral-500/50  →  variants [md, hover], important 'pre',
 *                                   base bg-neutral-500, modifier /50
 *
 * Brackets and parentheses nest, so [&>*]:rate and bg-[url(/a:b)] split right.
 */

/** Split on `sep` outside [] and (). */
export function splitTop(str, sep) {
  const out = []
  let depth = 0
  let start = 0
  for (let i = 0; i < str.length; i++) {
    const c = str[i]
    if (c === "[" || c === "(") depth++
    else if ((c === "]" || c === ")") && depth > 0) depth--
    else if (c === sep && depth === 0) {
      out.push(str.slice(start, i))
      start = i + 1
    }
  }
  out.push(str.slice(start))
  return out
}

export function parseToken(text) {
  const parts = splitTop(text, ":")
  let base = parts.pop()
  if (!base) return null
  let important = ""
  if (base.startsWith("!")) {
    important = "pre"
    base = base.slice(1)
  } else if (base.endsWith("!")) {
    important = "post"
    base = base.slice(0, -1)
  }
  let modifier = ""
  const slash = splitTop(base, "/")
  if (slash.length > 1) {
    modifier = "/" + slash.slice(1).join("/")
    base = slash[0]
  }
  return { variants: parts, important, base, modifier }
}

export const formatToken = ({ variants, important, base, modifier }) =>
  (variants.length ? variants.join(":") + ":" : "") +
  (important === "pre" ? "!" : "") +
  base +
  modifier +
  (important === "post" ? "!" : "")
