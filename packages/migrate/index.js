/**
 * `npx frutjam migrate` as a function: plan the run (version, prefix,
 * families), then read every file, and write the ones that change when asked.
 */
import { readFileSync, statSync, writeFileSync } from "node:fs"
import { dirname, relative, resolve, sep } from "node:path"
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
 * (or with --from 2), skip them on 4.x and when the version is unknown, as
 * their 2.x names are valid 4.0 classes and a guess would rewrite 4.0 code.
 *
 * frutjam 3.0.0 on npm is 2.x code, published by mistake: a project on it is
 * a 2.x project.
 */
export function planRun({ cwd = process.cwd(), paths = ["."], from = null, prefix = null, skip = [] } = {}) {
  const version = detectVersion(cwd, commonFolder(cwd, paths))
  let from2x
  if (from != null) {
    if (/^3(\.|$)/.test(String(from))) throw new UsageError("--from takes 2 or 4, not 3: frutjam 3.0.0 was 2.x code published by mistake, so a project on it is on 2.x; use --from 2")
    if (!/^[24](\.|$)/.test(String(from))) throw new UsageError(`--from takes 2 or 4, not ${from}`)
    from2x = String(from).startsWith("2")
  } else {
    from2x = version.major != null && version.major < 4
  }
  let pfx
  if (prefix != null) {
    pfx = { prefix, source: "--prefix" }
  } else {
    const found = detectPrefix(cwd, paths)
    if (found.length > 1) throw new UsageError(`the stylesheets set different prefixes (${found.map((f) => `${f.prefix || "none"} in ${f.source}`).join(", ")}); pass --prefix or --no-prefix, or the path of one project`)
    pfx = found[0] ?? { prefix: "", source: null }
  }
  const rules = buildRules({ map: loadMap(), from2x, prefix: pfx.prefix, skip })
  return { version, from, from2x, prefix: { ...pfx, prefix: rules.prefix }, rules }
}

/** The deepest folder that holds every path: where the version is looked up from. */
function commonFolder(cwd, paths) {
  const folders = paths.map((p) => {
    const abs = resolve(cwd, p)
    try {
      return statSync(abs).isDirectory() ? abs : dirname(abs)
    } catch {
      return abs
    }
  })
  let common = folders[0] ?? resolve(cwd)
  for (const f of folders.slice(1)) {
    while (common !== dirname(common) && relative(common, f).startsWith("..")) common = dirname(common)
  }
  return common
}

export function migrate({ cwd = process.cwd(), paths = ["."], ignore = [], write = false, ...options } = {}) {
  const plan = planRun({ cwd, paths, ...options })
  const files = []
  for (const file of collectFiles(cwd, paths, ignore)) {
    const src = readFileSync(file, "utf8")
    const result = migrateText(src, file, plan.rules)
    if (write && result.output !== src) writeFileSync(file, result.output)
    files.push({ path: relative(cwd, file).split(sep).join("/"), src, ...result })
  }
  return { ...plan, files }
}
