/**
 * The lookup tables one run uses, built from rename-map.json and the run's
 * options: which families are skipped (--skip, or a 4.x project), and the
 * plugin prefix that class-type names carry.
 */
import { expandMap, loadMap } from "./map.js"

export class UsageError extends Error {}

export const normalizePrefix = (prefix) => (!prefix ? "" : prefix.endsWith("-") ? prefix : `${prefix}-`)

export function buildRules({ map = loadMap(), from2x = false, prefix = "", skip = [] } = {}) {
  const ids = map.families.map((f) => f.id)
  const unknown = skip.filter((s) => !ids.includes(s))
  if (unknown.length) throw new UsageError(`unknown family ${unknown.join(", ")}. Families: ${ids.join(", ")}`)

  const classes = new Map()
  const utilities = new Map()
  const variants = new Map()
  const vars = new Map()
  const declarations = new Map()
  // Families (or single entries) left out because the project is not on 2.x.
  const versionSkipped = new Map()
  for (const entry of expandMap(map)) {
    if (skip.includes(entry.family) || entry.action === "internal") continue
    if (entry.onlyFrom2x && !from2x) {
      if (entry.reused === false) continue
      const names = versionSkipped.get(entry.family) ?? []
      versionSkipped.set(entry.family, [...names, entry.old])
      continue
    }
    const table = entry.type === "class" ? classes : entry.type === "utility" ? utilities : entry.type === "variant" ? variants : entry.type === "css-declaration" ? declarations : vars
    table.set(entry.old, entry)
  }
  return { classes, utilities, variants, vars, declarations, prefix: normalizePrefix(prefix), versionSkipped, skip, map }
}
