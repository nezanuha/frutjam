#!/usr/bin/env node
/**
 * npx frutjam migrate [paths...] [options]
 *
 * Exit codes: 0 done (or, with --check, no 2.x names left), 1 --check found
 * 2.x names, 2 a usage error.
 */
import { fileURLToPath } from "node:url"
import { realpathSync } from "node:fs"
import { migrate, UsageError } from "./index.js"
import { unifiedDiff } from "./diff.js"
import { loadMap } from "./map.js"

export const HELP = `Usage: npx frutjam migrate [paths...] [options]

Rewrites Frutjam 2.x class names, utilities and CSS variables for 4.0, from
the rename map that ships with this version. Reads the current directory
when no path is given; node_modules, dist, build output and files git
ignores are skipped.

Options:
  --dry-run          show the changes as a diff and write nothing
  --check            list the 2.x names left, with file:line, and exit 1
                     if there are any (for CI)
  --from <2|4>       the version the project is migrating from. Default: the
                     frutjam version in the lockfile or package.json
  --prefix <p>       the plugin's prefix. Default: read from
                     @plugin "frutjam" { prefix: … } in the stylesheets
                     under the paths (or, if they hold none, under the
                     current directory)
  --no-prefix        the project sets no prefix
  --skip <family>    leave a family of names alone (repeat it, or use commas)
  --ignore <glob>    skip paths that match (repeatable), e.g. "legacy/**"
  --families         list the families and exit
  --verbose          also list prose mentions and run-time class names
  -h, --help         show this help
`

// A 4.x project that still holds names 4.0 removed was probably upgraded
// before it was migrated: say so, but leave the decision to the reader.
const NOT_MIGRATED = "2.x names were found, so this project may not have been migrated yet. If so, run again with --from 2 to rewrite the skipped names too."

const plural = (n, word, many = `${word}s`) => `${n} ${n === 1 ? word : many}`

export function parseArgs(argv) {
  const o = { paths: [], skip: [], ignore: [], from: null, prefix: null, mode: "write", verbose: false, help: false, families: false }
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    const value = () => {
      const eq = a.indexOf("=")
      if (eq > 0) return a.slice(eq + 1)
      if (i + 1 >= argv.length) throw new UsageError(`${a} needs a value`)
      return argv[++i]
    }
    const name = a.split("=")[0]
    if (name === "--dry-run") o.mode = "dry-run"
    else if (name === "--check") o.mode = "check"
    else if (name === "--from") o.from = value()
    else if (name === "--prefix") o.prefix = value()
    else if (name === "--no-prefix") o.prefix = ""
    else if (name === "--skip") o.skip.push(...value().split(",").map((s) => s.trim()).filter(Boolean))
    else if (name === "--ignore") o.ignore.push(value())
    else if (name === "--families") o.families = true
    else if (name === "--verbose") o.verbose = true
    else if (name === "-h" || name === "--help") o.help = true
    else if (a.startsWith("-")) throw new UsageError(`unknown option ${a}`)
    else o.paths.push(a)
  }
  return o
}

/** The run, as text: header, diffs or file list, then what is left. */
export function report(run, { mode, verbose }) {
  const out = []
  const { version, from, from2x, prefix, rules } = run
  out.push(`frutjam migrate: 2.x → 4.0${mode === "dry-run" ? " (dry run: nothing is written)" : mode === "check" ? " (check)" : ""}`)
  const found = version.version
    ? `frutjam ${version.version} in ${version.source}${version.major === 3 ? ", which is 2.x code: 3.0.0 was published by mistake" : ""}`
    : "no frutjam version found in a lockfile or package.json"
  const reason = from != null ? `--from ${from}` : found
  out.push(`  from:   ${from2x ? "2.x" : "4.x"} (${reason})`)
  out.push(`  prefix: ${prefix.prefix ? `${prefix.prefix} (${prefix.source})` : prefix.source && prefix.source !== "--prefix" ? `none (${prefix.source})` : "none"}`)
  if (rules.versionSkipped.size) {
    const names = [...rules.versionSkipped].map(([family, olds]) => (olds.length === 1 ? olds[0] : olds.length > 4 ? `${family} (${olds[0]}, ${olds[1]} … ${olds.length} names)` : `${family} (${olds.join(", ")})`))
    out.push("")
    out.push(`Skipped: ${names.join("; ")}.`)
    out.push(`  Their 2.x names are also valid 4.0 names with another meaning, and ${version.major >= 4 ? "this project is on 4.x" : from != null ? "--from 4 says the project is on 4.x" : "the version is unknown"}, so rewriting them could change 4.0 code. If the project has not been migrated yet, run again with --from 2.`)
  }
  if (rules.skip.length) out.push(`Skipped by --skip: ${rules.skip.join(", ")}.`)

  const changed = run.files.filter((f) => f.output !== f.src)
  const renames = changed.reduce((n, f) => n + f.changes.length, 0)
  const decisions = []
  const notes = []
  const problems = []
  for (const f of run.files) {
    for (const x of f.findings) {
      const item = { ...x, path: f.path }
      if (x.action === "internal") problems.push(item)
      else if (x.action === "prose") notes.push(item)
      else decisions.push(item)
    }
  }
  const at = (x) => `${x.path}:${x.line}:${x.column}`

  if (mode === "check") {
    const left = []
    for (const f of run.files) for (const c of f.changes) if (c.check) left.push({ ...c, path: f.path, text: !c.from ? `add ${c.to}` : c.moved ? `${c.from} → ${c.moved} on the .rating` : c.to ? `${c.from} → ${c.to}` : `${c.from} (removed in 4.0)` })
    for (const x of decisions) if (x.check) left.push({ ...x, text: `${x.old}: ${x.message}` })
    left.sort((a, b) => a.path.localeCompare(b.path) || a.pos - b.pos)
    out.push("")
    if (!left.length) {
      out.push("No 2.x names left.")
    } else {
      out.push(`2.x names left (${left.length}):`)
      for (const x of left) out.push(`  ${at(x)}  ${x.text}`)
      const auto = left.filter((x) => x.from !== undefined).length
      out.push("")
      out.push(`npx frutjam migrate rewrites ${auto} of them; ${plural(left.length - auto, "needs", "need")} a hand edit.`)
      if (!from2x && rules.versionSkipped.size) out.push(NOT_MIGRATED)
    }
    const info = decisions.filter((x) => !x.check)
    if (info.length) out.push(`${plural(info.length, "note")} that do not fail the check: run without --check to see them.`)
    return { text: out.join("\n"), code: left.length ? 1 : 0 }
  }

  out.push("")
  if (mode === "dry-run") {
    for (const f of changed) out.push(unifiedDiff(f.path, f.src, f.output), "")
    out.push(`Would change ${plural(changed.length, "file")} (${plural(renames, "rename")}).`)
  } else {
    for (const f of changed) out.push(`  ${f.path}  ${plural(f.changes.length, "rename")}`)
    out.push(`${changed.length ? "\n" : ""}Changed ${plural(changed.length, "file")} (${plural(renames, "rename")}).`)
  }

  const grouped = (items, heading) => {
    if (!items.length) return
    out.push("", heading)
    const byMessage = new Map()
    for (const x of items) byMessage.set(x.message, [...(byMessage.get(x.message) ?? []), x])
    for (const [message, xs] of byMessage) {
      out.push(`  ${message}`)
      for (const x of xs) out.push(`    ${at(x)}  ${x.old}${x.action === "string" || x.action === "prose" ? ` (4.0: ${x.new ?? "removed"})` : ""}`)
    }
  }
  grouped(decisions.filter((x) => x.check), `Left as they are, for you to change (${decisions.filter((x) => x.check).length}):`)
  grouped(decisions.filter((x) => !x.check), `Left as they are, worth a look (${decisions.filter((x) => !x.check).length}):`)
  if (verbose) grouped(notes, `Notes (${notes.length}):`)
  else if (notes.length) out.push("", `${plural(notes.length, "2.x name")} in prose (inline code, table cells), never rewritten: --verbose lists them.`)
  grouped(problems, `Skipped edits (${problems.length}): please report these.`)
  if (!from2x && rules.versionSkipped.size && renames) out.push("", NOT_MIGRATED)
  return { text: out.join("\n"), code: 0 }
}

export function main(argv, { cwd = process.cwd(), stdout = (s) => process.stdout.write(s + "\n"), stderr = (s) => process.stderr.write(s + "\n") } = {}) {
  try {
    const [command, ...rest] = argv
    if (!command || command === "-h" || command === "--help") {
      stdout(HELP)
      return 0
    }
    if (command !== "migrate") throw new UsageError(`unknown command ${command}`)
    const o = parseArgs(rest)
    if (o.help) {
      stdout(HELP)
      return 0
    }
    if (o.families) {
      for (const f of loadMap().families) stdout(`${f.id.padEnd(20)} ${f.title}`)
      return 0
    }
    const run = migrate({ cwd, paths: o.paths.length ? o.paths : ["."], ignore: o.ignore, write: o.mode === "write", from: o.from, prefix: o.prefix, skip: o.skip })
    const { text, code } = report(run, o)
    stdout(text)
    return code
  } catch (error) {
    if (error instanceof UsageError || error.usage) {
      stderr(`frutjam: ${error.message}\n\n${HELP}`)
      return 2
    }
    throw error
  }
}

const invoked = process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))
if (invoked) process.exitCode = main(process.argv.slice(2))
