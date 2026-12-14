/**
 * `npx frutjam migrate` as a function: plan the run (version, prefix,
 * families), then read every file, and write the ones that change when asked.
 */
import { readFileSync, writeFileSync } from "node:fs"
import { relative, sep } from "node:path"
import { loadMap } from "./map.js"
import { buildRules, UsageError } from "./rules.js"
import { kindOf, scanText } from "./scan.js"
import { collectFiles, detectPrefix, detectVersion } from "./project.js"

export { UsageError }

/** One file's text, migrated: { output, changes, findings }. */
export function migrateText(src, path, rules) {
  const kind = kindOf(path)
  if (!kind) return { output: src, changes: [], findings: [] }
  return scanText(src, rules, kind)
}

/**
 * The version decides the onlyFrom2x entries: run them on a 2.x project
 * (or with --from 2), skip them on 3.x and when the version is unknown, as
 * their 2.x names are valid 3.0 classes and a guess would rewrite 3.0 code.
 */
export function planRun({ cwd = process.cwd(), from = null, prefix = null, skip = [] } = {}) {
  const version = detectVersion(cwd)
  let from2x
  if (from != null) {
    if (!/^[23](\.|$)/.test(String(from))) throw new UsageError(`--from takes 2 or 3, not ${from}`)
    from2x = String(from).startsWith("2")
  } else {
    from2x = version.major != null && version.major < 3
  }
  let pfx
  if (prefix != null) {
    pfx = { prefix, source: "--prefix" }
  } else {
    const found = detectPrefix(cwd)
    if (found.length > 1) throw new UsageError(`the stylesheets set different prefixes (${found.map((f) => `${f.prefix} in ${f.source}`).join(", ")}); pass --prefix`)
    pfx = found[0] ?? { prefix: "", source: null }
  }
  const rules = buildRules({ map: loadMap(), from2x, prefix: pfx.prefix, skip })
  return { version, from, from2x, prefix: { ...pfx, prefix: rules.prefix }, rules }
}

export function migrate({ cwd = process.cwd(), paths = ["."], ignore = [], write = false, ...options } = {}) {
  const plan = planRun({ cwd, ...options })
  const files = []
  for (const file of collectFiles(cwd, paths, ignore)) {
    const src = readFileSync(file, "utf8")
    const result = migrateText(src, file, plan.rules)
    if (write && result.output !== src) writeFileSync(file, result.output)
    files.push({ path: relative(cwd, file).split(sep).join("/"), src, ...result })
  }
  return { ...plan, files }
}
