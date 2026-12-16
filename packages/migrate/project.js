/**
 * What the codemod needs to know about the project before it reads a file:
 * the frutjam version it is on, the plugin prefix, and the files to read.
 */
import { execFileSync } from "node:child_process"
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs"
import { dirname, join, relative, resolve, sep } from "node:path"
import { kindOf } from "./scan.js"

const LOCKFILES = ["package-lock.json", "npm-shrinkwrap.json", "pnpm-lock.yaml", "yarn.lock", "bun.lock"]

/** Directories never read: dependencies, build output, caches, VCS. */
export const SKIP_DIRS = new Set(["node_modules", ".git", ".hg", ".svn", "dist", "build", "out", ".next", ".nuxt", ".svelte-kit", ".astro", ".output", ".vercel", ".netlify", ".turbo", ".cache", ".parcel-cache", "coverage", "vendor", ".venv", "venv", "__pycache__", "target", "storybook-static"])

const read = (path) => {
  try {
    return readFileSync(path, "utf8")
  } catch {
    return null
  }
}

/**
 * The installed frutjam version, from the lockfile, node_modules or
 * package.json nearest to `start` (the folder of the paths read), walking up
 * to the repository root. Sources are relative to cwd.
 */
export function detectVersion(cwd, start = cwd) {
  for (let dir = resolve(cwd, start); ; dir = dirname(dir)) {
    for (const name of LOCKFILES) {
      const text = read(join(dir, name))
      if (text == null) continue
      const version = fromLockfile(name, text)
      if (version) return { ...version, source: relative(cwd, join(dir, name)) || name }
    }
    const installed = read(join(dir, "node_modules", "frutjam", "package.json"))
    if (installed) {
      const version = JSON.parse(installed).version
      if (version) return { version, major: major(version), source: relative(cwd, join(dir, "node_modules/frutjam/package.json")) }
    }
    const pkg = read(join(dir, "package.json"))
    if (pkg) {
      const json = JSON.parse(pkg)
      const spec = json.dependencies?.frutjam ?? json.devDependencies?.frutjam ?? json.peerDependencies?.frutjam
      if (spec) {
        const m = /^(?:npm:frutjam@)?[\s~^>=<v]*(\d+)/.exec(spec)
        return { version: spec, major: m ? Number(m[1]) : null, source: relative(cwd, join(dir, "package.json")) || "package.json" }
      }
    }
    if (dirname(dir) === dir || existsSync(join(dir, ".git"))) break
  }
  return { version: null, major: null, source: null }
}

const major = (v) => {
  const m = /^(\d+)\./.exec(v)
  return m ? Number(m[1]) : null
}

export function fromLockfile(name, text) {
  let m
  if (name.endsWith(".json")) {
    const json = JSON.parse(text)
    const version = json.packages?.["node_modules/frutjam"]?.version ?? json.dependencies?.frutjam?.version
    return version ? { version, major: major(version) } : null
  }
  if (name === "pnpm-lock.yaml") {
    m = /^\s+frutjam:\s*\n\s+specifier:[^\n]*\n\s+version:\s*'?(\d+\.\d+\.\d+[^\s'(]*)/m.exec(text) ?? /^\s+'?\/?frutjam@(\d+\.\d+\.\d+[^\s:'(]*)/m.exec(text)
  } else if (name === "yarn.lock") {
    m = /^"?frutjam@[^\n]*:\s*\n\s+version:?\s+"?(\d+\.\d+\.\d+[^\s"]*)/m.exec(text)
  } else if (name === "bun.lock") {
    m = /"frutjam@(\d+\.\d+\.\d+[^"]*)"/.exec(text)
  }
  return m ? { version: m[1], major: major(m[1]) } : null
}

/**
 * The plugin prefix, from `@plugin "frutjam" { prefix: fj; }` in the
 * stylesheets or `presetFrutjam({ prefix: 'fj' })` in an UnoCSS config; a
 * plugin without one says "no prefix" (""). The stylesheets under the paths
 * read come first: only when they hold none is the whole of cwd read, so
 * `migrate apps/docs` follows apps/docs' own stylesheet. More than one
 * different prefix is for --prefix to settle.
 */
export function detectPrefix(cwd, paths = ["."]) {
  const scoped = prefixesIn(cwd, paths)
  if (scoped.length || paths.every((p) => resolve(cwd, p) === resolve(cwd))) return scoped
  return prefixesIn(cwd, ["."])
}

function prefixesIn(cwd, paths) {
  const found = new Map()
  const files = new Set()
  for (const p of paths) {
    const abs = resolve(cwd, p)
    if (!existsSync(abs)) continue
    for (const f of statSync(abs).isDirectory() ? walk(abs, []) : [abs]) files.add(f)
  }
  for (const file of [...files].sort()) {
    const isCss = /\.(css|scss|less|pcss|postcss)$/.test(file)
    const isUno = /(^|[\\/])(uno|unocss)\.config\.[mc]?[jt]s$/.test(file)
    if (!isCss && !isUno) continue
    const text = read(file)
    if (!text) continue
    const pattern = isCss
      ? /@plugin\s+["']frutjam["']\s*(?:\{([^}]*)\}|;)/g
      : /presetFrutjam\(\s*(?:\{([^}]*)\})?\s*\)/g
    for (const m of text.matchAll(pattern)) {
      const p = isCss ? /(?:^|[;\s])prefix\s*:\s*["']?([\w-]+)["']?/.exec(m[1] ?? "") : /prefix\s*:\s*["']([\w-]*)["']/.exec(m[1] ?? "")
      const prefix = p ? p[1] : ""
      if (!found.has(prefix)) found.set(prefix, relative(cwd, file))
    }
  }
  return [...found].map(([prefix, source]) => ({ prefix, source }))
}

/** A small glob: ** any directories, * any characters but /, ? one. */
export function globToRegExp(glob) {
  let re = ""
  for (let i = 0; i < glob.length; i++) {
    const c = glob[i]
    if (c === "*" && glob[i + 1] === "*") {
      re += glob[i + 2] === "/" ? "(?:.*/)?" : ".*"
      i += glob[i + 2] === "/" ? 2 : 1
    } else if (c === "*") re += "[^/]*"
    else if (c === "?") re += "[^/]"
    else re += c.replace(/[.+^${}()|[\]\\]/g, "\\$&")
  }
  return new RegExp(`^${re}(?:/.*)?$`)
}

function walk(dir, ignore, root = dir) {
  const out = []
  let names
  try {
    names = readdirSync(dir)
  } catch {
    return out
  }
  for (const name of names) {
    const path = join(dir, name)
    const rel = relative(root, path).split(sep).join("/")
    if (ignore.some((re) => re.test(rel))) continue
    let st
    try {
      st = statSync(path)
    } catch {
      continue
    }
    if (st.isDirectory()) {
      if (!SKIP_DIRS.has(name)) out.push(...walk(path, ignore, root))
    } else if (st.size < 2_000_000) {
      out.push(path)
    }
  }
  return out
}

/**
 * The files git would show under cwd (tracked, or new and not ignored), or
 * null outside a git work tree or without git: then nothing is filtered.
 */
export function gitFiles(cwd) {
  try {
    const out = execFileSync("git", ["ls-files", "--cached", "--others", "--exclude-standard", "-z"], { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], maxBuffer: 1 << 28 })
    return new Set(out.split("\0").filter(Boolean).map((p) => resolve(cwd, p)))
  } catch {
    return null
  }
}

/**
 * The files to read under each path, relative to cwd, in a stable order.
 * In a git work tree, files git ignores (generated output) are left out
 * unless named on the command line.
 */
export function collectFiles(cwd, paths = ["."], ignore = []) {
  const res = ignore.map(globToRegExp)
  const visible = gitFiles(cwd)
  const out = new Set()
  for (const p of paths) {
    const abs = resolve(cwd, p)
    if (!existsSync(abs)) throw Object.assign(new Error(`no such file or directory: ${p}`), { usage: true })
    if (!statSync(abs).isDirectory()) {
      if (kindOf(abs)) out.add(abs)
      continue
    }
    for (const f of walk(abs, res, resolve(cwd))) if (kindOf(f) && (!visible || visible.has(f))) out.add(f)
  }
  return [...out].sort()
}
