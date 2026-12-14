/**
 * The 2.x → 3.0 rename map (rename-map.json), expanded.
 *
 * The JSON keeps patterns short: `{util}-neutral-{step}` stands for every
 * color utility on every step. expandMap() turns each entry into the concrete
 * names, one entry per old name, with its family and the family's onlyFrom2x
 * flag carried along. The codemod and the docs test both read it from here.
 */
import { readFileSync } from "node:fs"

const MAP_URL = new URL("./rename-map.json", import.meta.url)

export function loadMap() {
  return JSON.parse(readFileSync(MAP_URL, "utf8"))
}

const fill = (text, values) =>
  text == null ? text : text.replace(/\{(\w+)\}/g, (m, k) => (k in values ? values[k] : m))

function combinations(keys, sets, except = {}) {
  let out = [{}]
  for (const key of keys) {
    const members = sets[key].filter((v) => !(except[key] ?? []).includes(v))
    out = out.flatMap((combo) => members.map((v) => ({ ...combo, [key]: v })))
  }
  return out
}

/** Every entry of the map, one per concrete old name. */
export function expandMap(map = loadMap()) {
  const out = []
  for (const family of map.families) {
    for (const entry of family.entries) {
      const base = { ...entry, family: family.id, onlyFrom2x: Boolean(entry.onlyFrom2x ?? family.onlyFrom2x) }
      delete base.expand
      delete base.except
      for (const values of combinations(entry.expand ?? [], map.sets, entry.except)) {
        out.push({
          ...base,
          old: fill(entry.old, values),
          new: fill(entry.new, values),
          message: fill(entry.message, values),
          context: entry.context && JSON.parse(fill(JSON.stringify(entry.context), values)),
        })
      }
    }
  }
  return out
}
